import { useId } from 'react'
import { NumberField } from './NumberField'
import {
  averageForAge,
  monthlyBenefitInput,
  socialSecurityAverages,
  socialSecuritySource,
} from '../socialSecurity'
import type { SocialSecurityForm } from '../socialSecurity'

const monthlyMoney = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
})

export function SocialSecuritySection({
  form,
  onChange,
  spouse = false,
}: {
  form: SocialSecurityForm
  spouse?: boolean
  onChange: (value: SocialSecurityForm) => void
}) {
  const headingId = useId()
  const average = averageForAge(form.claimAge)
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-stone-200 bg-stone-50 p-4"
    >
      <h2 id={headingId} className="font-semibold">
        {spouse ? 'Spouse’s Social Security' : 'Your Social Security'}
      </h2>
      <label className="mt-3 flex min-h-10 cursor-pointer items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={form.enabled}
          onChange={(event) =>
            onChange({ ...form, enabled: event.target.checked })
          }
          className="size-5 accent-emerald-900"
        />
        {spouse
          ? 'Include spouse’s Social Security income'
          : 'Include Social Security income'}
      </label>
      {form.enabled && (
        <div className="mt-4 space-y-4">
          <label className="block text-sm font-medium">
            {spouse ? 'Spouse’s claim age' : 'Your claim age'}
            <select
              value={form.claimAge}
              onChange={(event) =>
                onChange({ ...form, claimAge: Number(event.target.value) })
              }
              className="planner-select mt-2 block w-full rounded-lg border border-stone-300 bg-white p-3"
            >
              {socialSecurityAverages.map((row) => (
                <option key={row.age} value={row.age}>
                  {row.age}
                </option>
              ))}
            </select>
          </label>
          <NumberField
            name={
              spouse
                ? 'spouseSocialSecurity.monthlyBenefit'
                : 'socialSecurity.monthlyBenefit'
            }
            label={
              spouse
                ? 'Spouse’s monthly benefit (today’s $)'
                : 'Monthly benefit (today’s $)'
            }
            value={monthlyBenefitInput(form)}
            onChange={(value) =>
              onChange({
                ...form,
                estimateMode: 'custom',
                customMonthly: value,
              })
            }
          />
          <p className="text-xs leading-5 text-slate-600">
            {form.estimateMode === 'average'
              ? 'Using the SSA reference average for this claim age. You can replace it with your own estimate.'
              : 'Using your estimate. Changing claim age keeps this amount; recheck it for the new claim age.'}
          </p>
          {average.note && (
            <p className="text-xs leading-5 text-amber-950">{average.note}</p>
          )}
          {form.estimateMode === 'custom' && (
            <button
              type="button"
              onClick={() => onChange({ ...form, estimateMode: 'average' })}
              className="min-h-10 text-sm font-medium text-emerald-800 underline underline-offset-4"
            >
              Use SSA age average ({monthlyMoney.format(average.monthly)}/month)
            </button>
          )}
          <a
            href={socialSecuritySource.calculatorUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block py-2 text-sm font-medium text-emerald-800 underline underline-offset-4"
          >
            Fine-tune with the SSA Quick Calculator ↗
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="text-xs leading-5 text-slate-600">
            Choose today’s dollars in the SSA calculator and enter its monthly
            estimate here. Benefits reduce the portfolio withdrawals needed to
            meet your spending target. Income above that target is shown
            separately and is not reinvested.
          </p>
          <p className="text-xs leading-5 text-slate-600">
            We assume future benefit increases match forecast inflation,
            independently of the spending-inflation checkbox. In today’s
            dollars, benefit purchasing power stays steady when inflation is
            nonnegative. During deflation we assume no nominal benefit cut.
            Actual future COLAs are unknown.
          </p>
          <details className="text-xs leading-5 text-slate-600">
            <summary className="cursor-pointer font-medium">
              SSA averages and source limitations
            </summary>
            <p className="mt-3">
              These are 2025 award averages from the 2026 Supplement—not
              personalized estimates or an age-only benefit formula. They are
              historical dollar amounts with no price adjustment to today.
              Different age groups have different earnings histories. Replace
              the reference amount with your own current estimate for planning.
            </p>
            <table className="mt-3 w-full text-left tabular-nums">
              <caption className="sr-only">
                Historical average monthly retired-worker award by claim-age
                group
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="py-2">
                    Claim age
                  </th>
                  <th scope="col" className="py-2 text-right">
                    Monthly average
                  </th>
                </tr>
              </thead>
              <tbody>
                {socialSecurityAverages.map((row) => (
                  <tr key={row.age} className="border-t border-stone-200">
                    <th scope="row" className="py-2 font-normal">
                      {row.age === 70
                        ? '70 (70–74 proxy)'
                        : row.age === 66
                          ? '66 (new entitlements)'
                          : row.age}
                    </th>
                    <td className="py-2 text-right">
                      {monthlyMoney.format(row.monthly)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a
              href={socialSecuritySource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 block py-2 text-emerald-800 underline"
            >
              SSA Table 6.A4 · 2025 awards ↗
            </a>
            <p>
              Estimates assume eligibility and full-year benefits beginning at
              the selected age. No earnings test, benefits based on another
              person’s work record, or Medicare deductions are modeled. Federal
              tax estimates include the taxable portion of benefits when
              enabled.
            </p>
          </details>
        </div>
      )}
    </section>
  )
}
