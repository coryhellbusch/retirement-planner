package com.ch.retirement_planner.projection;

import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static com.ch.retirement_planner.projection.AccountType.*;
import static org.junit.jupiter.api.Assertions.*;

class RetirementCalculatorTests {
    private final RetirementCalculator calculator = new RetirementCalculator();

    private static BigDecimal n(String value) { return new BigDecimal(value); }

    private static ProjectionRequest.AccountInput account(String balance, String deposit, String increase) {
        return new ProjectionRequest.AccountInput(n(balance), n(deposit), n(increase));
    }

    private static Map<AccountType, ProjectionRequest.AccountInput> accounts() {
        var accounts = new EnumMap<AccountType, ProjectionRequest.AccountInput>(AccountType.class);
        for (var type : AccountType.values()) accounts.put(type, account("0", "0", "0"));
        return accounts;
    }

    private ProjectionResult run(int years, String growth, String inflation,
                                 Map<AccountType, ProjectionRequest.AccountInput> accounts) {
        return calculator.calculate(new ProjectionRequest(25, 25 + years, n(growth), n(inflation), 2026, accounts, false));
    }

    private ProjectionResult routed(int years, String growth, String inflation,
                                    Map<AccountType, ProjectionRequest.AccountInput> accounts, boolean enabled) {
        return calculator.calculate(new ProjectionRequest(25, 25 + years, n(growth), n(inflation), 2026, accounts, enabled));
    }

    private static void close(String expected, BigDecimal actual) {
        assertTrue(actual.subtract(n(expected)).abs().compareTo(n("0.000001")) <= 0,
                () -> "Expected " + expected + ", got " + actual);
    }

    @Test void zeroGrowthIncludesAllDeposits() {
        var a = accounts();
        a.put(ROTH_IRA, account("12000", "1200", "0"));
        close("13200", run(1, "0", "0", a).atRetirement().total().futureDollarBalance());
    }

    @Test void effectiveAnnualGrowthMatchesOneYearWithoutDeposits() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "0", "0"));
        close("1080", run(1, "0.08", "0", a).atRetirement().total().futureDollarBalance());
    }

    @Test void beginningOfMonthDepositsMatchIndependentFixture() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "1200", "0"));
        var result = run(1, "0.12", "0", a).atRetirement().total();
        close("2396.649790835320", result.futureDollarBalance());
        close("196.649790835320", result.investmentGrowth());
    }

    @Test void zeroHorizonDoesNotDepositOrInflate() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "1200", "0.1"));
        var result = run(0, "0.08", "0.02", a);
        assertEquals(1, result.years().size());
        assertEquals(25, result.atRetirement().age());
        close("1000", result.atRetirement().total().futureDollarBalance());
        close("1000", result.atRetirement().total().todaysDollarBalance());
        close("0", result.atRetirement().total().actualContribution());
    }

    @Test void increasesApplyAnnuallyStartingWithSecondYear() {
        var a = accounts();
        a.put(ROTH_IRA, account("0", "1200", "0.1"));
        var result = run(2, "0", "0", a);
        close("1200", result.years().get(1).total().actualContribution());
        close("1320", result.years().get(2).total().actualContribution());
        close("2520", result.atRetirement().total().futureDollarBalance());
    }

    @Test void capsApplyAfterIncreasesWithoutLosingRequestedAmounts() {
        var a = accounts();
        a.put(ROTH_IRA, account("0", "7000", "0.1"));
        var result = run(3, "0", "0", a);
        close("7000", result.years().get(1).total().actualContribution());
        close("7500", result.years().get(2).total().actualContribution());
        close("8470", result.years().get(3).total().requestedContribution());
        close("970", result.years().get(3).total().unfundedContribution());
        close("22000", result.atRetirement().total().futureDollarBalance());
    }

    @Test void bothAccountFamiliesShareCapsAndPreserveTheirSplits() {
        var a = accounts();
        a.put(TRADITIONAL_IRA, account("0", "6000", "0"));
        a.put(ROTH_IRA, account("0", "4000", "0"));
        a.put(TRADITIONAL_401K, account("0", "20000", "0"));
        a.put(ROTH_401K, account("0", "15000", "0"));
        var result = run(1, "0", "0", a).atRetirement();
        close("4500", result.accounts().get(TRADITIONAL_IRA).actualContribution());
        close("3000", result.accounts().get(ROTH_IRA).actualContribution());
        close("14000", result.accounts().get(TRADITIONAL_401K).actualContribution());
        close("10500", result.accounts().get(ROTH_401K).actualContribution());
        close("32000", result.total().actualContribution());
        close("13000", result.total().unfundedContribution());
    }

    @Test void fractionalCapAllocationStillAddsToExactCap() {
        var a = accounts();
        a.put(TRADITIONAL_IRA, account("0", "5000", "0"));
        a.put(ROTH_IRA, account("0", "4000", "0"));
        var result = run(1, "0", "0", a).atRetirement();
        assertEquals(0, n("7500").compareTo(result.total().actualContribution()));
        close("4166.666666666667", result.accounts().get(TRADITIONAL_IRA).actualContribution());
    }

    @Test void zeroContributionsStayZeroEvenWithIncreaseRate() {
        var a = accounts();
        a.put(ROTH_IRA, account("0", "0", "0.1"));
        close("0", run(40, "0.08", "0.02", a).atRetirement().total().futureDollarBalance());
    }

    @Test void todaysDollarsUseEachYearsDeflator() {
        var a = accounts();
        a.put(ROTH_IRA, account("10000", "0", "0"));
        var result = run(2, "0.02", "0.02", a);
        close("10200", result.years().get(1).total().futureDollarBalance());
        close("10404", result.years().get(2).total().futureDollarBalance());
        for (var year : result.years()) close("10000", year.total().todaysDollarBalance());
    }

    @Test void lossesUseFinalBalanceInsteadOfPeak() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "0", "0"));
        close("900", run(1, "-0.1", "0", a).atRetirement().total().futureDollarBalance());
    }

    @ParameterizedTest @ValueSource(strings = {"0.08", "0", "-0.10", "0.00000000000000000001", "-0.99"})
    void accountAndCategoryTotalsReconcileAcrossFortyYears(String growth) {
        var a = accounts();
        a.put(TRADITIONAL_401K, account("10000", "2000", "0.03"));
        a.put(ROTH_401K, account("2000", "4000", "0.02"));
        a.put(TRADITIONAL_IRA, account("3000", "2000", "0.01"));
        a.put(ROTH_IRA, account("1000", "1000", "0.04"));
        var result = run(40, growth, "0.02", a);
        assertEquals(41, result.years().size());
        for (var year : result.years()) {
            var total = year.total();
            assertEquals(0, total.futureDollarBalance().compareTo(
                    total.openingBalance().add(total.actualContribution()).add(total.investmentGrowth())));
            assertEquals(0, total.futureDollarBalance().compareTo(year.traditional().futureDollarBalance()
                    .add(year.roth().futureDollarBalance())));
            assertEquals(0, total.requestedContribution().compareTo(total.actualContribution()
                    .add(total.unfundedContribution())));
            if (growth.equals("0")) close("0", total.investmentGrowth());
        }
    }

    @Test void zeroInflationPreservesBothDollarViews() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "1200", "0.1"));
        for (var year : run(3, "0.08", "0", a).years()) {
            assertEquals(0, year.total().futureDollarBalance().compareTo(year.total().todaysDollarBalance()));
        }
    }

    @Test void contributionsAreExposedToNegativeGrowthFromTheBeginningOfTheMonth() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "1200", "0"));
        var result = run(1, "-0.113615128283870719341199", "0", a).atRetirement().total();
        close("2011.174641726452", result.futureDollarBalance());
        assertTrue(result.investmentGrowth().signum() < 0);
    }

    @Test void resultsAndInputsAreImmutableAndEngineIsRepeatable() {
        var a = accounts();
        var request = new ProjectionRequest(25, 30, n("0.08"), n("0.02"), 2026, a);
        a.clear();
        var result = calculator.calculate(request);
        assertEquals(result, calculator.calculate(request));
        assertThrows(UnsupportedOperationException.class, () -> result.years().clear());
        assertThrows(UnsupportedOperationException.class, () -> result.atRetirement().accounts().clear());
        assertThrows(UnsupportedOperationException.class, () -> request.accounts().clear());
    }

    @Test void rejectsInvalidAgesAndUnsupportedYear() {
        for (int[] ages : new int[][]{{-1, 20}, {30, 29}, {0, 121}, {0, Integer.MAX_VALUE}}) {
            assertThrows(IllegalArgumentException.class, () -> calculator.calculate(new ProjectionRequest(
                    ages[0], ages[1], n("0"), n("0"), 2026, accounts())));
        }
        assertThrows(IllegalArgumentException.class, () -> calculator.calculate(new ProjectionRequest(
                25, 65, n("0"), n("0"), 2099, accounts())));
        assertEquals(121, run(120, "0", "0", accounts()).years().size());
    }

    @Test void rejectsMissingAccountsAndInvalidAccountFields() {
        assertThrows(IllegalArgumentException.class, () -> run(1, "0", "0", Map.of()));
        for (var invalid : new ProjectionRequest.AccountInput[]{account("-1", "0", "0"),
                account("0", "-1", "0"), account("0", "0", "-0.01"),
                new ProjectionRequest.AccountInput(null, n("0")),
                new ProjectionRequest.AccountInput(n("0"), null),
                new ProjectionRequest.AccountInput(n("0"), n("0"), null)}) {
            var a = accounts();
            a.put(ROTH_IRA, invalid);
            assertThrows(IllegalArgumentException.class, () -> run(1, "0", "0", a));
        }
        assertThrows(IllegalArgumentException.class, () -> calculator.calculate(null));
        assertThrows(IllegalArgumentException.class, () -> new ProjectionRequest(25, 65, n("0"), n("0"), 2026, null));
    }

    @Test void rejectsMissingRatesAndRatesAtOrBelowMinusOne() {
        for (BigDecimal invalid : new BigDecimal[]{null, n("-1"), n("-2")}) {
            assertThrows(IllegalArgumentException.class, () -> calculator.calculate(new ProjectionRequest(
                    25, 65, invalid, n("0"), 2026, accounts())));
            assertThrows(IllegalArgumentException.class, () -> calculator.calculate(new ProjectionRequest(
                    25, 65, n("0"), invalid, 2026, accounts())));
        }
    }
    @Test void brokerageHasNoContributionCap() {
        var a = accounts();
        a.put(BROKERAGE, account("1000", "50000", "0"));
        var result = routed(1, "0", "0", a, true).atRetirement();
        close("51000", result.brokerage().futureDollarBalance());
        close("0", result.traditional().futureDollarBalance());
        close("0", result.roth().futureDollarBalance());
        close("0", result.brokerage().unfundedContribution());
    }

    @Test void bothFamilyOverflowsAreAddedToPlannedBrokerageWithoutDoubleCounting() {
        var a = accounts();
        a.put(TRADITIONAL_401K, account("0", "20000", "0"));
        a.put(ROTH_401K, account("0", "15000", "0"));
        a.put(TRADITIONAL_IRA, account("0", "6000", "0"));
        a.put(ROTH_IRA, account("0", "4000", "0"));
        a.put(BROKERAGE, account("500", "1200", "0"));
        var result = routed(1, "0", "0", a, true).atRetirement();
        close("14200", result.brokerage().actualContribution());
        close("1200", result.brokerage().requestedContribution());
        close("13000", result.brokerage().redirectedInContribution());
        close("0", result.total().unfundedContribution());
        close("46200", result.total().actualContribution());
        close("46700", result.total().futureDollarBalance());
        close("18500", result.traditional().futureDollarBalance());
        close("13500", result.roth().futureDollarBalance());
        close("14700", result.brokerage().futureDollarBalance());
        assertEquals(0, result.total().investmentGrowth().signum());
    }

    @Test void uncheckedRoutingLeavesExcessUninvestedAndPreservesDirectBrokerage() {
        var a = accounts();
        a.put(ROTH_IRA, account("0", "10000", "0"));
        a.put(BROKERAGE, account("500", "1200", "0"));
        var result = routed(1, "0", "0", a, false).atRetirement();
        close("2500", result.total().unfundedContribution());
        close("0", result.total().redirectedInContribution());
        close("1200", result.brokerage().actualContribution());
        close("9200", result.total().futureDollarBalance());
    }

    @Test void overflowUsesSameBeginningOfMonthTimingAndGrowth() {
        var a = accounts();
        a.put(TRADITIONAL_401K, account("0", "25700", "0"));
        a.put(BROKERAGE, account("1000", "1200", "0"));
        var result = routed(1, "0.12", "0", a, true).atRetirement();
        close("2400", result.brokerage().actualContribution());
        close("3673.299581670636", result.brokerage().futureDollarBalance());
    }

    @Test void brokerageIncreaseAppliesOnlyToItsPlannedContribution() {
        var a = accounts();
        a.put(ROTH_IRA, account("0", "7000", "0.1"));
        a.put(BROKERAGE, account("0", "1000", "0.1"));
        var result = routed(3, "0", "0", a, true);
        close("1000", result.years().get(1).brokerage().actualContribution());
        close("1100", result.years().get(2).brokerage().requestedContribution());
        close("1300", result.years().get(2).brokerage().actualContribution());
        close("1210", result.years().get(3).brokerage().requestedContribution());
        close("2180", result.years().get(3).brokerage().actualContribution());
        close("4480", result.atRetirement().brokerage().futureDollarBalance());
        close("26480", result.atRetirement().total().futureDollarBalance());
    }

    @Test void defaultDomainRequestEnablesRoutingAndZeroHorizonDoesNotRedirect() {
        var a = accounts();
        a.put(ROTH_IRA, account("1000", "50000", "0"));
        a.put(BROKERAGE, account("500", "1200", "0"));
        var request = new ProjectionRequest(25, 25, n("0.08"), n("0.02"), 2026, a);
        assertTrue(request.redirectExcessToBrokerage());
        var result = calculator.calculate(request).atRetirement();
        close("1500", result.total().futureDollarBalance());
        close("0", result.total().redirectedInContribution());
        close("0", result.total().actualContribution());
    }

    @Test void eachSpouseGetsSeparateCapsAndBothRouteExcessToOneBrokerage() {
        var primary = accounts();
        primary.put(TRADITIONAL_401K, account("0", "20000", "0"));
        primary.put(ROTH_401K, account("0", "15000", "0"));
        primary.put(TRADITIONAL_IRA, account("0", "12000", "0"));
        primary.put(BROKERAGE, account("0", "1000", "0"));
        var spouse = accounts();
        spouse.remove(BROKERAGE);
        spouse.put(TRADITIONAL_401K, account("0", "40000", "0"));
        spouse.put(ROTH_401K, account("0", "30000", "0"));
        spouse.put(ROTH_IRA, account("0", "2000", "0"));

        var year = calculator.calculate(new ProjectionRequest(25, 26, n("0"), n("0"), 2026, primary,
                true, new ProjectionRequest.Spouse(spouse, null))).atRetirement();

        close("14000", year.accounts().get(TRADITIONAL_401K).actualContribution());
        close("10500", year.accounts().get(ROTH_401K).actualContribution());
        close("14000", year.spouseAccounts().get(TRADITIONAL_401K).actualContribution());
        close("10500", year.spouseAccounts().get(ROTH_401K).actualContribution());
        close("7500", year.accounts().get(TRADITIONAL_IRA).actualContribution());
        close("2000", year.spouseAccounts().get(ROTH_IRA).actualContribution());
        close("60500", year.brokerage().redirectedInContribution());
        close("60500", year.total().redirectedOutContribution());
        close("61500", year.brokerage().actualContribution());
        close("120000", year.total().actualContribution());
        close("35500", year.traditional().futureDollarBalance());
        close("23000", year.roth().futureDollarBalance());
        assertFalse(year.spouseAccounts().containsKey(BROKERAGE));
    }

    @Test void spouseBalanceKeepsGrowingAfterContributionsAndOverflowStop() {
        var primary = accounts();
        primary.put(ROTH_IRA, account("0", "1000", "0"));
        var spouse = accounts();
        spouse.remove(BROKERAGE);
        spouse.put(ROTH_IRA, account("1000", "8000", "0.1"));
        var result = calculator.calculate(new ProjectionRequest(25, 27, n("0.1"), n("0.02"), 2026, primary,
                true, new ProjectionRequest.Spouse(spouse, 1)));
        var firstYear = result.years().get(1);
        var secondYear = result.atRetirement();
        close("1000", result.years().getFirst().total().futureDollarBalance());
        close("7500", firstYear.spouseAccounts().get(ROTH_IRA).actualContribution());
        close("500", firstYear.brokerage().redirectedInContribution());
        close("0", secondYear.spouseAccounts().get(ROTH_IRA).requestedContribution());
        close("0", secondYear.brokerage().redirectedInContribution());
        close("1000", secondYear.accounts().get(ROTH_IRA).actualContribution());
        close(firstYear.spouseAccounts().get(ROTH_IRA).futureDollarBalance().multiply(n("1.1")).toPlainString(),
                secondYear.spouseAccounts().get(ROTH_IRA).futureDollarBalance());
    }

    @ParameterizedTest @ValueSource(strings = {"0.08", "0", "-0.1"})
    void routedLedgersAndAllCategoryTotalsReconcileEveryYear(String growth) {
        var a = accounts();
        a.put(TRADITIONAL_401K, account("10000", "20000", "0.1"));
        a.put(ROTH_401K, account("2000", "15000", "0.02"));
        a.put(TRADITIONAL_IRA, account("3000", "6000", "0.01"));
        a.put(ROTH_IRA, account("1000", "4000", "0.04"));
        a.put(BROKERAGE, account("5000", "1200", "0.05"));
        for (var year : routed(40, growth, "0.02", a, true).years()) {
            var t = year.total();
            assertEquals(0, t.futureDollarBalance().compareTo(year.traditional().futureDollarBalance()
                    .add(year.roth().futureDollarBalance()).add(year.brokerage().futureDollarBalance())));
            assertEquals(0, t.requestedContribution().compareTo(t.actualContribution()));
            assertEquals(0, t.redirectedInContribution().compareTo(t.redirectedOutContribution()));
            assertEquals(0, t.futureDollarBalance().compareTo(t.openingBalance().add(t.actualContribution()).add(t.investmentGrowth())));
            for (var account : year.accounts().values()) {
                assertEquals(0, account.requestedContribution().add(account.redirectedInContribution()).compareTo(
                        account.actualContribution().add(account.unfundedContribution()).add(account.redirectedOutContribution())));
                assertTrue(account.unfundedContribution().signum() >= 0);
            }
        }
    }

}
