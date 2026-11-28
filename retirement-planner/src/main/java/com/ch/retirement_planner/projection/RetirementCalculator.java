package com.ch.retirement_planner.projection;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

import static java.math.BigDecimal.ONE;
import static java.math.BigDecimal.ZERO;
import static com.ch.retirement_planner.projection.ProjectionResult.*;

/** Stateless, thread-safe accumulation engine. No Spring, database, or HTTP dependencies. */
public final class RetirementCalculator {
    public static final int MAX_HORIZON_YEARS = 120;
    private static final MathContext MC = MathContext.DECIMAL128;
    private static final BigDecimal TWELVE = BigDecimal.valueOf(12);

    private record Account(AccountType type, boolean spouse) {}
    private static final Account BROKERAGE = new Account(AccountType.BROKERAGE, false);

    public ProjectionResult calculate(ProjectionRequest request) {
        validate(request);
        var limits = ContributionLimits.forYear(request.contributionLimitYear());
        int horizon = request.retirementAge() - request.currentAge();
        BigDecimal monthlyFactor = twelfthRoot(ONE.add(request.annualGrowthRate()));
        var inputs = new LinkedHashMap<Account, ProjectionRequest.AccountInput>();
        for (var type : AccountType.values()) {
            inputs.put(new Account(type, false), request.accounts().get(type));
        }
        var spouse = request.spouse();
        int spouseContributionYears = horizon;
        if (spouse != null) {
            if (spouse.contributionYears() != null) spouseContributionYears = spouse.contributionYears();
            for (var type : AccountType.values()) {
                if (type != AccountType.BROKERAGE) inputs.put(new Account(type, true), spouse.accounts().get(type));
            }
        }
        var balances = new LinkedHashMap<Account, BigDecimal>();
        inputs.forEach((account, input) -> balances.put(account, input.startingBalance()));
        var years = new ArrayList<YearResult>();

        for (int year = 0; year <= horizon; year++) {
            var requested = new LinkedHashMap<Account, BigDecimal>();
            for (var entry : inputs.entrySet()) {
                var account = entry.getKey();
                var input = entry.getValue();
                boolean contributes = year > 0 && (!account.spouse() || year <= spouseContributionYears);
                requested.put(account, contributes ? input.initialAnnualContribution().multiply(
                        ONE.add(input.annualContributionIncreaseRate()).pow(year - 1, MC), MC) : ZERO);
            }
            var actual = new LinkedHashMap<>(requested);
            capRetirementAccounts(actual, limits, false);
            if (spouse != null) capRetirementAccounts(actual, limits, true);
            var redirectedOut = new LinkedHashMap<Account, BigDecimal>();
            BigDecimal redirectedTotal = ZERO;
            for (var account : requested.keySet()) {
                BigDecimal excess = requested.get(account).subtract(actual.get(account));
                BigDecimal redirected = request.redirectExcessToBrokerage() ? excess : ZERO;
                redirectedOut.put(account, redirected);
                redirectedTotal = redirectedTotal.add(redirected);
            }
            // Only the planned contribution escalates. Incoming excess is added afresh each year.
            actual.put(BROKERAGE, actual.get(BROKERAGE).add(redirectedTotal));
            BigDecimal deflator = ONE.add(request.annualInflationRate()).pow(year, MC);
            var accountResults = new LinkedHashMap<Account, AccountYear>();
            var accounts = new EnumMap<AccountType, AccountYear>(AccountType.class);
            var spouseAccounts = new EnumMap<AccountType, AccountYear>(AccountType.class);
            for (var account : requested.keySet()) {
                BigDecimal opening = balances.get(account);
                BigDecimal deposit = actual.get(account);
                BigDecimal ending = opening;
                if (year > 0 && monthlyFactor.compareTo(ONE) == 0) {
                    // Exact at zero growth; repeated rounded monthly division can leave a tiny false loss.
                    ending = opening.add(deposit);
                } else if (year > 0) {
                    BigDecimal monthlyDeposit = deposit.divide(TWELVE, MC);
                    for (int month = 0; month < 12; month++) {
                        ending = ending.add(monthlyDeposit, MC).multiply(monthlyFactor, MC);
                    }
                }
                BigDecimal growth = ending.subtract(opening).subtract(deposit);
                BigDecimal incoming = account.equals(BROKERAGE) ? redirectedTotal : ZERO;
                BigDecimal outgoing = redirectedOut.get(account);
                BigDecimal unfunded = requested.get(account).add(incoming).subtract(deposit).subtract(outgoing);
                var result = new AccountYear(opening, requested.get(account), deposit,
                        unfunded, incoming, outgoing, growth, ending, ending.divide(deflator, MC));
                accountResults.put(account, result);
                (account.spouse() ? spouseAccounts : accounts).put(account.type(), result);
                balances.put(account, ending);
            }
            years.add(new YearResult(year, request.currentAge() + year, accounts, spouseAccounts,
                    sum(accountResults, type -> true), sum(accountResults, AccountType::isTraditional),
                    sum(accountResults, AccountType::isRoth), sum(accountResults, type -> type == AccountType.BROKERAGE)));
        }
        return new ProjectionResult(limits, List.of(
                "Effective annual growth; equal beginning-of-month contributions.",
                limits.year() + " per-person base contribution limits held constant; catch-up contributions excluded.",
                request.redirectExcessToBrokerage()
                        ? "Each person’s shared family caps are allocated proportionally; excess is added to planned brokerage contributions."
                        : "Each person’s shared family caps are allocated proportionally; excess contributions are not invested.",
                "Brokerage has no contribution cap and uses the same investment growth and deposit timing; taxes are excluded.",
                "Eligibility, compensation, outside contributions and employer contributions are not evaluated.",
                "Full forecast years only; taxes and withdrawals are excluded."), years);
    }

    private static void capRetirementAccounts(
            Map<Account, BigDecimal> amounts, ContributionLimits limits, boolean spouse) {
        cap(amounts, limits.workplaceCap(),
                new Account(AccountType.TRADITIONAL_401K, spouse), new Account(AccountType.ROTH_401K, spouse));
        cap(amounts, limits.iraCap(),
                new Account(AccountType.TRADITIONAL_IRA, spouse), new Account(AccountType.ROTH_IRA, spouse));
    }

    private static void cap(Map<Account, BigDecimal> amounts, BigDecimal limit, Account first, Account second) {
        BigDecimal total = amounts.get(first).add(amounts.get(second));
        if (total.compareTo(limit) > 0) {
            // Round down the first share, then assign the remainder to preserve the exact family cap.
            BigDecimal firstShare = amounts.get(first).multiply(limit)
                    .divide(total, new MathContext(34, RoundingMode.DOWN));
            amounts.put(first, firstShare);
            amounts.put(second, limit.subtract(firstShare));
        }
    }

    private static Totals sum(Map<Account, AccountYear> accounts, Predicate<AccountType> include) {
        BigDecimal opening = ZERO, requested = ZERO, actual = ZERO, unfunded = ZERO;
        BigDecimal growth = ZERO, future = ZERO, today = ZERO;
        BigDecimal redirectedIn = ZERO, redirectedOut = ZERO;
        for (var entry : accounts.entrySet()) {
            if (!include.test(entry.getKey().type())) continue;
            var a = entry.getValue();
            opening = opening.add(a.openingBalance());
            requested = requested.add(a.requestedContribution());
            actual = actual.add(a.actualContribution());
            unfunded = unfunded.add(a.unfundedContribution());
            redirectedIn = redirectedIn.add(a.redirectedInContribution());
            redirectedOut = redirectedOut.add(a.redirectedOutContribution());
            growth = growth.add(a.investmentGrowth());
            future = future.add(a.futureDollarBalance());
            today = today.add(a.todaysDollarBalance());
        }
        return new Totals(opening, requested, actual, unfunded, redirectedIn, redirectedOut, growth, future, today);
    }

    /** Newton iteration keeps the rate calculation in decimal arithmetic too. */
    private static BigDecimal twelfthRoot(BigDecimal value) {
        if (value.compareTo(ONE) == 0) return ONE;
        double seed = Math.pow(value.doubleValue(), 1.0 / 12);
        if (!Double.isFinite(seed) || seed == 0) {
            throw new IllegalArgumentException("Growth rate is outside the supported numeric range");
        }
        BigDecimal root = BigDecimal.valueOf(seed);
        for (int i = 0; i < 100; i++) {
            BigDecimal next = root.multiply(BigDecimal.valueOf(11), MC)
                    .add(value.divide(root.pow(11, MC), MC), MC).divide(TWELVE, MC);
            if (next.subtract(root).abs().compareTo(root.abs().scaleByPowerOfTen(-32)) <= 0) return next;
            root = next;
        }
        throw new IllegalArgumentException("Growth rate could not be converted to a monthly factor");
    }

    private static void validate(ProjectionRequest r) {
        if (r == null) throw new IllegalArgumentException("request is required");
        if (r.currentAge() < 0 || r.retirementAge() < r.currentAge()
                || (long) r.retirementAge() - r.currentAge() > MAX_HORIZON_YEARS) {
            throw new IllegalArgumentException("Ages must be nonnegative with a horizon from 0 to 120 years");
        }
        requireRate(r.annualGrowthRate(), "annualGrowthRate");
        requireRate(r.annualInflationRate(), "annualInflationRate");
        if (r.accounts().size() != AccountType.values().length) {
            throw new IllegalArgumentException("Provide all five accounts, using explicit zero inputs for unused accounts");
        }
        validateAccounts(r.accounts(), "accounts");
        if (r.spouse() != null) {
            var spouse = r.spouse();
            if (spouse.accounts().size() != AccountType.values().length - 1
                    || spouse.accounts().containsKey(AccountType.BROKERAGE)) {
                throw new IllegalArgumentException("Provide the four spouse retirement accounts and use the shared brokerage");
            }
            validateAccounts(spouse.accounts(), "spouse.accounts");
            var years = spouse.contributionYears();
            if (years != null && (years < 0 || years > MAX_HORIZON_YEARS)) {
                throw new IllegalArgumentException("Spouse contribution years must be between 0 and 120");
            }
        }
    }

    private static void validateAccounts(Map<AccountType, ProjectionRequest.AccountInput> accounts, String path) {
        accounts.forEach((type, input) -> {
            requireNonnegative(input.startingBalance(), path + "." + type + ".startingBalance");
            requireNonnegative(input.initialAnnualContribution(), path + "." + type + ".initialAnnualContribution");
            requireNonnegative(input.annualContributionIncreaseRate(), path + "." + type + ".annualContributionIncreaseRate");
        });
    }

    private static void requireRate(BigDecimal value, String name) {
        if (value == null || value.compareTo(ONE.negate()) <= 0) {
            throw new IllegalArgumentException(name + " must be greater than -1");
        }
    }

    private static void requireNonnegative(BigDecimal value, String name) {
        if (value == null || value.signum() < 0) {
            throw new IllegalArgumentException(name + " must be nonnegative");
        }
    }
}
