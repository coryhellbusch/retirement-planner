export const socialSecuritySource = {
  title: 'SSA 2026 Annual Statistical Supplement, Table 6.A4',
  dataYear: 2025,
  url: 'https://www.ssa.gov/policy/docs/statcomps/supplement/2026/6a.html',
  calculatorUrl: 'https://www.ssa.gov/OACT/quickcalc/index.html',
  personalizedUrl: 'https://www.ssa.gov/benefits/calculators/',
  colaUrl: 'https://www.ssa.gov/oact/cola/colaseries.html',
} as const

// Average monthly newly awarded retired-worker benefits, all sexes, December rates.
// Age 66 excludes automatic disability conversions. Age 70 uses the published 70–74 group.
export const socialSecurityAverages = [
  { age: 62, monthly: 1418.4, note: '' },
  { age: 63, monthly: 1605.86, note: '' },
  { age: 64, monthly: 1723.94, note: '' },
  { age: 65, monthly: 2027.53, note: '' },
  {
    age: 66,
    monthly: 2495.26,
    note: 'New entitlements only; excludes disability conversions.',
  },
  { age: 67, monthly: 2608.3, note: '' },
  { age: 68, monthly: 2897.62, note: '' },
  { age: 69, monthly: 3169.4, note: '' },
  {
    age: 70,
    monthly: 3495.89,
    note: 'SSA publishes ages 70–74 together. This is a proxy, not an exact age-70 average.',
  },
] as const

export interface SocialSecurityForm {
  enabled: boolean
  claimAge: number
  estimateMode: 'average' | 'custom'
  customMonthly: string
}
export interface SocialSecurityRequest {
  claimAge: number
  monthlyBenefit: number
}
export function initialSocialSecurity(): SocialSecurityForm {
  return {
    enabled: false,
    claimAge: 67,
    estimateMode: 'average',
    customMonthly: '0',
  }
}
export function averageForAge(age: number) {
  const row = socialSecurityAverages.find((row) => row.age === age)
  if (!row) throw new RangeError('Claim age must be from 62 through 70.')
  return row
}
export function monthlyBenefitInput(form: SocialSecurityForm): string {
  return form.estimateMode === 'average'
    ? averageForAge(form.claimAge).monthly.toFixed(2)
    : form.customMonthly
}
export function parseSocialSecurity(form: SocialSecurityForm): {
  value: SocialSecurityRequest | null
  error?: string
} {
  if (!form.enabled) return { value: null }
  if (
    !Number.isInteger(form.claimAge) ||
    form.claimAge < 62 ||
    form.claimAge > 70
  ) {
    return { value: null, error: 'Choose a claim age from 62 through 70.' }
  }
  const raw = monthlyBenefitInput(form).trim()
  const value = Number(raw)
  if (
    !/^\d+(\.\d{1,2})?$/.test(raw) ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 999999999999999
  ) {
    return {
      value: null,
      error:
        'Enter a nonnegative monthly benefit with up to two decimal places. Use 0 for no benefit.',
    }
  }
  return { value: { claimAge: form.claimAge, monthlyBenefit: value } }
}
