import type { FederalTaxInput, FilingStatus } from './api/retirementForecast.ts'

export interface FederalTaxForm {
  enabled: boolean
  filingStatus?: FilingStatus
  useCustomDeduction: boolean
  customDeduction: string
  brokerageGainPercent: string
}

export const initialFederalTax: FederalTaxForm = {
  enabled: false,
  useCustomDeduction: false,
  customDeduction: '0',
  brokerageGainPercent: '70',
}

export function parseFederalTax(
  form: FederalTaxForm,
  filingStatus: FilingStatus,
  spouseAge: string,
): { value?: FederalTaxInput; error?: string } {
  if (!form.enabled) return {}
  const gainPercent = form.brokerageGainPercent.trim()
  if (!/^\d+(\.\d{1,4})?$/.test(gainPercent) || Number(gainPercent) > 100) {
    return {
      error:
        'Enter a brokerage gain percentage from 0 to 100, with up to four decimal places.',
    }
  }
  const age = filingStatus === 'MARRIED_FILING_JOINTLY' ? spouseAge.trim() : ''
  if (age && (!/^\d+$/.test(age) || Number(age) > 250)) {
    return { error: 'Enter a whole spouse age from 0 to 250.' }
  }
  const deduction = form.customDeduction.trim()
  if (form.useCustomDeduction && !/^\d{1,15}(\.\d{1,2})?$/.test(deduction)) {
    return {
      error:
        'Enter a nonnegative federal deduction in dollars, with up to two decimal places.',
    }
  }
  return {
    value: {
      filingStatus,
      spouseStartAge: age ? Number(age) : undefined,
      customDeduction: form.useCustomDeduction ? Number(deduction) : undefined,
      brokerageGainShare: Number((Number(gainPercent) / 100).toFixed(6)),
    },
  }
}
