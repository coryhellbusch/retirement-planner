# Projection API

## Run locally

From the nested `retirement-planner/` backend directory, with Java 25 available:

```sh
./mvnw spring-boot:run
```

The default server port is 8080. `POST /api/projections` accepts `application/json` and returns a computed projection as `application/json` with HTTP 200. It does not save a plan or create a database record, so it does not return 201. No login or database is required.

## Example request

```sh
curl -i http://localhost:8080/api/projections \
  -H 'Content-Type: application/json' \
  --data '{
    "currentAge": 25,
    "retirementAge": 26,
    "annualGrowthRate": 0.12,
    "annualInflationRate": 0.02,
    "contributionLimitYear": 2026,
    "redirectExcessToBrokerage": true,
    "accounts": {
      "TRADITIONAL_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
      "ROTH_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
      "TRADITIONAL_IRA": {"startingBalance": 0, "initialAnnualContribution": 0},
      "ROTH_IRA": {
        "startingBalance": 1000,
        "initialAnnualContribution": 1200,
        "annualContributionIncreaseRate": 0
      },
      "BROKERAGE": {"startingBalance": 0, "initialAnnualContribution": 0}
    }
  }'
```

Rates are decimal fractions: 0.12 means 12%. Contributions are annual dollar amounts, deposited in twelve equal payments at the beginning of each month. Omitted or null `annualContributionIncreaseRate` defaults to zero. `redirectExcessToBrokerage` is optional and defaults to true when omitted or null. All other inputs shown are required, including the five accounts; unused accounts must have zero balances and contributions.

The example ends at approximately 2,396.649790835318 future dollars and 2,349.656657681684 today's dollars. The annual contribution is 1,200, not 1,200 per month.

## Joint savings forecasts

Provide the optional `spouse` object to model the spouse’s retirement accounts. The primary `accounts` map still includes the sole brokerage account.

```json
{
  "spouse": {
    "contributionYears": 12,
    "accounts": {
      "TRADITIONAL_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
      "ROTH_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
      "TRADITIONAL_IRA": {"startingBalance": 0, "initialAnnualContribution": 0},
      "ROTH_IRA": {"startingBalance": 500, "initialAnnualContribution": 4000}
    }
  }
}
```

Add this object’s `spouse` property to the example request above. The four retirement accounts are required when `spouse` is present. Omitted or null `spouse` uses the single-person forecast. Omitted or null `spouse.contributionYears` uses the full savings horizon. An explicit value must be a whole number from 0 through 120, with 0 stopping deposits immediately. Spouse balances continue growing or declining with the modeled return through the primary retirement age. Each person uses separate 401(k) and IRA caps. Excess from either can go to `accounts.BROKERAGE`.

## Response

The top-level JSON object contains:

- `limits`: selected year, per-person 401(k) employee cap (`workplaceCap`), per-person IRA cap (`iraCap`), and IRS source.
- `assumptions`: explanations to surface alongside the forecast, including frozen base caps, omitted catch-ups, and eligibility limitations.
- `years`: initial state at index 0, followed by one result per full forecast year through retirement. The last element is the retirement result.

Each year has `year`, `age`, the five entries in `accounts`, and `spouseAccounts` containing the spouse’s four retirement account results or an empty object for single-person forecasts. The `total`, `traditional`, and `roth` summaries include both people when modeled. The `brokerage` summary reflects the single shared account. Account and summary objects contain `openingBalance`, `requestedContribution`, `actualContribution`, `unfundedContribution`, `redirectedInContribution`, `redirectedOutContribution`, `investmentGrowth`, `futureDollarBalance`, and `todaysDollarBalance`. Contributions and growth are for that year, not cumulative. No taxes or withdrawals are returned.

Monetary values are JSON numbers without presentation rounding. Insignificant trailing zeros are removed, but values are not rounded to cents. Scientific notation is valid JSON and may appear. Format dollar values in the frontend; do not expect two-decimal strings.

## Validation and errors

Invalid field values produce HTTP 400 with `Content-Type: application/problem+json`:

```json
{
  "type": "about:blank",
  "title": "Invalid projection request",
  "status": 400,
  "detail": "One or more request fields are invalid.",
  "instance": "/api/projections",
  "errors": [
    {"field": "annualGrowthRate", "message": "must be greater than -1"}
  ]
}
```

The `errors` array contains field validation failures, including paths into nested accounts. Cross-field/domain failures such as an unsupported limit year or retirement preceding current age use a descriptive `detail` without a field-error array. Malformed JSON, missing bodies, and unknown account names return a generic malformed-request problem without echoing financial values or parser internals.

- Ages are required nonnegative whole numbers in the Java integer range. The horizon must be between 0 and 120 years inclusive; fractional ages are rejected.
- Growth and inflation must be greater than -1 and no greater than 1,000, with at most 12 decimal places. This generous upper bound is an API computation guard, not a suggested assumption.
- Balances and annual contributions must be nonnegative, with at most 15 integer digits and 12 fractional digits.
- Annual contribution increases must be between zero and 1,000, with at most 12 decimal places.
- The limit year must be a whole number between 2000 and 9999 and present in the engine's versioned table. Currently only 2026 is supported.
- An invalid JSON structure/type returns 400. An unsupported content type returns 415; an unsupported HTTP method returns 405; incompatible response media types return 406. Framework errors use problem responses as well.

## Architecture and checks

`ProjectionController` validates the HTTP request and calls the calculator. `ProjectionApiRequest` maps validated data into the domain request. `ProjectionConfiguration` registers the plain Java engine as a Spring bean. `ProjectionApiResponse` removes trailing decimal zeros at the transport boundary. `ApiExceptionHandler` provides consistent error responses. The calculation engine remains independent of Spring and HTTP.

No dependencies were added. `ProjectionApiTests` uses the complete Spring application with MockMvc and the real calculation engine, checking serialization, nested validation, missing inputs, contribution defaults/increases and caps, age/rate boundaries, malformed bodies, and HTTP error behavior. Run `./mvnw verify` to execute these alongside the engine and startup tests and package the app.

When adding React, configure a development proxy for `/api` or a specific allowed frontend origin if serving it separately. No broad CORS policy has been enabled by this change.


## Brokerage and excess contributions

`BROKERAGE` is required alongside the four retirement accounts, even when its inputs are all zero. It has the same starting balance, planned annual contribution, and annual contribution-increase inputs. Brokerage has no contribution cap and shares the investment growth and monthly deposit timing of the other accounts. Taxes remain excluded.

`redirectExcessToBrokerage: true` adds any excess above retirement-family caps to the brokerage plan. False leaves that excess uninvested. The default is true. Brokerage's own annual increase applies only to its planned contributions, not to previously redirected excess.

`actualContribution` includes all deposits to an account, including incoming overflow. `requestedContribution` for brokerage is only its planned contribution. Retirement accounts record the excess in `redirectedOutContribution`; brokerage records the corresponding `redirectedInContribution`. Thus requested + redirectedIn = actual + unfunded + redirectedOut per account, and total requested = total actual + total unfunded. Do not add redirectedIn to total actual contributions a second time. The separate brokerage summary keeps brokerage out of traditional and Roth subtotals.

This extends the earlier four-account contract: callers must now include a brokerage entry, and the response includes the brokerage summary and redirection ledger fields. Source and tests were updated together.

## Retirement forecast and Social Security

`POST /api/retirement-forecasts` accepts whole `startAge`/`endAge`, five-account `balances`, decimal-fraction `annualGrowthRate`/`inflationRate`, `mode` (`INITIAL_PERCENT`, `ANNUAL_PERCENT`, `DOLLARS`), `spending` (rate fraction or annual dollars), and `adjustForInflation`. Add optional `socialSecurity: {"claimAge": 67, "monthlyBenefit": 2608.30}`. Omitted/null means disabled, preserving prior behavior. Claim age must be an integer 62–70; monthly benefit is nonnegative with up to 15 integer and 2 fractional digits. Invalid nested fields return HTTP 400 problem responses.

When carrying a joint savings result into retirement, the frontend combines both people’s final today’s-dollar balances by matching account type and copies the shared brokerage balance once. All retirement amounts are in today’s dollars. The response contains `startingBalance` and one `years` entry per year from startAge through endAge minus one. Each year includes `startAge`, `openingBalance`, `spendingTarget` (gross spending), `socialSecurityIncome`, `incomeAppliedToSpending`, `excessIncome` (not reinvested), `requestedWithdrawal` (net portfolio request), `withdrawal` (actual portfolio draw), `shortfall`, `endingBalance`, and `accounts` with each account's withdrawal and ending balance. Consumers should use `spendingTarget` for gross spending; `requestedWithdrawal` now represents the portion needed from savings after income.

Provide an optional spouseSocialSecurity object with startAge (the spouse’s integer age, 0–250, at the start of the primary retirement forecast) and benefit (the same claimAge and monthlyBenefit fields as socialSecurity). The two benefit inputs are independent. Yearly primarySocialSecurityIncome and spouseSocialSecurityIncome sum to socialSecurityIncome. If the federal tax estimate includes a spouse benefit, use MARRIED_FILING_JOINTLY. The spouse benefit’s start age also determines the spouse’s age for the joint deduction.

The API returns real-dollar amounts. The future-dollar UI view applies accumulated savings and retirement inflation to those results.

Benefits offset spending before proportional account withdrawals. Future COLAs match forecast inflation with a zero floor, independently of spending indexing. No benefits before claim age, no back payments, and no partial-year proration. See calculation-rules.md section 12 for the real-dollar convention, reference data provenance, limitations, and reconciliation equations.

## Optional federal retirement tax estimate

Add a federalTax object to the retirement request. Its filingStatus accepts SINGLE or MARRIED_FILING_JOINTLY. The spouseStartAge is an optional integer from 0 through 250 and affects the age-based deduction for joint filers. An optional customDeduction is a nonnegative real-dollar amount with up to two decimal places. If omitted or null, use the 2026 standard deduction including applicable age-based additions. The brokerageGainShare is a decimal fraction from 0 to 1 with up to six decimal places. It defaults to 0.70 when omitted or null.

Each year returns a nullable federalTax object. When requested, it contains deduction, taxableSocialSecurity, brokerageGains, ordinaryIncomeTax, capitalGainsTax, totalTax, and afterTaxCash, all in today's dollars. Omit the request object or set it to null to skip the estimate. Existing spending and balance fields use the same pre-tax calculations in either mode. See calculation-rules.md section 13 for the model.
