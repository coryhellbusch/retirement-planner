import { accountTypes } from '../model.ts'
import type { AccountType } from '../model.ts'

export type FilingStatus = 'SINGLE' | 'MARRIED_FILING_JOINTLY'
export interface FederalTaxInput {
  filingStatus: FilingStatus
  spouseStartAge?: number
  customDeduction?: number
  brokerageGainShare: number
}
const federalTaxKeys = [
  'deduction',
  'taxableSocialSecurity',
  'brokerageGains',
  'ordinaryIncomeTax',
  'capitalGainsTax',
  'totalTax',
  'afterTaxCash',
] as const
type FederalTaxEstimate = Record<(typeof federalTaxKeys)[number], number>

export interface RetirementYear {
  startAge: number
  federalTax?: FederalTaxEstimate | null
  openingBalance: number
  spendingTarget: number
  socialSecurityIncome: number
  primarySocialSecurityIncome: number
  spouseSocialSecurityIncome: number
  incomeAppliedToSpending: number
  excessIncome: number
  requestedWithdrawal: number
  withdrawal: number
  shortfall: number
  endingBalance: number
  accounts: Record<AccountType, { withdrawal: number; endingBalance: number }>
}
export interface RetirementResult {
  startingBalance: number
  years: RetirementYear[]
}
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
function nonnegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
const amountKeys = [
  'openingBalance',
  'spendingTarget',
  'socialSecurityIncome',
  'primarySocialSecurityIncome',
  'spouseSocialSecurityIncome',
  'incomeAppliedToSpending',
  'excessIncome',
  'requestedWithdrawal',
  'withdrawal',
  'shortfall',
  'endingBalance',
] as const

function isFederalTaxEstimate(value: unknown): value is FederalTaxEstimate {
  return record(value) && federalTaxKeys.every((key) => nonnegative(value[key]))
}

export function isRetirementResult(
  value: unknown,
  startAge: number,
  endAge: number,
  includeFederalTax = false,
): value is RetirementResult {
  return (
    record(value) &&
    nonnegative(value.startingBalance) &&
    Array.isArray(value.years) &&
    value.years.length > 0 &&
    value.years.length === endAge - startAge &&
    value.years.every(
      (year: unknown, index: number) =>
        record(year) &&
        year.startAge === startAge + index &&
        amountKeys.every((key) => nonnegative(year[key])) &&
        (includeFederalTax
          ? isFederalTaxEstimate(year.federalTax)
          : year.federalTax == null) &&
        record(year.accounts) &&
        accountTypes.every(
          (type) =>
            record(year.accounts) &&
            record(year.accounts[type]) &&
            nonnegative(year.accounts[type].withdrawal) &&
            nonnegative(year.accounts[type].endingBalance),
        ),
    )
  )
}
export function retirementErrorMessage(value: unknown): string {
  if (record(value)) {
    if (Array.isArray(value.errors)) {
      const errors = value.errors.filter(
        (error: unknown) =>
          record(error) &&
          typeof error.field === 'string' &&
          typeof error.message === 'string',
      )
      if (errors.length)
        return errors
          .map((error) => `${error.field}: ${error.message}`)
          .join(' · ')
    }
    if (typeof value.detail === 'string') return value.detail
  }
  return 'The forecast service is unavailable. Please try again.'
}
