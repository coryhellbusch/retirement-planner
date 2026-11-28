import { useState } from 'react'
import type { FormEvent } from 'react'
import { accountLabels, accountTypes, money } from '../model'
import type { AccountType, DollarBasis, ProjectionYear } from '../model'
import { BalanceChart } from './BalanceChart'
import { NumberField } from './NumberField'
import { SocialSecuritySection } from './SocialSecuritySection'
import { FederalTaxSection } from './FederalTaxSection'
import { initialFederalTax, parseFederalTax } from '../federalTax'
import { initialSocialSecurity, parseSocialSecurity } from '../socialSecurity'
import {
  isRetirementResult,
  retirementErrorMessage,
} from '../api/retirementForecast'
import type { RetirementResult } from '../api/retirementForecast'

type Mode = 'INITIAL_PERCENT' | 'ANNUAL_PERCENT' | 'DOLLARS'

const panel = 'min-w-0 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6'
const zeroBalances = Object.fromEntries(
  accountTypes.map((type) => [type, '0']),
) as Record<AccountType, string>

export function RetirementForecast({
  source,
  sourceStale,
  sourceSpouseAge,
  sourceInflationRate,
}: {
  source?: ProjectionYear
  sourceStale: boolean
  sourceSpouseAge?: number
  sourceInflationRate?: number
}) {
  const [age, setAge] = useState('65')
  const [endAge, setEndAge] = useState('100')
  const [manual, setManual] = useState(zeroBalances)
  const [growth, setGrowth] = useState('0')
  const [inflation, setInflation] = useState('0')
  const [mode, setMode] = useState<Mode>('INITIAL_PERCENT')
  const [percent, setPercent] = useState('4')
  const [annualPercent, setAnnualPercent] = useState('4')
  const [dollars, setDollars] = useState('0')
  const [adjust, setAdjust] = useState(true)
  const [socialSecurity, setSocialSecurity] = useState(initialSocialSecurity)
  const parsedSocialSecurity = parseSocialSecurity(socialSecurity)
  const [spouseSocialSecurity, setSpouseSocialSecurity] = useState(
    initialSocialSecurity,
  )
  const parsedSpouseBenefit = parseSocialSecurity(spouseSocialSecurity)
  const [spouseAgeOverride, setSpouseAgeOverride] = useState<string>()
  const spouseAge = spouseAgeOverride ?? sourceSpouseAge?.toString() ?? ''
  const spouseAgeValid =
    /^\d+$/.test(spouseAge.trim()) && Number(spouseAge) <= 250
  const [federalTax, setFederalTax] = useState(initialFederalTax)
  const jointSavings = Boolean(source?.spouseAccounts?.TRADITIONAL_401K)
  const filingStatus = spouseSocialSecurity.enabled
    ? 'MARRIED_FILING_JOINTLY'
    : (federalTax.filingStatus ??
      (jointSavings ? 'MARRIED_FILING_JOINTLY' : 'SINGLE'))
  const parsedFederalTax = parseFederalTax(federalTax, filingStatus, spouseAge)
  const [basis, setBasis] = useState<DollarBasis>('todaysDollarBalance')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    data: RetirementResult
    key: string
    includesSpouseBenefit: boolean
    startingDollarFactor: number
    retirementInflationRate: number
  }>()
  const balances = Object.fromEntries(
    accountTypes.map((type) => {
      if (!source) return [type, Number(manual[type])]
      const spouseBalance =
        type === 'BROKERAGE' ? undefined : source.spouseAccounts?.[type]
      return [
        type,
        source.accounts[type].todaysDollarBalance +
          (spouseBalance?.todaysDollarBalance ?? 0),
      ]
    }),
  ) as Record<AccountType, number>
  const total =
    source?.total.todaysDollarBalance ??
    Object.values(balances).reduce((a, b) => a + b, 0)
  const startAge = source?.age ?? Number(age)
  const spendingInput =
    mode === 'DOLLARS'
      ? dollars
      : mode === 'ANNUAL_PERCENT'
        ? annualPercent
        : percent
  const startingDollarFactor =
    (1 + (sourceInflationRate ?? 0)) ** (source?.year ?? 0)
  const request = {
    startAge,
    endAge: Number(endAge),
    balances,
    annualGrowthRate: Number((Number(growth) / 100).toFixed(8)),
    inflationRate: Number((Number(inflation) / 100).toFixed(8)),
    mode,
    spending:
      mode === 'DOLLARS'
        ? Number(dollars)
        : Number((Number(spendingInput) / 100).toFixed(8)),
    adjustForInflation: mode !== 'ANNUAL_PERCENT' && adjust,
    socialSecurity: parsedSocialSecurity.value,
    spouseSocialSecurity:
      parsedSpouseBenefit.value && spouseAgeValid
        ? { startAge: Number(spouseAge), benefit: parsedSpouseBenefit.value }
        : null,
    federalTax: parsedFederalTax.value,
  }
  const key = JSON.stringify({
    request,
    socialSecurity,
    spouseSocialSecurity,
    spouseAge: spouseSocialSecurity.enabled ? spouseAge : undefined,
    startingDollarFactor,
    taxValidationError: parsedFederalTax.error,
  })
  const stale = sourceStale || (result && result.key !== key)

  async function calculate(event: FormEvent) {
    event.preventDefault()
    if (loading || sourceStale) return
    setError('')
    if (parsedSocialSecurity.error) {
      setError(parsedSocialSecurity.error)
      return
    }
    if (parsedSpouseBenefit.error) {
      setError('Spouse’s Social Security: ' + parsedSpouseBenefit.error)
      return
    }
    if (spouseSocialSecurity.enabled && !spouseAgeValid) {
      setError(
        'Enter a whole age from 0 to 250 for your spouse at the start of your retirement.',
      )
      return
    }
    if (parsedFederalTax.error) {
      setError(parsedFederalTax.error)
      return
    }
    const numericInputs = [
      endAge,
      growth,
      inflation,
      spendingInput,
      ...(source ? [] : [age, ...Object.values(manual)]),
    ]
    if (
      numericInputs.some(
        (value) =>
          !/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()) ||
          !Number.isFinite(Number(value)),
      )
    ) {
      setError(
        'Enter a valid number in every field. Use zero for unused accounts.',
      )
      return
    }
    setLoading(true)
    try {
      const response = await fetch('/api/retirement-forecasts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(15000),
      })
      const data: unknown = await response.json().catch(() => null)
      if (!response.ok) throw new Error(retirementErrorMessage(data))
      if (
        !isRetirementResult(
          data,
          startAge,
          request.endAge,
          Boolean(request.federalTax),
        )
      ) {
        throw new Error('The retirement forecast response was incomplete.')
      }
      setResult({
        data,
        key,
        includesSpouseBenefit: Boolean(request.spouseSocialSecurity),
        startingDollarFactor,
        retirementInflationRate: request.inflationRate,
      })
      requestAnimationFrame(() =>
        document.getElementById('drawdown-results')?.focus(),
      )
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not calculate the forecast.',
      )
    } finally {
      setLoading(false)
    }
  }
  const years = result?.data.years
  const basisLabel =
    basis === 'todaysDollarBalance' ? 'today’s dollars' : 'future dollars'
  function futureAmount(value: number, elapsedYears: number) {
    if (!result || value === 0) return value
    return (
      value *
      result.startingDollarFactor *
      (1 + result.retirementInflationRate) ** elapsedYears
    )
  }
  function displayAmount(value: number, elapsedYears = 0) {
    return basis === 'futureDollarBalance'
      ? futureAmount(value, elapsedYears)
      : value
  }
  const end = years?.at(-1)
  const firstYearTax = years?.[0].federalTax
  const firstShortfall = years?.find((year) => year.shortfall > 0)
  const chartYears = result
    ? [
        {
          year: 0,
          age: result.data.years[0].startAge,
          total: {
            todaysDollarBalance: result.data.startingBalance,
            futureDollarBalance: futureAmount(result.data.startingBalance, 0),
          },
        },
        ...result.data.years.map((year, i) => ({
          year: i + 1,
          age: year.startAge + 1,
          total: {
            todaysDollarBalance: year.endingBalance,
            futureDollarBalance: futureAmount(year.endingBalance, i + 1),
          },
        })),
      ]
    : []

  return (
    <section aria-labelledby="retirement-heading">
      <h1
        id="retirement-heading"
        tabIndex={-1}
        className="font-serif text-4xl tracking-tight"
      >
        In retirement
      </h1>
      <p className="mb-8 mt-3 text-slate-600">
        Plan spending using savings and optional Social Security income. Enter
        amounts in today’s dollars.
      </p>
      <div className="grid items-start gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <form className={panel} onSubmit={calculate}>
          <fieldset disabled={loading} className="min-w-0 space-y-4">
            <legend className="mb-4 text-lg font-semibold">
              Retirement assumptions
            </legend>
            {source ? (
              <div className="rounded-lg bg-emerald-50 p-4">
                <p className="text-sm">
                  From your savings forecast · age {startAge} · today’s dollars
                </p>
                <p className="mt-1 text-2xl font-semibold">
                  {money.format(total)}
                </p>
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer">
                    {source.spouseAccounts?.TRADITIONAL_401K
                      ? 'Combined starting balances by account type'
                      : 'Starting balances by account'}
                  </summary>
                  <dl className="mt-2 space-y-1">
                    {accountTypes.map((type) => (
                      <div key={type} className="flex justify-between gap-2">
                        <dt>{accountLabels[type]}</dt>
                        <dd>{money.format(balances[type])}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </div>
            ) : (
              <>
                <p className="text-sm text-slate-600">
                  Run a savings forecast to bring balances here, or enter
                  starting balances below.
                </p>
                <NumberField
                  name="startAge"
                  label="Retirement age"
                  value={age}
                  onChange={setAge}
                  whole
                />
                <details
                  className="rounded-lg border border-stone-200 p-3"
                  open
                >
                  <summary className="cursor-pointer font-medium">
                    Starting balances
                  </summary>
                  <div className="mt-3 space-y-3">
                    {accountTypes.map((type) => (
                      <NumberField
                        key={type}
                        name={type}
                        label={accountLabels[type] + ' ($)'}
                        value={manual[type]}
                        onChange={(value) =>
                          setManual((previous) => ({
                            ...previous,
                            [type]: value,
                          }))
                        }
                      />
                    ))}
                  </div>
                </details>
              </>
            )}
            <NumberField
              name="endAge"
              label="End age"
              value={endAge}
              onChange={setEndAge}
              whole
              hint="The forecast ends when you reach this age."
            />
            <NumberField
              name="retirementGrowth"
              label="Annual investment growth (%)"
              value={growth}
              onChange={setGrowth}
              unit="%"
              hint="Before inflation."
            />
            <NumberField
              name="retirementInflation"
              label="Annual inflation (%)"
              value={inflation}
              onChange={setInflation}
              unit="%"
            />
            <label className="block text-sm font-medium">
              Withdrawal method
              <select
                className="planner-select mt-2 block w-full rounded-lg border border-stone-300 bg-white p-3"
                value={mode}
                onChange={(event) => setMode(event.target.value as Mode)}
              >
                <option value="INITIAL_PERCENT">
                  Percentage of starting balance (4% rule)
                </option>
                <option value="ANNUAL_PERCENT">
                  Percentage of each year’s opening balance
                </option>
                <option value="DOLLARS">Fixed annual dollar amount</option>
              </select>
            </label>
            {mode === 'DOLLARS' ? (
              <NumberField
                name="spending"
                label="Annual spending target (today’s $)"
                value={dollars}
                onChange={setDollars}
              />
            ) : (
              <NumberField
                name="withdrawalRate"
                label="Withdrawal rate (%)"
                value={spendingInput}
                onChange={
                  mode === 'ANNUAL_PERCENT' ? setAnnualPercent : setPercent
                }
                unit="%"
              />
            )}
            {mode !== 'ANNUAL_PERCENT' ? (
              <label className="flex items-start gap-3 rounded-lg bg-stone-50 p-3 text-sm">
                <input
                  className="mt-0.5 size-4 accent-emerald-900"
                  type="checkbox"
                  checked={adjust}
                  onChange={(event) => setAdjust(event.target.checked)}
                />{' '}
                Adjust spending for inflation
              </label>
            ) : (
              <p className="text-sm text-slate-600">
                Spending changes with the portfolio balance each year. No
                separate inflation increase is applied.
              </p>
            )}
            <p className="text-sm text-slate-600">
              First-year spending target:{' '}
              <strong>
                {money.format(
                  mode === 'DOLLARS'
                    ? Number(dollars)
                    : (total * Number(spendingInput)) / 100,
                )}
              </strong>{' '}
              before Social Security income or any shortfall.
            </p>
            <SocialSecuritySection
              form={socialSecurity}
              onChange={setSocialSecurity}
            />
            <SocialSecuritySection
              form={spouseSocialSecurity}
              onChange={setSpouseSocialSecurity}
              spouse
            />
            {(spouseSocialSecurity.enabled ||
              (federalTax.enabled &&
                filingStatus === 'MARRIED_FILING_JOINTLY')) && (
              <NumberField
                name="spouseStartAge"
                label="Spouse’s age when your retirement starts"
                value={spouseAge}
                onChange={setSpouseAgeOverride}
                whole
                hint={
                  spouseSocialSecurity.enabled
                    ? 'Used to determine when your spouse reaches their claim age.'
                    : 'Optional. Enter an age to include your spouse’s age-based deduction.'
                }
              />
            )}
            <FederalTaxSection
              form={federalTax}
              onChange={setFederalTax}
              filingStatus={filingStatus}
              jointBenefits={spouseSocialSecurity.enabled}
            />
            {sourceStale && (
              <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm">
                Recalculate your savings forecast before using its balances
                here.
              </p>
            )}
            {error && (
              <p
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </p>
            )}
            <button
              disabled={sourceStale || loading}
              className="w-full rounded-lg bg-emerald-900 px-4 py-3 font-medium text-white disabled:opacity-50"
            >
              {loading ? 'Calculating…' : 'Calculate retirement forecast'}
            </button>
          </fieldset>
        </form>
        <div className={panel}>
          <h2
            id="drawdown-results"
            tabIndex={-1}
            className="font-serif text-2xl"
          >
            Retirement outlook
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Social Security reduces the portfolio withdrawal needed to cover
            your spending target. Remaining withdrawals come from each account
            proportionally, before growth.
          </p>
          {result && years && end && (
            <>
              {stale && (
                <p
                  role="status"
                  className="mt-4 rounded-lg bg-amber-50 p-3 text-sm"
                >
                  These results are from your last calculation. Update the
                  forecast to use the current assumptions.
                </p>
              )}
              <label className="mt-5 block max-w-56 text-sm font-medium">
                Show results in
                <select
                  className="planner-select mt-2 block w-full rounded-lg border border-stone-300 bg-white p-3"
                  value={basis}
                  onChange={(event) =>
                    setBasis(event.target.value as DollarBasis)
                  }
                >
                  <option value="todaysDollarBalance">Today’s dollars</option>
                  <option value="futureDollarBalance">Future dollars</option>
                </select>
              </label>
              <p className="mt-4 text-3xl font-semibold">
                {money.format(displayAmount(end.endingBalance, years.length))}
              </p>
              <p className="text-sm text-slate-600">
                Balance at age {end.startAge + 1} in {basisLabel}
              </p>
              <p
                className={`mt-4 rounded-lg p-3 text-sm ${firstShortfall ? 'bg-amber-50' : 'bg-emerald-50'}`}
              >
                {firstShortfall
                  ? `First pre-tax spending shortfall at age ${firstShortfall.startAge}: ${money.format(displayAmount(firstShortfall.shortfall, firstShortfall.startAge - years[0].startAge))}.`
                  : 'Income and savings cover the spending targets before taxes.'}
              </p>
              {firstYearTax && (
                <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                  <h3 className="text-sm font-semibold">
                    {basis === 'todaysDollarBalance'
                      ? 'First-year after-tax spending power'
                      : 'First-year after-tax cash'}
                  </h3>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">
                    {money.format(displayAmount(firstYearTax.afterTaxCash))}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Estimated federal tax{' '}
                    {money.format(displayAmount(firstYearTax.totalTax))},
                    including{' '}
                    {money.format(displayAmount(firstYearTax.capitalGainsTax))}{' '}
                    on long-term gains.
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    Taxes reduce available cash. The forecast uses the same
                    planned withdrawals.
                  </p>
                </div>
              )}
              <dl className="mt-5 grid grid-cols-1 gap-3 rounded-lg bg-stone-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-600">
                    Social Security received · total
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {money.format(
                      years.reduce(
                        (sum, year, index) =>
                          sum + displayAmount(year.socialSecurityIncome, index),
                        0,
                      ),
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">
                    Portfolio withdrawals · total
                  </dt>
                  <dd className="mt-1 font-semibold tabular-nums">
                    {money.format(
                      years.reduce(
                        (sum, year, index) =>
                          sum + displayAmount(year.withdrawal, index),
                        0,
                      ),
                    )}
                  </dd>
                </div>
              </dl>
              {years.some((year) => year.excessIncome > 0) && (
                <p className="mt-3 text-xs leading-5 text-slate-600">
                  Income above the spending target is shown as excess income
                  below. It is not added to the portfolio.
                </p>
              )}
              <BalanceChart key={result.key} years={chartYears} basis={basis} />
              <details className="mt-6">
                <summary className="cursor-pointer font-semibold">
                  Year-by-year spending, income, and balances
                </summary>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[780px] text-left text-sm tabular-nums">
                    <caption className="sr-only">
                      Annual spending targets, Social Security income, portfolio
                      withdrawals, uninvested excess income, shortfalls, and
                      ending balances in {basisLabel}.
                    </caption>
                    <thead>
                      <tr>
                        {[
                          'Age at withdrawal',
                          'Spending target',
                          ...(result.includesSpouseBenefit
                            ? [
                                'Your Social Security',
                                'Spouse’s Social Security',
                                'Combined Social Security',
                              ]
                            : ['Social Security']),
                          'Portfolio draw',
                          'Excess income',
                          'Pre-tax shortfall',
                          ...(firstYearTax
                            ? ['Federal tax', 'After-tax cash']
                            : []),
                          'End balance',
                        ].map((label) => (
                          <th key={label} scope="col" className="p-2">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {years.map((year, index) => (
                        <tr
                          key={year.startAge}
                          className="border-t border-stone-200"
                        >
                          <th scope="row" className="p-2">
                            {year.startAge}
                          </th>
                          {[
                            year.spendingTarget,
                            ...(result.includesSpouseBenefit
                              ? [
                                  year.primarySocialSecurityIncome,
                                  year.spouseSocialSecurityIncome,
                                ]
                              : []),
                            year.socialSecurityIncome,
                            year.withdrawal,
                            year.excessIncome,
                            year.shortfall,
                            ...(year.federalTax
                              ? [
                                  year.federalTax.totalTax,
                                  year.federalTax.afterTaxCash,
                                ]
                              : []),
                          ].map((value, i) => (
                            <td key={i} className="p-2">
                              {money.format(displayAmount(value, index))}
                            </td>
                          ))}
                          <td className="p-2">
                            {money.format(
                              displayAmount(year.endingBalance, index + 1),
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-3 text-xs leading-5 text-slate-600">
                  Benefits are modeled for a full year from each person’s claim
                  age. Future COLAs are assumed to match forecast inflation,
                  with a floor of zero.
                  {basis === 'futureDollarBalance' &&
                    ' Annual cash flows use prices at the start of each year. Ending balances use prices at year-end.'}
                </p>
              </details>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
