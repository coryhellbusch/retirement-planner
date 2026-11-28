import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initialFederalTax, parseFederalTax } from '../src/federalTax.ts'

test('tax defaults to disabled and uses a 70 percent gain share when enabled', () => {
  assert.deepEqual(parseFederalTax(initialFederalTax, 'SINGLE', ''), {})
  const form = { ...initialFederalTax, enabled: true }
  const parsed = parseFederalTax(form, 'MARRIED_FILING_JOINTLY', '64')
  assert.equal(parsed.value?.brokerageGainShare, 0.7)
  assert.equal(parsed.value?.customDeduction, undefined)
  assert.equal(parsed.value?.spouseStartAge, 64)
})

test('a zero gain share or deduction is valid and invalid percentages are rejected', () => {
  const form = {
    ...initialFederalTax,
    enabled: true,
    brokerageGainPercent: '0',
    useCustomDeduction: true,
  }
  const parsed = parseFederalTax(form, 'SINGLE', '')
  assert.equal(parsed.value?.customDeduction, 0)
  assert.equal(parsed.value?.brokerageGainShare, 0)
  assert.ok(
    parseFederalTax({ ...form, brokerageGainPercent: '100.1' }, 'SINGLE', '')
      .error,
  )
})
