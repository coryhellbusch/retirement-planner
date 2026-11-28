# Using the computation engine

The engine is in `retirement-planner/src/main/java/com/ch/retirement_planner/projection/`, relative to the outer project root. The core is plain Java: no database or Spring context is needed to call it directly. A Spring MVC endpoint now exposes it at `POST /api/projections`; see `projections-api.md` for JSON examples and HTTP validation. `RetirementCalculator.calculate(request)` is the entry point.

## Example

```java
import java.math.BigDecimal;
import java.util.EnumMap;
import com.ch.retirement_planner.projection.*;

var accounts = new EnumMap<AccountType, ProjectionRequest.AccountInput>(AccountType.class);
for (var type : AccountType.values()) {
    accounts.put(type, new ProjectionRequest.AccountInput(BigDecimal.ZERO, BigDecimal.ZERO));
}
accounts.put(AccountType.ROTH_IRA, new ProjectionRequest.AccountInput(
        new BigDecimal("1000"),  // Starting balance
        new BigDecimal("1200"),  // Initial ANNUAL contribution, deposited monthly
        new BigDecimal("0.03"))); // Increase annual contributions by 3% each year

var request = new ProjectionRequest(
        25, 65,
        new BigDecimal("0.08"),  // Effective annual investment growth: 8%
        new BigDecimal("0.02"),  // Annual inflation: 2%
        2026,
        accounts);

var result = new RetirementCalculator().calculate(request);
var finalYear = result.atRetirement();
var futureDollars = finalYear.total().futureDollarBalance();
var todaysDollars = finalYear.total().todaysDollarBalance();

// Only round for display; the engine returns unrounded decimal results.
var displayedBalance = futureDollars.setScale(2, java.math.RoundingMode.HALF_EVEN);
```

Use decimal strings to construct monetary values and rates; avoid `new BigDecimal(0.08)` because it preserves binary floating-point artifacts. The two-argument `AccountInput` constructor defaults its contribution increase to zero. All five entries in the primary map must be present; use explicit zero inputs for unused accounts. Inflation and the limit year must be supplied explicitly.

## Types and output

- `AccountType` identifies the five account types and their traditional/Roth and 401(k)/IRA classifications.
- `ProjectionRequest` and its nested `AccountInput` record describe the assumptions. Records make these small data objects concise; the request defensively copies its map.
- `ContributionLimits` centralizes versioned base caps and their IRS source. Only 2026 is currently supported.
- `RetirementCalculator` validates inputs and calculates the schedule. It has no mutable instance state and can be reused across calls.
- `ProjectionResult` contains immutable yearly results (year 0 through retirement), the limit configuration, and explanatory assumptions. `atRetirement()` selects the final result rather than a peak.
- Each year contains primary and spouse account details plus household total, traditional, Roth, and brokerage summaries. Details include opening balance, requested/actual/unfunded annual contributions, incoming/outgoing redirection, investment growth for that year, and ending balances in both dollar bases. Year 0 records starting balances with no contributions or growth.

Yearly contributions and growth are period movements, not cumulative totals. Sum their values for years 1 through H if a chart needs cumulative deposits or growth; opening balances are stocks and must not be summed across years.

## Calculation and limits

See `calculation-rules.md` for the model. The implementation uses effective annual growth, beginning-of-month deposits, annual contribution increases, family caps per person, proportional allocation, and annual inflation discounting. The maximum horizon is **120 years**. A zero-year horizon returns just the initial state.

Cap allocation keeps the combined annual contribution exactly at the family cap when binding. It assigns any internal decimal allocation remainder to the Roth account. It does not round deposits to cents, so equal monthly deposits may include fractional cents. This is a projection rather than a transaction ledger.

Calculations use `BigDecimal` with `MathContext.DECIMAL128` (34 significant digits). A Newton iteration obtains the monthly growth factor; a floating-point estimate seeds that iteration but does not determine the final factor. An unsupported extreme numeric rate or failure to converge produces an `IllegalArgumentException`. The engine never rounds monetary balances to displayed cents internally; decimal arithmetic still has finite precision, so small numerical residuals can occur.

Validation failures raise `IllegalArgumentException`. The REST exception handler translates these into client-facing validation errors. The `api` package provides separate HTTP request validation, response normalization, and problem-detail error handling; the engine itself remains independent of HTTP.

Only the chosen year's base caps are modeled, held constant throughout the forecast. Catch-ups, eligibility, employer contributions, and contributions to other accounts are excluded. Taxes and withdrawal forecasts are excluded. Assumptions are returned with every result so a future UI can surface them.

## Run the checks

From the nested backend directory:

```sh
./mvnw test
./mvnw verify
```

These require a Java 25 JDK. If `java -version` cannot find it, configure `JAVA_HOME` to your installed JDK. Initial Maven and dependency downloads require network access.

Verification during implementation ran Maven `verify` against a staged copy of the existing backend using the Java 25 runtime bundled with the VS Code Java extension, plus a workspace-local Maven cache. The original application and POM were preserved. The tested new Java files were then copied into this project and checked byte-for-byte. Both the projection tests and existing Spring context test passed, and the executable JAR packaged successfully.

Tests cover independent growth fixtures, month-start timing with positive and negative growth, annual increases and repeated capping, shared caps and allocation residuals, yearly reconciliation, zero/negative/tiny growth, inflation, zero and maximum horizons, input validation, immutable data, and repeatable calculations.


## Brokerage routing

`AccountType.BROKERAGE` is uncapped and uses the same growth and beginning-of-month deposits. Its planned contribution increases independently. `ProjectionRequest` accepts `redirectExcessToBrokerage`. Pass false to leave retirement excess uninvested. The constructor without the boolean defaults to true.

Retirement shared caps are applied first; when enabled, the resulting excess is deposited into brokerage in addition to its planned contribution. Yearly account and summary records expose `redirectedInContribution` and `redirectedOutContribution`. These are funding breakdowns already included in actual deposits, not additional portfolio cash flows. Traditional and Roth subtotals exclude brokerage; the separate brokerage subtotal completes the reconciliation.

All 62 backend tests passed after this extension, including timing/growth of overflow deposits, both-family overflow, the disabled option, brokerage's independent increase, zero horizon, and annual ledger reconciliation. API request defaults are covered as well.

## Joint savings

The full `ProjectionRequest` constructor accepts a final optional `ProjectionRequest.Spouse` containing the four retirement accounts and a nullable `contributionYears`. Existing constructors model one person. A null duration uses the primary savings horizon. An explicit duration stops spouse deposits after that many full years while investment returns continue to apply to the balance. The calculator applies both family caps to each person independently, and the shared brokerage receives overflow from each person when routing is enabled. `YearResult.accounts()` holds the primary accounts and brokerage, while `YearResult.spouseAccounts()` holds the four spouse account ledgers when present.

## Social Security extension

`DrawdownCalculator.Plan` optionally accepts `SocialSecurity(claimAge, monthlyBenefit)`; the existing constructor still disables benefits. The engine remains independent of HTTP and Spring. Benefits reduce the gross spending target before portfolio withdrawals, continue after depletion, and include independent COLA assumptions in today's dollars. See calculation-rules.md section 12. `DrawdownCalculatorTests` and `SocialSecurityApiTests` cover claim timing, disabled/zero benefits, income exceeding spending, proportional allocations, depletion, positive inflation and deflation, ledger reconciliation, and nested request validation.
