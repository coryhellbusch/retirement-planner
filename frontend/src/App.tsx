import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { calculateProjection, ProjectionError } from './api/projections'
import {
  accountLabels,
  accountTypes,
  buildRequest,
  exampleForm,
  initialForm,
  retirementAccountTypes,
} from './model'
import type { AccountForm, AccountType, FieldErrors, Projection } from './model'
import { NumberField } from './components/NumberField'
import { ProjectionResults } from './components/ProjectionResults'

import { RetirementForecast } from './components/RetirementForecast'

export default function App() {
  const [phase, setPhase] = useState<'saving' | 'retired'>('saving')
  function openRetirement() {
    setPhase('retired')
    requestAnimationFrame(() =>
      document.getElementById('retirement-heading')?.focus(),
    )
  }
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    projection: Projection
    snapshot: string
    spouseAgeAtRetirement?: number
    savingsInflationRate: number
  } | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const stale = Boolean(result && result.snapshot !== JSON.stringify(form))

  useEffect(() => {
    if (!result) return
    const heading = document.getElementById('results-heading')
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start' })
  }, [result])

  function change(
    field:
      | 'currentAge'
      | 'retirementAge'
      | 'annualGrowthRate'
      | 'annualInflationRate'
      | 'spouseCurrentAge'
      | 'spouseContributionYears',
    value: string,
  ) {
    setForm((previous) => ({ ...previous, [field]: value }))
    setErrors((previous) => {
      const next = { ...previous }
      delete next[
        field === 'spouseContributionYears' ? 'spouse.contributionYears' : field
      ]
      return next
    })
  }
  function renderAccount(type: AccountType, spouse = false) {
    const group = spouse && type !== 'BROKERAGE' ? 'spouseAccounts' : 'accounts'
    const path = `${group === 'spouseAccounts' ? 'spouse.accounts' : 'accounts'}.${type}`
    const input =
      group === 'spouseAccounts' && type !== 'BROKERAGE'
        ? form.spouseAccounts[type]
        : form.accounts[type]

    function changeAccount(field: keyof AccountForm, value: string) {
      setForm((previous) => {
        const account =
          group === 'spouseAccounts' && type !== 'BROKERAGE'
            ? previous.spouseAccounts[type]
            : previous.accounts[type]
        return {
          ...previous,
          [group]: {
            ...previous[group],
            [type]: { ...account, [field]: value },
          },
        }
      })
      setErrors((previous) => {
        const next = { ...previous }
        delete next[`${path}.${field}`]
        return next
      })
    }

    return (
      <details
        key={path}
        open={
          (!spouse && type === 'TRADITIONAL_401K') ||
          Object.keys(errors).some((key) => key.startsWith(`${path}.`))
        }
      >
        <summary className="cursor-pointer py-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-emerald-800">
          {type === 'BROKERAGE' && form.marriedFilingJointly
            ? 'Shared brokerage'
            : accountLabels[type]}
        </summary>
        <div className="space-y-4 pb-6">
          <NumberField
            name={`${path}.startingBalance`}
            label="Starting balance ($)"
            value={input.startingBalance}
            onChange={(value) => changeAccount('startingBalance', value)}
            error={errors[`${path}.startingBalance`]}
          />
          <NumberField
            name={`${path}.initialAnnualContribution`}
            label="Annual contribution ($)"
            value={input.initialAnnualContribution}
            onChange={(value) =>
              changeAccount('initialAnnualContribution', value)
            }
            error={errors[`${path}.initialAnnualContribution`]}
          />
          <NumberField
            name={`${path}.annualContributionIncreaseRate`}
            label="Annual contribution increase (%)"
            unit="%"
            value={input.annualContributionIncreaseRate}
            onChange={(value) =>
              changeAccount('annualContributionIncreaseRate', value)
            }
            error={errors[`${path}.annualContributionIncreaseRate`]}
            hint={
              type === 'BROKERAGE'
                ? '0 keeps planned contributions constant. Redirected excess is added separately.'
                : '0 keeps contributions constant. Increases stop at the shared contribution cap.'
            }
          />
        </div>
      </details>
    )
  }

  function changeTimelineOption(
    field: 'marriedFilingJointly' | 'spouseUsesSameTimeline',
    checked: boolean,
  ) {
    setForm((previous) => ({ ...previous, [field]: checked }))
    setErrors({})
    setError('')
  }

  function focusError() {
    requestAnimationFrame(() =>
      formRef.current
        ?.querySelector<HTMLInputElement>('[aria-invalid="true"]')
        ?.focus(),
    )
  }
  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setError('')
    const parsed = buildRequest(form)
    setErrors(parsed.errors)
    if (!parsed.request) {
      setError('Please check the highlighted fields.')
      focusError()
      return
    }
    setLoading(true)
    try {
      const projection = await calculateProjection(parsed.request)
      setResult({
        projection,
        snapshot: JSON.stringify(form),
        spouseAgeAtRetirement: parsed.spouseAgeAtRetirement,
        savingsInflationRate: parsed.request.annualInflationRate,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Please try again.')
      if (cause instanceof ProjectionError) {
        setErrors(cause.fields)
        focusError()
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:block focus:p-4"
      >
        Skip to content
      </a>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <span className="flex items-center gap-3 font-semibold tracking-tight">
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-full bg-emerald-900 text-sm text-white"
            >
              R
            </span>
            Retirement Planner
          </span>
          <span className="hidden text-xs uppercase tracking-widest text-slate-500 sm:block">
            Accumulation forecast
          </span>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-12">
        <nav aria-label="Planner phase" className="mb-8 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={phase === 'saving'}
            onClick={() => setPhase('saving')}
            className={`rounded-lg border px-4 py-2 text-sm font-semibold ${phase === 'saving' ? 'bg-emerald-900 text-white' : 'bg-white'}`}
          >
            Saving for retirement
          </button>
          <button
            type="button"
            aria-pressed={phase === 'retired'}
            onClick={openRetirement}
            className={`rounded-lg border px-4 py-2 text-sm font-semibold ${phase === 'retired' ? 'bg-emerald-900 text-white' : 'bg-white'}`}
          >
            In retirement
          </button>
        </nav>
        <div hidden={phase !== 'retired'}>
          <RetirementForecast
            source={result?.projection.years.at(-1)}
            sourceStale={stale}
            sourceSpouseAge={result?.spouseAgeAtRetirement}
            sourceInflationRate={result?.savingsInflationRate}
          />
        </div>
        <div hidden={phase !== 'saving'}>
          <div className="mb-10 max-w-2xl">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-800">
              Plan with perspective
            </p>
            <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
              A clearer picture of your future.
            </h1>
            <p className="mt-4 leading-7 text-slate-600">
              Explore how your contributions and investment growth could shape
              your savings at retirement. See the numbers with inflation in
              view.
            </p>
          </div>
          <div className="grid items-start gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
            <form
              ref={formRef}
              onSubmit={calculate}
              noValidate
              aria-label="Retirement assumptions"
              className="min-w-0 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6"
            >
              <fieldset disabled={loading} className="min-w-0">
                <legend className="text-lg font-semibold">
                  Your assumptions
                </legend>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Enter your assumptions or load a hypothetical example to get
                  started.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setForm(exampleForm())
                    setErrors({})
                    setError('')
                  }}
                  className="mt-3 min-h-10 text-sm font-medium text-emerald-800 underline decoration-emerald-200 underline-offset-4 hover:decoration-emerald-800 focus-visible:outline-2 focus-visible:outline-emerald-800"
                >
                  Load example
                </button>
                <div className="mt-5 grid grid-cols-2 gap-4">
                  <NumberField
                    name="currentAge"
                    label="Current age"
                    whole
                    value={form.currentAge}
                    onChange={(value) => change('currentAge', value)}
                    error={errors.currentAge}
                  />
                  <NumberField
                    name="retirementAge"
                    label="Retirement age"
                    whole
                    value={form.retirementAge}
                    onChange={(value) => change('retirementAge', value)}
                    error={errors.retirementAge}
                  />
                  <NumberField
                    name="annualGrowthRate"
                    label="Annual growth (%)"
                    unit="%"
                    value={form.annualGrowthRate}
                    onChange={(value) => change('annualGrowthRate', value)}
                    error={errors.annualGrowthRate}
                  />
                  <NumberField
                    name="annualInflationRate"
                    label="Inflation (%)"
                    unit="%"
                    value={form.annualInflationRate}
                    onChange={(value) => change('annualInflationRate', value)}
                    error={errors.annualInflationRate}
                  />
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  Enter 8 for 8%. Growth is an effective annual rate. Negative
                  growth is supported.
                </p>
                <div className="mt-7 border-t border-stone-200 pt-6">
                  <h2 className="font-semibold">Your accounts</h2>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    Annual contributions are split into equal beginning-of-month
                    deposits. Enter 0 for unused accounts.
                  </p>
                </div>
                <label className="mt-4 flex cursor-pointer items-center gap-3 text-sm font-semibold">
                  <input
                    type="checkbox"
                    name="marriedFilingJointly"
                    checked={form.marriedFilingJointly}
                    onChange={(event) =>
                      changeTimelineOption(
                        'marriedFilingJointly',
                        event.target.checked,
                      )
                    }
                    className="size-5 shrink-0 accent-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                  />
                  Married filing jointly
                </label>
                {form.marriedFilingJointly ? (
                  <>
                    <div
                      className="mt-5"
                      role="group"
                      aria-labelledby="your-retirement-accounts"
                    >
                      <h3
                        id="your-retirement-accounts"
                        className="text-sm font-semibold text-slate-600"
                      >
                        Your retirement accounts
                      </h3>
                      <div className="mt-1 divide-y divide-stone-200">
                        {retirementAccountTypes.map((type) =>
                          renderAccount(type),
                        )}
                      </div>
                    </div>
                    <div
                      className="mt-2 border-t border-stone-200 pt-4"
                      role="group"
                      aria-labelledby="spouse-retirement-accounts"
                    >
                      <h3
                        id="spouse-retirement-accounts"
                        className="text-sm font-semibold text-slate-600"
                      >
                        Spouse’s retirement accounts
                      </h3>
                      <div className="mt-3">
                        <NumberField
                          name="spouseCurrentAge"
                          label="Spouse’s current age"
                          value={form.spouseCurrentAge}
                          onChange={(value) =>
                            change('spouseCurrentAge', value)
                          }
                          error={errors.spouseCurrentAge}
                          whole
                          hint="Optional. Used to estimate the age-based federal deduction in retirement."
                        />
                      </div>
                      <label className="mt-3 flex cursor-pointer items-center gap-3 text-sm">
                        <input
                          type="checkbox"
                          name="spouseUsesSameTimeline"
                          checked={form.spouseUsesSameTimeline}
                          onChange={(event) =>
                            changeTimelineOption(
                              'spouseUsesSameTimeline',
                              event.target.checked,
                            )
                          }
                          className="size-5 shrink-0 accent-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                        />
                        Use the same contribution timeline
                      </label>
                      {!form.spouseUsesSameTimeline && (
                        <div className="mt-4">
                          <NumberField
                            name="spouse.contributionYears"
                            label="Years until spouse stops contributing"
                            value={form.spouseContributionYears}
                            onChange={(value) =>
                              change('spouseContributionYears', value)
                            }
                            error={errors['spouse.contributionYears']}
                            whole
                            hint="Enter full years from today, or 0 to stop now. Existing balances stay invested through your retirement age."
                          />
                        </div>
                      )}
                      <div className="mt-2 divide-y divide-stone-200">
                        {retirementAccountTypes.map((type) =>
                          renderAccount(type, true),
                        )}
                      </div>
                    </div>
                    <div className="border-t border-stone-200">
                      {renderAccount('BROKERAGE')}
                    </div>
                  </>
                ) : (
                  <div className="mt-4 divide-y divide-stone-200">
                    {accountTypes.map((type) => renderAccount(type))}
                  </div>
                )}
                <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                  <input
                    type="checkbox"
                    name="redirectExcessToBrokerage"
                    checked={form.redirectExcessToBrokerage}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        redirectExcessToBrokerage: event.target.checked,
                      }))
                    }
                    className="mt-1 size-5 shrink-0 accent-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800"
                    aria-describedby="brokerage-overflow-hint"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-emerald-950">
                      Invest excess contributions in brokerage
                    </span>
                    <span
                      id="brokerage-overflow-hint"
                      className="mt-1 block text-xs leading-5 text-slate-600"
                    >
                      Add any contributions above the retirement-account caps to
                      your planned brokerage deposits. Uncheck to leave that
                      excess uninvested.
                    </span>
                  </span>
                </label>
                <p className="mt-4 rounded-lg bg-stone-50 p-3 text-xs leading-5 text-slate-600">
                  The 2026 base caps stay fixed at $24,500 per person across
                  traditional and Roth 401(k)s and $7,500 per person across
                  traditional and Roth IRAs.{' '}
                  {form.marriedFilingJointly &&
                    'Together, that’s up to $49,000 for 401(k)s and $15,000 for IRAs. '}
                  Catch-ups, employer contributions, and eligibility checks are
                  excluded.
                </p>
                {error && (
                  <p
                    role="alert"
                    className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-800"
                  >
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={loading}
                  className="mt-6 flex min-h-12 w-full items-center justify-between gap-4 rounded-lg bg-emerald-900 px-5 py-3 font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {loading ? 'Calculating…' : 'Calculate forecast'}
                  <span aria-hidden="true">↗</span>
                </button>
              </fieldset>
              <p
                role="status"
                className="mt-3 text-xs leading-5 text-slate-500"
              >
                {loading
                  ? 'Calculating your forecast…'
                  : result
                    ? 'Forecast ready. Results appear beside this form on larger screens, or below on smaller screens.'
                    : 'Nothing is saved. Your assumptions are sent to the forecast service only when you calculate.'}
              </p>
            </form>
            {result ? (
              <div className="min-w-0">
                <button
                  type="button"
                  disabled={stale}
                  onClick={openRetirement}
                  className="mb-5 rounded-lg bg-emerald-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Continue to retirement forecast →
                </button>
                <ProjectionResults
                  key={result.snapshot}
                  projection={result.projection}
                  stale={stale}
                />
              </div>
            ) : (
              <section
                aria-labelledby="empty-heading"
                className="rounded-2xl border border-stone-200 bg-white px-6 py-14 sm:px-10"
              >
                <span
                  aria-hidden="true"
                  className="mb-8 block h-1 w-12 bg-emerald-800"
                />
                <p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">
                  From assumptions to outlook
                </p>
                <h2
                  id="empty-heading"
                  className="mt-4 max-w-md font-serif text-3xl leading-tight"
                >
                  See what steady progress could look like.
                </h2>
                <p className="mt-5 max-w-md text-sm leading-7 text-slate-600">
                  Calculate the example or adjust the assumptions to see your
                  projected balance, the impact of inflation, and where your
                  savings come from.
                </p>
                <ul className="mt-8 space-y-4 text-sm text-slate-600">
                  <li>01 · Savings at retirement in both dollar views</li>
                  <li>02 · An interactive year-by-year chart</li>
                  <li>03 · Contributions and investment growth, explained</li>
                </ul>
              </section>
            )}
          </div>
        </div>
      </main>
      <footer className="mx-auto max-w-7xl border-t border-stone-200 px-5 py-6 text-xs leading-5 text-slate-500 sm:px-8">
        A planning illustration, not a guarantee. Federal income tax estimates
        are available in retirement. Social Security is optional in the
        retirement forecast.
      </footer>
    </div>
  )
}
