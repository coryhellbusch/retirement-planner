package com.ch.retirement_planner.drawdown;

import com.ch.retirement_planner.projection.AccountType;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.EnumMap;
import static com.ch.retirement_planner.drawdown.DrawdownCalculator.Mode.*;
import static org.junit.jupiter.api.Assertions.*;

class DrawdownCalculatorTests {
    private BigDecimal n(String value) { return new BigDecimal(value); }

    private DrawdownCalculator.Result run(DrawdownCalculator.Mode mode, String spending, boolean indexed) {
        var balances = new EnumMap<AccountType, BigDecimal>(AccountType.class);
        for (var type : AccountType.values()) balances.put(type, BigDecimal.ZERO);
        balances.put(AccountType.BROKERAGE, n("75000"));
        balances.put(AccountType.ROTH_IRA, n("25000"));
        return new DrawdownCalculator().calculate(new DrawdownCalculator.Plan(65, 67,
                balances, n("0.02"), n("0.02"), mode, n(spending), indexed));
    }

    private void equal(String expected, BigDecimal actual) {
        assertTrue(actual.subtract(n(expected)).abs().compareTo(n("0.000001")) < 0, actual::toString);
    }

    @Test void indexedStartingBalanceRuleKeepsPurchasingPowerAndUsesPortfolioWeights() {
        var years = run(INITIAL_PERCENT, "0.04", true).years();
        equal("4000", years.get(0).withdrawal());
        equal("3000", years.get(0).accounts().get(AccountType.BROKERAGE).withdrawal());
        equal("1000", years.get(0).accounts().get(AccountType.ROTH_IRA).withdrawal());
        equal("4000", years.get(1).withdrawal());
        equal("92000", years.get(1).endingBalance());
    }

    @Test void flatNominalSpendingLosesPurchasingPower() {
        equal("3921.568627451", run(DOLLARS, "4000", false).years().get(1).withdrawal());
        equal("3921.568627451", run(INITIAL_PERCENT, "0.04", false).years().get(1).withdrawal());
    }

    @Test void annualPercentUsesTheNewOpeningBalance() {
        equal("3840", run(ANNUAL_PERCENT, "0.04", false).years().get(1).withdrawal());
    }

    @Test void depletionCapsWithdrawalsAndShowsUnmetSpending() {
        var years = run(DOLLARS, "110000", true).years();
        equal("100000", years.get(0).withdrawal());
        equal("10000", years.get(0).shortfall());
        equal("0", years.get(0).endingBalance());
        equal("110000", years.get(1).shortfall());
    }
    private DrawdownCalculator.Result social(int start, int end, String initial, DrawdownCalculator.Mode mode,
            String spending, boolean indexed, String inflation, DrawdownCalculator.SocialSecurity income) {
        var balances = new EnumMap<AccountType, BigDecimal>(AccountType.class);
        for (var type : AccountType.values()) balances.put(type, BigDecimal.ZERO);
        balances.put(AccountType.BROKERAGE, n(initial).multiply(n("0.75")));
        balances.put(AccountType.ROTH_IRA, n(initial).multiply(n("0.25")));
        return new DrawdownCalculator().calculate(new DrawdownCalculator.Plan(start, end, balances,
                n(inflation), n(inflation), mode, n(spending), indexed, income));
    }

    @Test void benefitsBeginAtClaimAgeAndReduceOnlyPortfolioSpending() {
        var years = social(65, 69, "100000", INITIAL_PERCENT, "0.04", true, "0.02",
                new DrawdownCalculator.SocialSecurity(67, n("100"))).years();
        equal("0", years.get(0).socialSecurityIncome());
        equal("0", years.get(1).socialSecurityIncome());
        equal("1200", years.get(2).socialSecurityIncome());
        equal("1200", years.get(3).socialSecurityIncome());
        equal("4000", years.get(2).spendingTarget());
        equal("2800", years.get(2).withdrawal());
        equal("2100", years.get(2).accounts().get(AccountType.BROKERAGE).withdrawal());
        equal("700", years.get(2).accounts().get(AccountType.ROTH_IRA).withdrawal());
        equal("89200", years.get(2).endingBalance());
    }

    @Test void claimingBeforeRetirementAlreadyPaysInFirstModeledYear() {
        var first = social(65, 66, "100000", DOLLARS, "4000", true, "0.03",
                new DrawdownCalculator.SocialSecurity(62, n("100"))).years().getFirst();
        equal("1200", first.socialSecurityIncome());
        equal("2800", first.requestedWithdrawal());
    }

    @Test void claimingAtOrAfterEndAgeDoesNotPayEarly() {
        var first = social(65, 66, "100000", DOLLARS, "4000", true, "0",
                new DrawdownCalculator.SocialSecurity(66, n("100"))).years().getFirst();
        equal("0", first.socialSecurityIncome());
        equal("4000", first.withdrawal());
    }

    @Test void spendingIndexingDoesNotSwitchOffBenefitColas() {
        var years = social(65, 68, "100000", DOLLARS, "4000", false, "0.02",
                new DrawdownCalculator.SocialSecurity(65, n("100"))).years();
        equal("4000", years.get(0).spendingTarget());
        equal("3921.568627451", years.get(1).spendingTarget());
        for (var year : years) equal("1200", year.socialSecurityIncome());
        equal("2721.568627451", years.get(1).requestedWithdrawal());
    }

    @Test void incomeAboveTargetDoesNotGetDepositedOrBecomeNegativeDraws() {
        var year = social(65, 66, "10000", DOLLARS, "500", true, "0",
                new DrawdownCalculator.SocialSecurity(65, n("100"))).years().getFirst();
        equal("1200", year.socialSecurityIncome());
        equal("500", year.incomeAppliedToSpending());
        equal("700", year.excessIncome());
        equal("0", year.withdrawal());
        equal("10000", year.endingBalance());
    }

    @Test void socialSecurityStillCoversPartOfSpendingAfterSavingsAreDepleted() {
        var year = social(65, 66, "0", DOLLARS, "1000", true, "0",
                new DrawdownCalculator.SocialSecurity(65, n("50"))).years().getFirst();
        equal("600", year.socialSecurityIncome());
        equal("0", year.withdrawal());
        equal("400", year.shortfall());
    }

    @Test void annualPercentageUsesOpeningSavingsThenOffsetsIncome() {
        var years = social(65, 67, "100000", ANNUAL_PERCENT, "0.04", false, "0",
                new DrawdownCalculator.SocialSecurity(65, n("100"))).years();
        equal("4000", years.get(0).spendingTarget());
        equal("2800", years.get(0).withdrawal());
        equal("3888", years.get(1).spendingTarget());
        equal("2688", years.get(1).withdrawal());
    }

    @Test void realBenefitsRiseWithDeflationRatherThanCuttingNominalBenefits() {
        var years = social(65, 67, "100000", DOLLARS, "4000", true, "-0.02",
                new DrawdownCalculator.SocialSecurity(65, n("100"))).years();
        equal("1200", years.get(0).socialSecurityIncome());
        equal("1224.489795918", years.get(1).socialSecurityIncome());
    }

    @Test void annualIncomeAndPortfolioCashFlowsReconcileWithoutDoubleCounting() {
        var years = social(65, 100, "100000", DOLLARS, "5000", true, "0.03",
                new DrawdownCalculator.SocialSecurity(67, n("200"))).years();
        for (var year : years) {
            equal(year.spendingTarget().toPlainString(), year.incomeAppliedToSpending().add(year.withdrawal()).add(year.shortfall()));
            equal(year.socialSecurityIncome().toPlainString(), year.incomeAppliedToSpending().add(year.excessIncome()));
            equal(year.requestedWithdrawal().toPlainString(), year.withdrawal().add(year.shortfall()));
            equal(year.withdrawal().toPlainString(), year.accounts().values().stream()
                    .map(DrawdownCalculator.AccountYear::withdrawal).reduce(BigDecimal.ZERO, BigDecimal::add));
            equal(year.endingBalance().toPlainString(), year.accounts().values().stream()
                    .map(DrawdownCalculator.AccountYear::endingBalance).reduce(BigDecimal.ZERO, BigDecimal::add));
        }
    }

    @Test void zeroIncomeIsEquivalentToNoIncome() {
        assertEquals(social(65, 70, "100000", DOLLARS, "4000", true, "0.02", null),
                social(65, 70, "100000", DOLLARS, "4000", true, "0.02",
                        new DrawdownCalculator.SocialSecurity(67, BigDecimal.ZERO)));
    }

    @Test void invalidBenefitInputsAreRejected() {
        assertThrows(IllegalArgumentException.class, () -> new DrawdownCalculator.SocialSecurity(61, n("100")));
        assertThrows(IllegalArgumentException.class, () -> new DrawdownCalculator.SocialSecurity(71, n("100")));
        assertThrows(IllegalArgumentException.class, () -> new DrawdownCalculator.SocialSecurity(67, n("-1")));
        assertThrows(IllegalArgumentException.class, () -> new DrawdownCalculator.SocialSecurity(67, null));
    }

}
