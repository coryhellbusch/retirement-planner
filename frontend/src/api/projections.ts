import { accountTypes, retirementAccountTypes } from '../model.ts'
import type {
  Amounts,
  FieldErrors,
  Projection,
  ProjectionRequest,
} from '../model.ts'

export class ProjectionError extends Error {
  readonly fields: FieldErrors
  constructor(message: string, fields: FieldErrors = {}) {
    super(message)
    this.fields = fields
  }
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
const amountKeys: (keyof Amounts)[] = [
  'openingBalance',
  'requestedContribution',
  'actualContribution',
  'unfundedContribution',
  'redirectedInContribution',
  'redirectedOutContribution',
  'investmentGrowth',
  'futureDollarBalance',
  'todaysDollarBalance',
]
function isAmounts(value: unknown): value is Amounts {
  return (
    isRecord(value) &&
    amountKeys.every(
      (key) => typeof value[key] === 'number' && Number.isFinite(value[key]),
    )
  )
}
function matchesSpouseAccounts(
  value: unknown,
  includeSpouse: boolean,
): boolean {
  if (value === undefined) return !includeSpouse
  if (!isRecord(value) || Array.isArray(value)) return false
  const count = Object.keys(value).length
  return includeSpouse
    ? count === retirementAccountTypes.length &&
        retirementAccountTypes.every((type) => isAmounts(value[type]))
    : count === 0
}

export function isProjection(
  value: unknown,
  request: ProjectionRequest,
): value is Projection {
  return (
    isRecord(value) &&
    isRecord(value.limits) &&
    value.limits.year === request.contributionLimitYear &&
    typeof value.limits.workplaceCap === 'number' &&
    Number.isFinite(value.limits.workplaceCap) &&
    typeof value.limits.iraCap === 'number' &&
    Number.isFinite(value.limits.iraCap) &&
    typeof value.limits.source === 'string' &&
    Array.isArray(value.assumptions) &&
    value.assumptions.every((item: unknown) => typeof item === 'string') &&
    Array.isArray(value.years) &&
    value.years.length === request.retirementAge - request.currentAge + 1 &&
    value.years.every(
      (year: unknown, index: number) =>
        isRecord(year) &&
        year.year === index &&
        year.age === request.currentAge + index &&
        isAmounts(year.total) &&
        isAmounts(year.traditional) &&
        isAmounts(year.roth) &&
        isAmounts(year.brokerage) &&
        isRecord(year.accounts) &&
        accountTypes.every(
          (type) => isRecord(year.accounts) && isAmounts(year.accounts[type]),
        ) &&
        matchesSpouseAccounts(year.spouseAccounts, Boolean(request.spouse)),
    )
  )
}
export async function calculateProjection(
  request: ProjectionRequest,
): Promise<Projection> {
  let response: Response
  try {
    response = await fetch('/api/projections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ProjectionError(
      'The forecast service is unavailable. Please try again shortly.',
    )
  }
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const fields: FieldErrors = {}
    if (isRecord(data) && Array.isArray(data.errors)) {
      for (const item of data.errors) {
        if (
          isRecord(item) &&
          typeof item.field === 'string' &&
          typeof item.message === 'string'
        ) {
          const field = item.field.replace(/\[([A-Z_0-9]+)\]/g, '.$1')
          fields[field] ??= item.message
        }
      }
    }
    throw new ProjectionError(
      isRecord(data) && typeof data.detail === 'string'
        ? data.detail
        : 'We could not calculate your forecast. Please try again.',
      fields,
    )
  }
  if (!isProjection(data, request))
    throw new ProjectionError(
      'The forecast response was incomplete. Please try again.',
    )
  return data
}
