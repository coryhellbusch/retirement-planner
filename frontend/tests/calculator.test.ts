import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  accountTypes,
  buildRequest,
  exampleForm,
  retirementAccountTypes,
  summarize,
} from '../src/model.ts'
import type { Amounts, Projection, ProjectionRequest } from '../src/model.ts'
import {
  calculateProjection,
  isProjection,
  ProjectionError,
} from '../src/api/projections.ts'

function request(): ProjectionRequest {
  const value = buildRequest(exampleForm()).request
  assert.ok(value)
  return value
}
function amounts(): Amounts {
  return {
    openingBalance: 0,
    requestedContribution: 0,
    actualContribution: 0,
    unfundedContribution: 0,
    redirectedInContribution: 0,
    redirectedOutContribution: 0,
    investmentGrowth: 0,
    futureDollarBalance: 0,
    todaysDollarBalance: 0,
  }
}
function fixture(input = request()): Projection {
  return {
    limits: {
      year: 2026,
      workplaceCap: 24500,
      iraCap: 7500,
      source: 'https://www.irs.gov/',
    },
    assumptions: ['Synthetic test response'],
    years: Array.from(
      { length: input.retirementAge - input.currentAge + 1 },
      (_, index) => ({
        year: index,
        age: input.currentAge + index,
        accounts: {
          TRADITIONAL_401K: amounts(),
          ROTH_401K: amounts(),
          TRADITIONAL_IRA: amounts(),
          ROTH_IRA: amounts(),
          BROKERAGE: amounts(),
        },
        total: amounts(),
        traditional: amounts(),
        roth: amounts(),
        brokerage: amounts(),
      }),
    ),
  }
}

test('percent fields become decimal rates, and money stays annual dollars', () => {
  const result = request()
  assert.equal(result.annualGrowthRate, 0.08)
  assert.equal(result.annualInflationRate, 0.02)
  assert.equal(
    result.accounts.TRADITIONAL_401K.annualContributionIncreaseRate,
    0.02,
  )
  assert.equal(result.accounts.TRADITIONAL_401K.initialAnnualContribution, 6000)
})

test('percentage conversion avoids extra floating-point decimal places in JSON', () => {
  const form = exampleForm()
  form.annualGrowthRate = '33.333333'
  assert.equal(buildRequest(form).request?.annualGrowthRate, 0.33333333)
})

test('blank fields are not treated as zero', () => {
  const form = exampleForm()
  form.accounts.ROTH_IRA.startingBalance = ''
  const result = buildRequest(form)
  assert.equal(result.request, undefined)
  assert.ok(result.errors['accounts.ROTH_IRA.startingBalance'])
})

test('unused accounts allow explicit zeros and the example is independently mutable', () => {
  const form = exampleForm()
  for (const type of accountTypes)
    form.accounts[type] = {
      startingBalance: '0',
      initialAnnualContribution: '0',
      annualContributionIncreaseRate: '0',
    }
  assert.ok(buildRequest(form).request)
  assert.equal(exampleForm().accounts.TRADITIONAL_401K.startingBalance, '10000')
})

test('ages reject fractional values, reversed ranges, and horizons over 120', () => {
  for (const [current, retirement] of [
    ['25.5', '65'],
    ['25', '24'],
    ['25', '146'],
    ['-1', '65'],
  ]) {
    const form = exampleForm()
    form.currentAge = current
    form.retirementAge = retirement
    assert.equal(buildRequest(form).request, undefined)
  }
  const form = exampleForm()
  form.retirementAge = '25'
  assert.ok(buildRequest(form).request)
  form.retirementAge = '145'
  assert.ok(buildRequest(form).request)
})

test('negative growth and zero inflation work, but rates of minus 100 percent do not', () => {
  const form = exampleForm()
  form.annualGrowthRate = '-10'
  form.annualInflationRate = '0'
  assert.equal(buildRequest(form).request?.annualGrowthRate, -0.1)
  form.annualGrowthRate = '-100'
  assert.ok(buildRequest(form).errors.annualGrowthRate)
  form.annualGrowthRate = '8'
  form.annualInflationRate = '-100'
  assert.ok(buildRequest(form).errors.annualInflationRate)
})

test('invalid precision, nonfinite numbers, and negative contributions are rejected', () => {
  for (const value of [
    'Infinity',
    'NaN',
    '1e300',
    'abc',
    '-1',
    '1000000000000000',
    '1.001',
  ]) {
    const form = exampleForm()
    form.accounts.ROTH_IRA.initialAnnualContribution = value
    assert.ok(
      buildRequest(form).errors['accounts.ROTH_IRA.initialAnnualContribution'],
    )
  }
  const form = exampleForm()
  form.annualGrowthRate = '0.12345678901'
  assert.ok(buildRequest(form).errors.annualGrowthRate)
})

test('response validation uses the requested horizon, including zero years', () => {
  for (const horizon of [0, 1, 40, 120]) {
    const input = { ...request(), retirementAge: 25 + horizon }
    assert.ok(isProjection(fixture(input), input))
    const broken = fixture(input)
    broken.years.pop()
    assert.equal(isProjection(broken, input), false)
  }
})

test('responses with missing accounts, wrong ages, bad totals, or missing assumptions are rejected', () => {
  const input = request()
  const missingAccount = JSON.parse(JSON.stringify(fixture()))
  delete missingAccount.years[0].accounts.ROTH_IRA
  assert.equal(isProjection(missingAccount, input), false)
  const wrongAge = fixture()
  wrongAge.years[1].age = 99
  assert.equal(isProjection(wrongAge, input), false)
  const invalid = fixture()
  invalid.years[1].total.actualContribution = Number.POSITIVE_INFINITY
  assert.equal(isProjection(invalid, input), false)
  const wrongLimits = fixture()
  wrongLimits.limits.year = 2099
  assert.equal(isProjection(wrongLimits, input), false)
  assert.equal(isProjection({ years: fixture().years }, input), false)
})

test('summary totals annual movements, not repeated opening balances', () => {
  const input = { ...request(), retirementAge: 27 }
  const result = fixture(input)
  result.years[0].total.actualContribution = 999 // Initial state must not be counted as a flow.
  result.years[1].total.actualContribution = 1200
  result.years[1].total.investmentGrowth = -100
  result.years[2].total.actualContribution = 1320
  result.years[2].total.investmentGrowth = 200
  result.years[2].total.unfundedContribution = 80
  assert.deepEqual(summarize(result), {
    contributions: 2520,
    growth: 100,
    unfunded: 80,
    redirected: 0,
    cappedYears: 1,
  })
})

test('API sends the edited scenario, not the fixed example', async (context) => {
  const input = { ...request(), retirementAge: 26, annualGrowthRate: 0 }
  let submitted = ''
  context.mock.method(
    globalThis,
    'fetch',
    async (_url: unknown, init: RequestInit) => {
      submitted = String(init.body)
      return new Response(JSON.stringify(fixture(input)), {
        headers: { 'Content-Type': 'application/json' },
      })
    },
  )
  const result = await calculateProjection(input)
  assert.deepEqual(JSON.parse(submitted), input)
  assert.equal(result.years.length, 2)
})

test('nested server errors map back to the matching account field', async (context) => {
  context.mock.method(
    globalThis,
    'fetch',
    async () =>
      new Response(
        JSON.stringify({
          detail: 'Invalid fields.',
          errors: [
            {
              field: 'accounts[ROTH_IRA].startingBalance',
              message: 'must be nonnegative',
            },
          ],
        }),
        { status: 400 },
      ),
  )
  await assert.rejects(
    calculateProjection(request()),
    (error) =>
      error instanceof ProjectionError &&
      error.fields['accounts.ROTH_IRA.startingBalance'] ===
        'must be nonnegative',
  )
})

test('network failure, non-JSON error, and incomplete success have actionable errors', async (context) => {
  const mock = context.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('offline')
  })
  await assert.rejects(calculateProjection(request()), /unavailable/)
  mock.mock.mockImplementation(
    async () => new Response('upstream unavailable', { status: 502 }),
  )
  await assert.rejects(calculateProjection(request()), /could not calculate/)
  mock.mock.mockImplementation(async () => new Response('{}'))
  await assert.rejects(calculateProjection(request()), /incomplete/)
})

test('brokerage is an editable fifth account and overflow routing defaults on', () => {
  const form = exampleForm()
  assert.equal(form.redirectExcessToBrokerage, true)
  form.accounts.BROKERAGE = {
    startingBalance: '500',
    initialAnnualContribution: '1200',
    annualContributionIncreaseRate: '10',
  }
  const parsed = buildRequest(form)
  assert.ok(parsed.request)
  assert.equal(parsed.request.redirectExcessToBrokerage, true)
  assert.deepEqual(parsed.request.accounts.BROKERAGE, {
    startingBalance: 500,
    initialAnnualContribution: 1200,
    annualContributionIncreaseRate: 0.1,
  })
  form.redirectExcessToBrokerage = false
  assert.equal(buildRequest(form).request?.redirectExcessToBrokerage, false)
})

test('brokerage contributions are not capped in frontend input validation', () => {
  const form = exampleForm()
  form.accounts.BROKERAGE.initialAnnualContribution = '50000'
  assert.equal(
    buildRequest(form).request?.accounts.BROKERAGE.initialAnnualContribution,
    50000,
  )
})

test('redirected money is counted once and still triggers the cap notice', () => {
  const result = fixture({ ...request(), retirementAge: 26 })
  result.years[1].total.actualContribution = 11200
  result.years[1].total.redirectedInContribution = 2500
  result.years[1].total.redirectedOutContribution = 2500
  assert.deepEqual(summarize(result), {
    contributions: 11200,
    growth: 0,
    unfunded: 0,
    redirected: 2500,
    cappedYears: 1,
  })
})

test('response validation requires brokerage and the redirection ledger', () => {
  const input = request()
  const missingBrokerage = JSON.parse(JSON.stringify(fixture()))
  delete missingBrokerage.years[0].accounts.BROKERAGE
  assert.equal(isProjection(missingBrokerage, input), false)
  const oldLedger = JSON.parse(JSON.stringify(fixture()))
  delete oldLedger.years[0].total.redirectedInContribution
  assert.equal(isProjection(oldLedger, input), false)
})

test('joint filing sends four spouse accounts and defaults to the same timeline', () => {
  const form = exampleForm()
  form.spouseAccounts.ROTH_IRA.initialAnnualContribution = '8500'
  form.spouseContributionYears = 'invalid'
  assert.equal(buildRequest(form).request?.spouse, undefined)

  form.marriedFilingJointly = true
  const parsed = buildRequest(form)
  assert.deepEqual(
    Object.keys(parsed.request?.spouse?.accounts ?? {}),
    retirementAccountTypes,
  )
  assert.equal(
    parsed.request?.spouse?.accounts.ROTH_IRA.initialAnnualContribution,
    8500,
  )
  assert.equal(parsed.request?.spouse?.contributionYears, undefined)
  assert.equal(Object.keys(parsed.request?.accounts ?? {}).length, 5)
})

test('a separate spouse timeline requires full years and accepts an immediate stop', () => {
  const form = exampleForm()
  form.marriedFilingJointly = true
  form.spouseUsesSameTimeline = false
  for (const value of ['', '-1', '1.5', '121']) {
    form.spouseContributionYears = value
    assert.ok(buildRequest(form).errors['spouse.contributionYears'])
  }
  form.spouseContributionYears = '0'
  assert.equal(buildRequest(form).request?.spouse?.contributionYears, 0)
  form.spouseAccounts.ROTH_IRA.startingBalance = '-1'
  assert.ok(
    buildRequest(form).errors['spouse.accounts.ROTH_IRA.startingBalance'],
  )
})

test('joint projection responses require all four separate spouse ledgers', () => {
  const form = exampleForm()
  form.marriedFilingJointly = true
  const input = buildRequest(form).request
  assert.ok(input)
  const result = fixture(input)
  assert.equal(isProjection(result, input), false)
  for (const year of result.years) {
    year.spouseAccounts = {
      TRADITIONAL_401K: amounts(),
      ROTH_401K: amounts(),
      TRADITIONAL_IRA: amounts(),
      ROTH_IRA: amounts(),
    }
  }
  assert.ok(isProjection(result, input))
  delete result.years[0].spouseAccounts?.ROTH_IRA
  assert.equal(isProjection(result, input), false)
})

test('spouse age carries forward by the savings horizon only for a joint forecast', () => {
  const form = exampleForm()
  form.spouseCurrentAge = '23'
  assert.equal(buildRequest(form).spouseAgeAtRetirement, undefined)
  form.marriedFilingJointly = true
  assert.equal(buildRequest(form).spouseAgeAtRetirement, 63)
  form.spouseCurrentAge = '65.5'
  assert.ok(buildRequest(form).errors.spouseCurrentAge)
})
