export const retirementAccountTypes = [
  'TRADITIONAL_401K',
  'ROTH_401K',
  'TRADITIONAL_IRA',
  'ROTH_IRA',
] as const
export type RetirementAccountType = (typeof retirementAccountTypes)[number]
export const accountTypes = [...retirementAccountTypes, 'BROKERAGE'] as const
export type AccountType = (typeof accountTypes)[number]
export const accountLabels: Record<AccountType, string> = {
  TRADITIONAL_401K: 'Traditional 401(k)',
  ROTH_401K: 'Roth 401(k)',
  TRADITIONAL_IRA: 'Traditional IRA',
  ROTH_IRA: 'Roth IRA',
  BROKERAGE: 'Brokerage',
}
export interface AccountInput {
  startingBalance: number
  initialAnnualContribution: number
  annualContributionIncreaseRate: number
}
export interface ProjectionRequest {
  currentAge: number
  retirementAge: number
  annualGrowthRate: number
  annualInflationRate: number
  contributionLimitYear: number
  redirectExcessToBrokerage: boolean
  accounts: Record<AccountType, AccountInput>
  spouse?: {
    accounts: Record<RetirementAccountType, AccountInput>
    contributionYears?: number
  }
}
export interface AccountForm {
  startingBalance: string
  initialAnnualContribution: string
  annualContributionIncreaseRate: string
}
export interface CalculatorForm {
  currentAge: string
  retirementAge: string
  annualGrowthRate: string
  annualInflationRate: string
  redirectExcessToBrokerage: boolean
  accounts: Record<AccountType, AccountForm>
  marriedFilingJointly: boolean
  spouseUsesSameTimeline: boolean
  spouseCurrentAge: string
  spouseContributionYears: string
  spouseAccounts: Record<RetirementAccountType, AccountForm>
}
export type FieldErrors = Record<string, string>
export interface Amounts {
  openingBalance: number
  requestedContribution: number
  actualContribution: number
  unfundedContribution: number
  redirectedInContribution: number
  redirectedOutContribution: number
  investmentGrowth: number
  futureDollarBalance: number
  todaysDollarBalance: number
}
export interface ProjectionYear {
  year: number
  age: number
  accounts: Record<AccountType, Amounts>
  spouseAccounts?: Partial<Record<RetirementAccountType, Amounts>>
  total: Amounts
  traditional: Amounts
  roth: Amounts
  brokerage: Amounts
}
export interface Projection {
  limits: { year: number; workplaceCap: number; iraCap: number; source: string }
  assumptions: string[]
  years: ProjectionYear[]
}
export type DollarBasis = 'futureDollarBalance' | 'todaysDollarBalance'

export function initialForm(): CalculatorForm {
  const emptyAccount = (): AccountForm => ({
    startingBalance: '0',
    initialAnnualContribution: '0',
    annualContributionIncreaseRate: '0',
  })
  return {
    currentAge: '0',
    retirementAge: '0',
    annualGrowthRate: '0',
    annualInflationRate: '0',
    redirectExcessToBrokerage: true,
    marriedFilingJointly: false,
    spouseUsesSameTimeline: true,
    spouseCurrentAge: '',
    spouseContributionYears: '',
    spouseAccounts: {
      TRADITIONAL_401K: emptyAccount(),
      ROTH_401K: emptyAccount(),
      TRADITIONAL_IRA: emptyAccount(),
      ROTH_IRA: emptyAccount(),
    },
    accounts: {
      TRADITIONAL_401K: emptyAccount(),
      ROTH_401K: emptyAccount(),
      TRADITIONAL_IRA: emptyAccount(),
      ROTH_IRA: emptyAccount(),
      BROKERAGE: emptyAccount(),
    },
  }
}

export function exampleForm(): CalculatorForm {
  return {
    ...initialForm(),
    currentAge: '25',
    retirementAge: '65',
    annualGrowthRate: '8',
    annualInflationRate: '2',
    accounts: {
      TRADITIONAL_401K: {
        startingBalance: '10000',
        initialAnnualContribution: '6000',
        annualContributionIncreaseRate: '2',
      },
      ROTH_401K: {
        startingBalance: '0',
        initialAnnualContribution: '0',
        annualContributionIncreaseRate: '0',
      },
      TRADITIONAL_IRA: {
        startingBalance: '0',
        initialAnnualContribution: '0',
        annualContributionIncreaseRate: '0',
      },
      ROTH_IRA: {
        startingBalance: '1000',
        initialAnnualContribution: '1200',
        annualContributionIncreaseRate: '2',
      },
      BROKERAGE: {
        startingBalance: '0',
        initialAnnualContribution: '0',
        annualContributionIncreaseRate: '0',
      },
    },
  }
}

/** Percentage conversion is an input-unit conversion, not a forecasting calculation. */
export function buildRequest(form: CalculatorForm): {
  request?: ProjectionRequest
  spouseAgeAtRetirement?: number
  errors: FieldErrors
} {
  const errors: FieldErrors = {}
  function read(
    raw: string,
    field: string,
    label: string,
    min: number,
    max: number,
    places: number,
    exclusiveMin = false,
  ) {
    if (!raw.trim()) {
      errors[field] = `${label} is required.`
      return 0
    }
    const value = Number(raw)
    if (!/^-?\d+(\.\d+)?$/.test(raw.trim()) || !Number.isFinite(value)) {
      errors[field] = `Enter a valid number for ${label.toLowerCase()}.`
      return 0
    }
    const decimals = raw.trim().split('.')[1]?.length ?? 0
    if ((exclusiveMin ? value <= min : value < min) || value > max) {
      errors[field] =
        `${label} must be ${exclusiveMin ? 'greater than' : 'at least'} ${min} and no more than ${max}.`
    } else if (decimals > places) {
      errors[field] =
        places === 0
          ? `${label} must be a whole number.`
          : `Use no more than ${places} decimal places.`
    }
    return value
  }
  const currentAge = read(
    form.currentAge,
    'currentAge',
    'Current age',
    0,
    2147483647,
    0,
  )
  const retirementAge = read(
    form.retirementAge,
    'retirementAge',
    'Retirement age',
    0,
    2147483647,
    0,
  )
  if (
    !errors.currentAge &&
    !errors.retirementAge &&
    (retirementAge < currentAge || retirementAge - currentAge > 120)
  ) {
    errors.retirementAge =
      'Retirement age must be between your current age and 120 years later.'
  }
  const growth = read(
    form.annualGrowthRate,
    'annualGrowthRate',
    'Annual growth',
    -100,
    100000,
    10,
    true,
  )
  const inflation = read(
    form.annualInflationRate,
    'annualInflationRate',
    'Annual inflation',
    -100,
    100000,
    10,
    true,
  )
  const percentage = (value: number) => Number((value / 100).toFixed(12))
  function readAccount(input: AccountForm, path: string): AccountInput {
    return {
      startingBalance: read(
        input.startingBalance,
        `${path}.startingBalance`,
        'Starting balance',
        0,
        999999999999999,
        2,
      ),
      initialAnnualContribution: read(
        input.initialAnnualContribution,
        `${path}.initialAnnualContribution`,
        'Annual contribution',
        0,
        999999999999999,
        2,
      ),
      annualContributionIncreaseRate: percentage(
        read(
          input.annualContributionIncreaseRate,
          `${path}.annualContributionIncreaseRate`,
          'Annual contribution increase',
          0,
          100000,
          10,
        ),
      ),
    }
  }
  const accounts = {} as Record<AccountType, AccountInput>
  for (const type of accountTypes) {
    accounts[type] = readAccount(form.accounts[type], `accounts.${type}`)
  }
  let spouse: ProjectionRequest['spouse']
  let spouseAgeAtRetirement: number | undefined
  if (form.marriedFilingJointly) {
    const spouseAccounts = {} as Record<RetirementAccountType, AccountInput>
    for (const type of retirementAccountTypes) {
      spouseAccounts[type] = readAccount(
        form.spouseAccounts[type],
        `spouse.accounts.${type}`,
      )
    }
    spouse = { accounts: spouseAccounts }
    if (form.spouseCurrentAge.trim()) {
      const spouseCurrentAge = read(
        form.spouseCurrentAge,
        'spouseCurrentAge',
        'Spouse’s current age',
        0,
        130,
        0,
      )
      spouseAgeAtRetirement = spouseCurrentAge + retirementAge - currentAge
    }
    if (!form.spouseUsesSameTimeline) {
      spouse.contributionYears = read(
        form.spouseContributionYears,
        'spouse.contributionYears',
        'Years until spouse stops contributing',
        0,
        120,
        0,
      )
    }
  }
  return Object.keys(errors).length
    ? { errors }
    : {
        errors,
        spouseAgeAtRetirement,
        request: {
          currentAge,
          retirementAge,
          annualGrowthRate: percentage(growth),
          annualInflationRate: percentage(inflation),
          contributionLimitYear: 2026,
          redirectExcessToBrokerage: form.redirectExcessToBrokerage,
          accounts,
          ...(spouse && { spouse }),
        },
      }
}

export const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})
export const compactMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
})
export function summarize(projection: Projection) {
  return projection.years.slice(1).reduce(
    (summary, year) => ({
      contributions: summary.contributions + year.total.actualContribution,
      growth: summary.growth + year.total.investmentGrowth,
      unfunded: summary.unfunded + year.total.unfundedContribution,
      redirected: summary.redirected + year.total.redirectedInContribution,
      cappedYears:
        summary.cappedYears +
        (year.total.unfundedContribution +
          year.total.redirectedOutContribution >
        0.000001
          ? 1
          : 0),
    }),
    { contributions: 0, growth: 0, unfunded: 0, redirected: 0, cappedYears: 0 },
  )
}
