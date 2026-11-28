import { useState } from 'react'
import {
  accountLabels,
  retirementAccountTypes,
  money,
  summarize,
} from '../model'
import type { DollarBasis, Projection } from '../model'
import { BalanceChart } from './BalanceChart'

export function ProjectionResults({
  projection,
  stale,
}: {
  projection: Projection
  stale: boolean
}) {
  const [basis, setBasis] = useState<DollarBasis>('futureDollarBalance')
  const final = projection.years[projection.years.length - 1]
  const summary = summarize(projection)
  const hasSpouse = Boolean(final.spouseAccounts?.TRADITIONAL_401K)
  const accountRows = retirementAccountTypes.map<{
    id: string
    label: string
    balance: number
  }>((type) => ({
    id: type,
    label: hasSpouse ? `Your ${accountLabels[type]}` : accountLabels[type],
    balance: final.accounts[type][basis],
  }))
  for (const type of retirementAccountTypes) {
    const account = final.spouseAccounts?.[type]
    if (account)
      accountRows.push({
        id: `spouse-${type}`,
        label: `Spouse’s ${accountLabels[type]}`,
        balance: account[basis],
      })
  }
  accountRows.push({
    id: 'BROKERAGE',
    label: hasSpouse ? 'Shared brokerage' : accountLabels.BROKERAGE,
    balance: final.accounts.BROKERAGE[basis],
  })
  return (
    <section aria-labelledby="results-heading" className="min-w-0 space-y-6">
      {stale && (
        <p
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          Inputs changed. These results reflect your last calculation. Calculate
          again to update them.
        </p>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="results-heading"
          tabIndex={-1}
          className="scroll-mt-6 font-serif text-3xl tracking-tight"
        >
          Your outlook at {final.age}
        </h2>
        <span className="text-xs text-slate-500">
          {final.year}-year projection
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-emerald-950 p-6 text-white">
          <p className="text-sm text-emerald-100">Future dollars</p>
          <p className="mt-3 break-words text-3xl font-semibold tracking-tight tabular-nums">
            {money.format(final.total.futureDollarBalance)}
          </p>
          <p className="mt-2 text-xs leading-5 text-emerald-100">
            Projected savings at retirement
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-6">
          <p className="text-sm text-slate-600">Today's dollars</p>
          <p className="mt-3 break-words text-3xl font-semibold tracking-tight tabular-nums">
            {money.format(final.total.todaysDollarBalance)}
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            The same savings, adjusted for inflation
          </p>
        </div>
      </div>
      <div className="rounded-xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h3 className="font-semibold">Savings over time</h3>
          <div
            role="group"
            aria-label="Chart dollar basis"
            className="flex rounded-lg bg-stone-100 p-1"
          >
            {(['futureDollarBalance', 'todaysDollarBalance'] as const).map(
              (value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={basis === value}
                  onClick={() => setBasis(value)}
                  className={`min-h-10 rounded-md px-3 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-800 ${basis === value ? 'bg-white text-emerald-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {value === 'futureDollarBalance'
                    ? 'Future dollars'
                    : "Today's dollars"}
                </button>
              ),
            )}
          </div>
        </div>
        <BalanceChart years={projection.years} basis={basis} />
      </div>
      <div className="rounded-xl border border-stone-200 bg-white p-6">
        <h3 className="font-semibold">Where your savings come from</h3>
        <p className="mt-1 text-xs text-slate-500">
          Future dollars · totals through retirement
        </p>
        <dl className="mt-5 divide-y divide-stone-100 text-sm">
          {[
            ['Starting savings', projection.years[0].total.futureDollarBalance],
            ['Contributions added', summary.contributions],
            ['Investment growth / loss', summary.growth],
            ['Balance at retirement', final.total.futureDollarBalance],
          ].map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-4 py-3">
              <dt className="text-slate-600">{label}</dt>
              <dd
                className={`text-right font-semibold tabular-nums ${Number(amount) < 0 ? 'text-red-700' : 'text-slate-900'}`}
              >
                {money.format(Number(amount))}
              </dd>
            </div>
          ))}
        </dl>
        {summary.cappedYears > 0 && (
          <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            Contribution caps apply in {summary.cappedYears}{' '}
            {summary.cappedYears === 1 ? 'year' : 'years'}.{' '}
            {summary.redirected > 0 && (
              <>
                {money.format(summary.redirected)} of excess retirement
                contributions is added to brokerage, on top of planned brokerage
                deposits. This money is already included in the contribution
                total above.{' '}
              </>
            )}
            {summary.unfunded > 0 && (
              <>
                {money.format(summary.unfunded)} of requested contributions is
                not invested.{' '}
              </>
            )}
            Each person shares a cap across their traditional and Roth accounts
            within each account family. Brokerage is uncapped.
          </p>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <caption className="px-6 py-5 text-left font-semibold">
              Account balances at retirement ·{' '}
              {basis === 'futureDollarBalance'
                ? 'future dollars'
                : "today's dollars"}
            </caption>
            <thead className="bg-stone-100 text-slate-600">
              <tr>
                <th scope="col" className="px-6 py-3">
                  Account
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Balance
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {accountRows.map(({ id, label, balance }) => (
                <tr key={id}>
                  <th scope="row" className="px-6 py-4 font-medium">
                    {label}
                  </th>
                  <td className="px-6 py-4 text-right">
                    {money.format(balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <details className="rounded-xl border border-stone-200 bg-white">
        <summary className="cursor-pointer px-6 py-5 font-semibold focus-visible:outline-2 focus-visible:outline-emerald-800">
          Year-by-year details
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm tabular-nums">
            <caption className="sr-only">
              Annual balances in both dollar bases, with annual contributions
              and investment growth in future dollars.
            </caption>
            <thead className="bg-stone-100 text-xs text-slate-600">
              <tr>
                {[
                  'Age',
                  'Contributions¹',
                  'To brokerage²',
                  'Growth / loss¹',
                  'Future dollars',
                  "Today's dollars",
                ].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="px-4 py-4 text-right first:text-left"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {projection.years.map((year) => (
                <tr key={year.year}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {year.age}
                  </th>
                  {[
                    year.total.actualContribution,
                    year.total.redirectedInContribution,
                    year.total.investmentGrowth,
                    year.total.futureDollarBalance,
                    year.total.todaysDollarBalance,
                  ].map((amount, index) => (
                    <td key={index} className="px-4 py-3 text-right">
                      {money.format(amount)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-6 py-4 text-xs leading-5 text-slate-500">
          ¹ Contributions and growth are for that year, in future dollars. The
          first row is your starting balance, before any contributions or
          growth. ² Retirement-account excess redirected to brokerage, already
          included in contributions—not an additional deposit to add to the
          total.
        </p>
      </details>
      <details className="rounded-xl border border-stone-200 bg-white">
        <summary className="cursor-pointer px-6 py-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-emerald-800">
          Projection assumptions & contribution limits
        </summary>
        <div className="px-6 pb-6 text-sm leading-6 text-slate-600">
          <p className="mb-3">
            {projection.limits.year} base caps per person:{' '}
            {money.format(projection.limits.workplaceCap)} combined across
            traditional/Roth 401(k) employee contributions;{' '}
            {money.format(projection.limits.iraCap)} combined across
            traditional/Roth IRAs.
          </p>
          <ul className="list-disc space-y-2 pl-5">
            {projection.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </details>
      <p className="text-xs leading-5 text-slate-500">
        Displayed dollars are rounded independently. Projections are
        illustrations based on your assumptions; actual investment results will
        vary. Taxes and withdrawals are excluded.
      </p>
    </section>
  )
}
