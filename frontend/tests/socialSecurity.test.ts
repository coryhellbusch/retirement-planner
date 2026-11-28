import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  initialSocialSecurity,
  parseSocialSecurity,
  monthlyBenefitInput,
  socialSecurityAverages,
} from '../src/socialSecurity.ts'
import {
  isRetirementResult,
  retirementErrorMessage,
} from '../src/api/retirementForecast.ts'
import { accountTypes } from '../src/model.ts'

test('Social Security is opt-in and historical defaults cover all nine supported ages', () => {
  assert.deepEqual(parseSocialSecurity(initialSocialSecurity()), {
    value: null,
  })
  assert.deepEqual(
    socialSecurityAverages.map((row) => row.age),
    [62, 63, 64, 65, 66, 67, 68, 69, 70],
  )
  for (const row of socialSecurityAverages) {
    assert.deepEqual(
      parseSocialSecurity({
        ...initialSocialSecurity(),
        enabled: true,
        claimAge: row.age,
      }).value,
      { claimAge: row.age, monthlyBenefit: row.monthly },
    )
  }
  assert.match(socialSecurityAverages[8].note, /proxy/)
})
test('custom monthly estimate, including zero, survives claim-age changes', () => {
  const form = {
    ...initialSocialSecurity(),
    enabled: true,
    estimateMode: 'custom' as const,
    customMonthly: '1234.56',
  }
  assert.equal(monthlyBenefitInput({ ...form, claimAge: 70 }), '1234.56')
  assert.deepEqual(parseSocialSecurity({ ...form, customMonthly: '0' }).value, {
    claimAge: 67,
    monthlyBenefit: 0,
  })
  assert.equal(
    monthlyBenefitInput({ ...form, claimAge: 70, estimateMode: 'average' }),
    '3495.89',
  )
})
test('reject malformed monthly benefits and invalid claim ages before submission', () => {
  for (const raw of ['', '-1', 'NaN', '1.234', '1e3', '1000000000000000']) {
    assert.ok(
      parseSocialSecurity({
        ...initialSocialSecurity(),
        enabled: true,
        estimateMode: 'custom',
        customMonthly: raw,
      }).error,
    )
  }
  for (const claimAge of [61, 71, 67.5])
    assert.ok(
      parseSocialSecurity({
        ...initialSocialSecurity(),
        enabled: true,
        claimAge,
      }).error,
    )
})
function fixture() {
  return {
    startingBalance: 1000,
    years: [
      {
        startAge: 65,
        openingBalance: 1000,
        spendingTarget: 100,
        primarySocialSecurityIncome: 60,
        spouseSocialSecurityIncome: 0,
        socialSecurityIncome: 60,
        incomeAppliedToSpending: 60,
        excessIncome: 0,
        requestedWithdrawal: 40,
        withdrawal: 40,
        shortfall: 0,
        endingBalance: 960,
        accounts: Object.fromEntries(
          accountTypes.map((type) => [
            type,
            { withdrawal: 0, endingBalance: 0 },
          ]),
        ),
      },
    ],
  }
}
test('validate runtime retirement response, income fields, chronology and account ledger', () => {
  assert.equal(isRetirementResult(fixture(), 65, 66), true)
  const bad: unknown[] = [
    null,
    {},
    { ...fixture(), years: [] },
    { ...fixture(), startingBalance: NaN },
  ]
  for (const field of [
    'socialSecurityIncome',
    'excessIncome',
    'spendingTarget',
  ]) {
    const value = fixture()
    Reflect.deleteProperty(value.years[0], field)
    bad.push(value)
  }
  const wrongAge = fixture()
  wrongAge.years[0].startAge = 66
  bad.push(wrongAge)
  const missingAccount = fixture()
  Reflect.deleteProperty(missingAccount.years[0].accounts, 'BROKERAGE')
  bad.push(missingAccount)
  for (const value of bad)
    assert.equal(isRetirementResult(value, 65, 66), false)
})
test('read nested validation errors safely', () => {
  assert.match(
    retirementErrorMessage({
      errors: [
        null,
        { field: 'socialSecurity.monthlyBenefit', message: 'must be positive' },
      ],
    }),
    /socialSecurity.monthlyBenefit/,
  )
  assert.equal(
    retirementErrorMessage({ detail: 'Invalid horizon' }),
    'Invalid horizon',
  )
  assert.match(retirementErrorMessage(null), /unavailable/)
})
