import type { FilingStatus } from '../api/retirementForecast'
import type { FederalTaxForm } from '../federalTax'
import { NumberField } from './NumberField'

export function FederalTaxSection({
  form,
  onChange,
  filingStatus,
  jointBenefits,
}: {
  form: FederalTaxForm
  onChange: (form: FederalTaxForm) => void
  filingStatus: FilingStatus
  jointBenefits: boolean
}) {
  return (
    <section
      className="rounded-lg border border-stone-200 bg-stone-50 p-4"
      aria-labelledby="tax-heading"
    >
      <h2 id="tax-heading" className="mb-3 font-semibold">
        Federal income tax
      </h2>
      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(event) =>
            onChange({ ...form, enabled: event.target.checked })
          }
          className="size-5 accent-emerald-900"
        />
        Estimate federal income tax
      </label>
      {form.enabled && (
        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            Filing status in retirement
            <select
              value={filingStatus}
              disabled={jointBenefits}
              onChange={(event) =>
                onChange({
                  ...form,
                  filingStatus: event.target.value as FilingStatus,
                })
              }
              className="planner-select mt-2 block w-full rounded-lg border border-stone-300 bg-white p-3"
            >
              <option value="SINGLE">Single</option>
              <option value="MARRIED_FILING_JOINTLY">
                Married filing jointly
              </option>
            </select>
          </label>
          {jointBenefits && (
            <p className="text-xs text-slate-600">
              The federal estimate uses joint filing when spouse benefits are
              included.
            </p>
          )}
          <label className="flex cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={form.useCustomDeduction}
              onChange={(event) =>
                onChange({ ...form, useCustomDeduction: event.target.checked })
              }
              className="size-5 accent-emerald-900"
            />
            Use a custom federal deduction
          </label>
          {form.useCustomDeduction && (
            <NumberField
              name="federalTax.customDeduction"
              label="Annual federal deduction (today’s $)"
              value={form.customDeduction}
              onChange={(value) =>
                onChange({ ...form, customDeduction: value })
              }
              hint="Replaces the full standard deduction, including any age-based addition."
            />
          )}
          <NumberField
            name="federalTax.brokerageGainShare"
            label="Brokerage value from long-term gains (%)"
            value={form.brokerageGainPercent}
            onChange={(value) =>
              onChange({ ...form, brokerageGainPercent: value })
            }
            unit="%"
            hint="This share of every brokerage withdrawal is treated as a long-term capital gain. The rest is treated as return of principal."
          />
          <p className="text-xs leading-5 text-slate-600">
            Uses 2026 rules and the standard deduction by default. State taxes,
            credits, and investment surtaxes are excluded.
          </p>
        </div>
      )}
    </section>
  )
}
