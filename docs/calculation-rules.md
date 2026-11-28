# Retirement calculation rules

Updated November 17, 2026. These rules define the first-iteration app. The plain Java computation engine is implemented; see `computation-engine.md` for usage and verification. User-confirmed decisions and remaining choices are distinguished below. The workbook is a reference, not the implementation specification when these rules intentionally differ.

## 1. Confirmed scope

- Each person can enter a traditional 401(k), Roth 401(k), traditional IRA, and Roth IRA. Married filing jointly adds the spouse’s four retirement accounts and uses one shared, uncapped brokerage account.
- Accumulation until retirement, with a constant investment growth assumption shared by accounts.
- Equal contributions at the **beginning of each month**, including brokerage direct deposits and redirected excess. Brokerage shares the same investment growth assumption; taxes remain excluded.
- `redirectExcessToBrokerage` defaults to true. When enabled, retirement contributions above the shared caps are added to planned brokerage contributions. When disabled, that excess is left uninvested.
- Each account has an initial annual contribution amount and an optional annual percentage increase, defaulting to zero. Generate the contribution schedule automatically, subject to shared account-family contribution caps.
- Report final balances at retirement, not maximum balances. The workbook used MAX as a shortcut for finding the last calculated row under increasing balances; select the final period directly in the app.
- Display balances in **future dollars** and **today's dollars** separately.
- Ignore taxes in this release. Do not calculate tax liability, after-tax income, or label traditional versus Roth amounts as actual taxable/tax-free distributions.
- The savings forecast stops at retirement. A separate retirement forecast continues from the ending balances; see the drawdown rules below.

## 2. Inputs and units

| Input | Units / meaning |
| --- | --- |
| currentAge, retirementAge | Whole years; horizon H = retirementAge - currentAge |
| spouse.contributionYears | Optional full years of spouse contributions from the start of the forecast. Omitted or null uses H. |
| annualGrowthRate | Decimal fraction: 0.08 means 8%; effective annual growth, converted to a monthly rate as specified in section 3 |
| startingBalance per account | Dollars |
| initialAnnualContribution per account | Dollars per year, divided into twelve equal beginning-of-month deposits |
| annualContributionIncreaseRate per account | Decimal fraction; zero means constant dollar contributions |
| annualInflationRate | Decimal fraction; proposed editable default 0.02, inherited from the workbook's 2% assumption |
| redirectExcessToBrokerage | Boolean, default true; route capped retirement-account excess into brokerage |
| contributionLimitYear | Versioned limit-data year; initially 2026 |

Use annual amounts as canonical contribution inputs. A UI may accept monthly amounts and convert them once. Investment growth, contribution increases, and inflation are separate assumptions and must have different labels.

## 3. Investment growth and deposit timing

Contributions add principal and subsequently earn investment growth. They increase the ending balance but do not increase the investment growth rate itself. Do not compute or label `(endingBalance - startingBalance) / startingBalance` as an investment return when deposits occurred.

**Confirmed: use effective annual growth.** The user selected this convention: `m = (1 + g)^(1/12) - 1`. With no contributions, an 8% annual growth input grows 1,000 into 1,080 in one year. The workbook convention below is retained only to explain the intentional difference.

| Convention | Monthly rate m | Balance after one year with 1,000 initially and no deposits, at 8% |
| --- | --- | --- |
| Effective annual growth (recommended) | `(1 + g)^(1/12) - 1` | 1,080 |
| Workbook's nominal annual rate compounded monthly | `g / 12` | Approximately 1,083 |

Using the effective-annual monthly rate m, each month follows:

```text
balanceBeforeGrowth = previousMonthEndingBalance + monthlyContribution
monthlyInvestmentGrowth = balanceBeforeGrowth * m
monthEndingBalance = balanceBeforeGrowth + monthlyInvestmentGrowth
```

Every deposit, including the twelfth, receives that month's growth. An equivalent annual formula for nonzero m, with P the beginning-of-year balance and d the equal monthly contribution, is:

```text
q = (1 + m)^12
yearEndingBalance = P*q + d*((q - 1)/m)*(1 + m)
```

At m = 0: `yearEndingBalance = P + 12*d`. Monthly iteration handles zero naturally. Keep starting balance, deposits, investment growth, and ending balance separately in results so they reconcile.

## 4. Automatically increasing contributions

For forecast year y starting at 1, account a, initial annual amount C[a], and annual increase s[a]:

```text
requestedAnnualContribution[a,y] = C[a] * (1 + s[a])^(y - 1)
```

The first year uses the initial amount unchanged. Increases apply once at the start of each later forecast year, not monthly. Derive each requested amount from the original input rather than the previous capped amount. A zero initial amount remains zero under percentage increases.

For a joint forecast, spouse contributions use the primary savings timeline by default. A separate contribution stop is expressed as the number of full forecast years, from 0 through 120. Contributions are requested through that year inclusive and are zero in all later years, so no new spouse excess is generated after the stop. Zero applies the stop immediately. A stop after H allows spouse deposits for the full savings forecast. Existing spouse balances continue to earn the same modeled investment return through the primary retirement age. A zero-year savings horizon records only starting balances.

Determine permitted annual contributions before dividing by twelve. Contributions do not automatically rise with inflation unless the user enters a matching increase rate.

### Shared contribution caps

For each person, traditional and Roth 401(k) employee deferrals share a cap, and traditional and Roth IRA contributions share another. In a joint forecast, each person’s caps apply independently. Unused cap room belongs to that person. When both are eligible and contributing, the combined modeled base maximum is $49,000 for 401(k)s and $15,000 for IRAs in 2026.

2026 base annual limits per person:

| Family | Base cap |
| --- | ---: |
| Combined traditional + Roth 401(k) employee deferrals | 24,500 |
| Combined traditional + Roth IRA contributions | 7,500 |

Sources: [IRS 2026 limits announcement](https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500), [IRS employee deferral limits](https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-401k-and-profit-sharing-plan-contribution-limits), and [IRS Publication 590-A](https://www.irs.gov/publications/p590a).

The following are explicit first-release design defaults, not a claim to implement every legal contribution rule:

- Use **base limits only** initially. Age-based catch-up contributions require a separately enabled policy before they are modeled. The IRS provides additional age-dependent allowances; the base caps are not the maximum available to every user.
- Freeze the selected limit year's dollar caps for the entire forecast. Display “2026 base contribution limits held constant; catch-up contributions excluded.” The forecast uses the selected limit year’s nominal cap throughout.
- Store caps in a versioned configuration/table with their source and year, not scattered calculation constants. Saved plans retain their limit-year setting rather than changing silently when defaults are updated.
- Model only personal contributions/employee deferrals, with no employer match, employer contributions, or special after-tax 401(k) contributions.
- This is a contribution-cap projection, not an eligibility determination. Compensation limits, Roth IRA income eligibility, plan-specific restrictions, and contributions outside the modeled accounts are not evaluated. State that assumption near the contribution inputs. Ignoring tax calculations does not eliminate these eligibility considerations.

**Proposed allocation default:** when requested contributions exceed a shared family cap, scale both accounts proportionally to preserve the requested traditional/Roth split:

```text
requestedFamilyTotal = sum(requestedAnnualContribution for one person and family)
scale = 1 if requestedFamilyTotal == 0
        else min(1, familyCap / requestedFamilyTotal)
actualAnnualContribution[a,y] = requestedAnnualContribution[a,y] * scale
monthlyContribution[a,y] = actualAnnualContribution[a,y] / 12
```

Show requested, actual, redirected-in, redirected-out, and unfunded contribution amounts and explain when the cap binds. After proportionally capping the retirement accounts, apply the redirection option:

```text
retirementExcess[a,y] = requestedAnnualContribution[a,y] - cappedAnnualContribution[a,y]
redirectedOut[a,y] = retirementExcess[a,y] if redirectExcessToBrokerage else 0
brokerageRedirectedIn[y] = sum(redirectedOut across all modeled retirement accounts)
brokerageActualContribution[y] = brokerageRequestedContribution[y] + brokerageRedirectedIn[y]
```

Brokerage's requested contribution is its own initial annual amount increased by its own annual increase rate. Never apply that increase to last year's redirected deposits. Brokerage is not subject to either retirement cap. Divide the resulting actual annual deposits by twelve and invest them at each month's beginning. Redirection is fresh excess contribution money, not a withdrawal or transfer of an existing retirement balance.

For each account: `requested + redirectedIn = actual + unfunded + redirectedOut`. For all accounts combined: redirected-in equals redirected-out, and `totalRequested = totalActual + totalUnfunded`. Investment growth remains `ending - opening - actual` so redirected deposits are not mislabeled as growth. Never report brokerage's incoming excess as negative unfunded contributions. When routing is off, excess stays unfunded; it is not carried forward. If the user wants account priority instead of proportional allocation, specify that explicitly before changing this default.

## 5. Timeline, summaries, and inflation

Return the initial state at year 0 and H full years of results. A forecast year contains twelve full modeled months; no partial calendar years, birthdays, or year-to-date contributions are inferred. Contributions increase at each forecast-year boundary. H = 0 returns only the initial state and no deposits.

At each year-end, sum both people’s modeled retirement balances and the single brokerage balance for total future-dollar balance. Traditional, Roth, and brokerage subtotals use balances from the same year. Brokerage belongs to neither traditional nor Roth; all three category subtotals reconcile to the total. At retirement use the final year directly, even if it is less than an earlier balance.

```text
todaysDollarBalance[a,y] = futureDollarBalance[a,y] / (1 + inflationRate)^y
```

Apply the same deflator to account subtotals and the total. At year 0 both dollar bases agree. With zero inflation both agree at every year. Preserve future-dollar amounts as the authoritative nominal cash-flow model; today's dollars are a separate presentation of each period's purchasing power, not additional assets or balances to sum with future dollars.

The savings endpoint returns accumulation balances through retirement only. The retirement endpoint projects withdrawals separately.

## 6. Validation and precision

- Require nonnegative whole-number ages with retirementAge >= currentAge. The supported horizon is 0 through 120 years inclusive; this is an explicit implementation bound rather than the sheet's 74-row limit.
- Require all numeric values to be finite. Balances, contribution inputs, and contribution increase rates are nonnegative. Missing required fields are errors; explicit zero is valid.
- Require inflationRate > -1. Require annualGrowthRate > -1 so the effective-annual monthly conversion is defined with a positive growth factor. Practical UI bounds may be narrower, but must not accidentally prohibit all negative-growth scenarios.
- Validate the limit year against available versioned data; do not silently fall back from an unsupported year.
- Maintain sufficient precision through deposits, growth, and cap allocation. Do not round balances monthly merely because the UI displays cents. Round displayed monetary amounts to cents using an explicit rounding mode.
- If a later transaction/export feature rounds individual allocations to cents, allocate residual cents deterministically so family caps are never exceeded.

## 7. Synthetic test examples

These fixtures describe app behavior, not personal workbook values. Values are unrounded unless noted. Compare these small monetary fixtures with an absolute tolerance of 0.000001 dollars; separately test displayed cents. The effective-annual fixture is authoritative for the app; the nominal fixture is a legacy comparison only.

| Case | Inputs | Expected result |
| --- | --- | --- |
| Zero growth | Start 12,000; annual deposit 1,200; 1 year; g = 0 | 13,200 |
| Beginning deposits, effective annual | Start 1,000; annual deposit 1,200; 1 year; g = 0.12; m = 1.12^(1/12)-1 | 2,396.649790835320 (approximately; formula: `1,000*1.12 + 100*((1.12-1)/m)*(1+m)`) |
| Beginning deposits, workbook nominal | Same inputs; m = 0.01 | 2,407.757834464864 (approximately; formula: `1,000*1.01^12 + 100*((1.01^12-1)/0.01)*1.01`) |
| No deposits, effective annual | Start 1,000; g = 0.08; 1 year | 1,080 |
| Zero horizon | Start 1,000; H = 0 | 1,000; no deposits |
| Annual increase | Start 0; IRA deposit 1,200; increase 0.10; g = 0; 2 years | Deposits 1,200 then 1,320; ending balance 2,520 |
| IRA cap | Initial IRA deposit 7,000; increase 0.10; g = 0; 2026 base cap | Requested 7,000 then 7,700; actual 7,000 then 7,500 |
| Shared IRA cap | Traditional request 6,000 + Roth request 4,000; family cap 7,500 | Actual 4,500 + 3,000; unfunded total 2,500 |
| Shared 401(k) cap | Traditional request 20,000 + Roth request 15,000; family cap 24,500 | Actual 14,000 + 10,500 |
| Separate dollar bases | Year-1 future balance 10,200; inflation 0.02 | Today's-dollar balance 10,000 |
| Final versus peak | Start 1,000; no deposits; effective g = -0.10; 1 year | Retirement balance 900, not peak balance 1,000 |

Also test all-zero accounts, sum-of-accounts reconciliation, capped contributions after repeated annual increases, zero inflation, and no tax, withdrawal, or retirement-income output fields. Beginning-of-month deposits must outperform otherwise-identical end-of-month deposits for positive growth and underperform them for negative growth.

## 8. Workbook provenance and intentional differences

Source: `New Retirement Calculator.xlsx`, `Retirement Calculator` worksheet, inspected November 11, 2026. The workbook remains outside the repository and was not edited. Personal scenario values are not included here.

| Source cells | Observed workbook behavior | App behavior |
| --- | --- | --- |
| C2:C4; E4:E77 | Age difference; first year hardcoded; 74-row schedule | Dynamic whole-year schedule with zero-horizon handling |
| C5; J4:M77 | Nominal annual rate / 12; default FV end-of-month deposits | Beginning-of-month deposits; effective annual growth converted to monthly |
| C6:C9; J3:M3 | Four initial accounts; fourth label duplicated | Fourth account confirmed Roth IRA |
| F4:I77 | Independent annual contribution cells | Initial annual amounts plus annual increase, capped by family |
| C11:C13 | Independent peak balances via MAX | Final-year balances and reconciled subtotals |
| C15:C17 | Fixed 4% annual cash estimate | Excluded from the first iteration |
| C18; C20:C21 | Linked taxes, net annual cash, and 2% discount of net cash | No taxes; future/today's-dollar balance views |
| B23 | Unlabeled addition of C11 and Sheet3!E31 | Excluded; purpose unspecified |

Prior verification of the **original** end-of-month formula independently evaluated all 40 active years and four accounts plus the total. Maximum difference versus saved workbook results was below 0.000000051 dollars. Excel itself was not recalculated. This is provenance for the legacy formula only. The implemented engine separately passed 31 projection test cases covering the new rules, plus the API and existing Spring context tests (62 total); Maven verify also packaged the executable JAR successfully in the staged backend.

## 9. Remaining decisions

The annual growth convention is confirmed as effective annual growth. The documented defaults for proportional retirement-cap allocation, frozen base limits, omitted catch-ups, and editable inflation are explicit assumptions for the first release and may be revised. The implementation uses a maximum horizon of 120 years. Retirement drawdown now has a separate tab and endpoint.


## 10. Brokerage examples

At zero growth, request 10,000 for a Roth IRA and plan 1,200 for brokerage. With a 7,500 IRA cap and redirection enabled, invest 7,500 in the IRA and 3,700 in brokerage (1,200 planned + 2,500 redirected): total deposits are 11,200, not 13,700. With redirection disabled, invest 7,500 + 1,200 = 8,700, and report 2,500 uninvested.

With IRA contributions starting at 7,000 and rising 10% annually, and brokerage planned contributions starting at 1,000 and rising 10%, actual brokerage deposits are 1,000, 1,300, and 2,180 in years 1–3: the planned amounts 1,000/1,100/1,210 plus overflow 0/200/970. Do not compound earlier overflow as part of the brokerage contribution plan.

`redirectedInContribution` and `redirectedOutContribution` are annual ledger fields, not extra amounts to add on top of `actualContribution`. The UI labels redirection separately while including it once in total contributions and balances.

## 11. Retirement drawdown forecast

The retirement tab inherits the primary retirement age and household ending balances in today’s dollars from the latest successful savings forecast. For joint forecasts, it adds both people’s balances by matching account type and uses the shared brokerage balance once. The tab also supports manual balances in today's dollars if there is no savings forecast. An edited savings forecast is stale until recalculated. Drawdown settings stay in memory while switching tabs.

The retirement results can display today’s dollars or future nominal dollars. Inputs and calculations use today’s dollars. For the future-dollar view, multiply the real amount by the savings inflation factor through retirement (1 for manual balances) and then by the retirement inflation factor through the relevant year. Annual cash flows use start-of-year prices, while ending balances use year-end prices. Forecast cash flow totals sum the individual displayed annual amounts.

The horizon starts at retirement age and ends upon reaching the selected end age (default 100, editable). Retirement growth and inflation are separate annual inputs and default to zero. The engine withdraws at the start of each year and applies effective real growth to what remains:

```text
realGrowthFactor = (1 + nominalAnnualGrowthRate) / (1 + retirementInflationRate)
endBalance = (openingBalance - actualWithdrawal) × realGrowthFactor
```

- **Percentage of starting balance:** Default 4%. The initial target is this rate times total opening savings at retirement. With inflation adjustment on, the same target repeats in today's dollars; its nominal amount rises with inflation. With adjustment off, the first year's nominal amount remains fixed, so the target in today's dollars is divided by `(1 + inflationRate)^elapsedYears`.
- **Percentage of each year's opening balance:** One editable rate applied to the current real balance each year. This flexible spending rule has no separate inflation multiplier.
- **Fixed annual dollars:** An editable first-year target in today's dollars. With indexing on it remains constant in real terms; with indexing off its real purchasing power changes with inflation as above.

Each withdrawal is capped at available savings and allocated across all five accounts in proportion to their opening balances. Unmet spending appears as a shortfall; no balance goes negative. With the annual percentage method, a depleted portfolio implies a zero spending target, so that method does not measure whether the user can maintain a fixed spending level. Social Security and federal tax estimates are optional. See sections 12 and 13. Other external income and variable market returns are excluded.

`POST /api/retirement-forecasts` accepts `startAge`, `endAge`, `balances` keyed by the five account identifiers, `annualGrowthRate` and `inflationRate` as decimal fractions, `mode` (`INITIAL_PERCENT`, `ANNUAL_PERCENT`, or `DOLLARS`), `spending` (rate fraction or dollar target), and `adjustForInflation` (boolean). It returns starting balance and yearly opening balance, target, actual withdrawal, shortfall, ending balance, and each account's withdrawal and ending balance, all in today's dollars.

## 12. Social Security income and COLA

Optional Social Security reduces portfolio withdrawals to meet the same gross spending target. The request accepts `socialSecurity: {claimAge, monthlyBenefit}`; omitted/null disables income. Claim age is an integer 62–70; monthly benefit is nonnegative, in today's dollars, with at most two decimal places. The UI starts disabled and defaults to the age-specific SSA reference amount when enabled. Editing the amount keeps a custom estimate across age changes; users can explicitly restore the age average.

Full-year benefits begin at the selected claim age. If already claimed before retirement, benefits begin in the first modeled year, with no back payments added. If claiming after the horizon, no benefits are paid. The spouse can independently opt in with their own start age, claim age and monthly benefit. Use the spouse’s age at the primary retirement start, carried over from savings if available. Each person’s age moves forward one year per forecast year. Calculate each benefit independently, then combine them for spending and the optional joint federal tax estimate. There are no partial-year benefits. The entered monthly amount is expressed in the forecast's common today-dollar basis, including when claiming later; do not discount that amount again for years before claiming.

Future annual COLAs are assumed to equal `max(retirementInflationRate, 0)`, independently of the spending-inflation checkbox. Actual SSA COLAs depend on CPI-W and are unknown in advance. With nonnegative inflation, annual real benefits remain `monthlyBenefit * 12`. Under deflation, assume no nominal reduction:

```text
elapsedBenefitYears = age - max(startAge, claimAge)
realBenefitFactor = (1 + max(inflationRate, 0)) / (1 + inflationRate)
socialSecurityIncome = monthlyBenefit * 12 * realBenefitFactor^elapsedBenefitYears
incomeAppliedToSpending = min(socialSecurityIncome, spendingTarget)
excessIncome = socialSecurityIncome - incomeAppliedToSpending
requestedWithdrawal = spendingTarget - incomeAppliedToSpending
actualWithdrawal = min(requestedWithdrawal, openingBalance)
shortfall = requestedWithdrawal - actualWithdrawal
```

Income above spending is reported separately and is not reinvested. Only the remaining portfolio withdrawal is allocated proportionally across accounts. Benefits continue after the portfolio is depleted. In annual-percentage mode the spending target still uses the portfolio opening balance; benefits offset this target rather than increasing it.

Reference defaults are **2025 newly awarded retired-worker monthly benefits**, both sexes, December rates, from [SSA 2026 Supplement Table 6.A4](https://www.ssa.gov/policy/docs/statcomps/supplement/2026/6a.html):

| Claim age | Monthly reference |
| --- | ---: |
| 62 | 1,418.40 |
| 63 | 1,605.86 |
| 64 | 1,723.94 |
| 65 | 2,027.53 |
| 66 | 2,495.26 |
| 67 | 2,608.30 |
| 68 | 2,897.62 |
| 69 | 3,169.40 |
| 70 (70–74 proxy) | 3,495.89 |

Age 66 uses new entitlements excluding automatic disability conversions. SSA groups ages 70–74; the age-70 default is explicitly a proxy. These are historical dollar amounts without adjustment to today's prices, not personalized benefit estimates or an age-only formula. Different age groups have different earnings histories. Users should replace them with a current personal estimate in today's dollars from the [SSA Quick Calculator](https://www.ssa.gov/OACT/quickcalc/index.html) or their SSA account. Sources: [COLA history and CPI-W method](https://www.ssa.gov/oact/cola/colaseries.html), [no negative COLA](https://www.ssa.gov/OACT/COLA/positivecola.html).

Eligibility is assumed. Earnings tests, spouse/survivor benefits, and Medicare deductions are excluded. Federal tax estimates can include the taxable portion of benefits. This feature adds no tax treatment or account withdrawal priority.

Verification examples: with a 1,000 spending target and 50 monthly benefit, portfolio draw is 400 once benefits start and 1,000 beforehand. With a 500 target and 100 monthly benefit, portfolio draw is zero and excess income is 700. At 2% inflation with spending indexing off, benefits remain constant in today's dollars while the spending target declines.

## 13. Optional federal income tax estimate

Estimate regular federal income tax using the 2026 brackets and deductions for Single or Married Filing Jointly. The first retirement forecast year uses the 2026 amounts as the real-dollar baseline. Keep inflation-indexed brackets, capital-gains thresholds and deductions in those real units across the scenario. Convert the fixed nominal Social Security taxation thresholds to real dollars using the retirement forecast deflator from the first year.

Assume traditional withdrawals are fully pre-tax and Roth withdrawals are qualified. Treat a fixed share of each brokerage withdrawal as a long-term capital gain (70% by default). The remaining withdrawal is a return of principal. Include realized gains and half the modeled Social Security benefit in combined income for determining taxable Social Security under the two-tier IRS calculation. Tax is based on the full modeled benefit even if part is above the spending target.

For the standard deduction, apply the regular age-65 additions using the modeled age each year. With joint filing, a supplied spouse age advances one year per forecast year. The UI presets the spouse's retirement-start age to their current age plus the savings horizon. An unknown spouse age contributes no age-based addition. A custom annual deduction replaces the entire standard deduction, including age-based amounts.

Apply the deduction against ordinary income first and then against gains. Apply the 2026 progressive ordinary rates to taxable ordinary income. Stack remaining long-term gains above taxable ordinary income and apply the 0%, 15% and 20% rates where the total falls in each range. After-tax cash equals actual portfolio withdrawals plus gross Social Security, minus estimated federal tax. The spending target, gross shortfall, proportional withdrawals and portfolio balances retain their pre-tax calculation.

The model excludes state tax, the temporary enhanced senior deduction, credits, alternative minimum tax, net investment income tax, other income, early-withdrawal penalties and required minimum distributions. Brokerage assumes one gain share throughout and excludes lot tracking, short-term gains, losses, dividends and interest. The federal estimate includes the combined modeled benefits when a spouse benefit is enabled and uses the spouse’s forecast start age for the joint age-based deduction. Sources are [IRS Rev. Proc. 2025-32](https://www.irs.gov/pub/irs-drop/rp-25-32.pdf) and [IRS Publication 915](https://www.irs.gov/publications/p915).
