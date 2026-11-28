package com.ch.retirement_planner.drawdown;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static com.ch.retirement_planner.drawdown.FederalTax2026.FilingStatus.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

class FederalTax2026Tests {
    private static BigDecimal amount(String value) { return new BigDecimal(value); }

    private static void equal(String expected, BigDecimal actual) {
        assertEquals(0, amount(expected).compareTo(actual), () -> "Expected " + expected + ", got " + actual);
    }

    @Test void defaultGainShareAndUnusedDeductionApplyToBrokerage() {
        var settings = new FederalTax2026.Settings(SINGLE, null, null, null);
        var result = FederalTax2026.estimate(settings, 64, 0, amount("1"), amount("0"),
                amount("100000"), amount("0"), amount("100000"));
        equal("70000", result.brokerageGains());
        equal("16100", result.deduction());
        equal("667.50", result.capitalGainsTax());
        equal("99332.50", result.afterTaxCash());
    }

    @Test void gainsStackAboveOrdinaryIncome() {
        var settings = new FederalTax2026.Settings(SINGLE, null, null, amount("0.5"));
        var result = FederalTax2026.estimate(settings, 64, 0, amount("1"), amount("56100"),
                amount("40000"), amount("0"), amount("96100"));
        equal("4552", result.ordinaryIncomeTax());
        equal("1582.50", result.capitalGainsTax());
        equal("89965.50", result.afterTaxCash());
    }

    @Test void gainsCrossTheTwentyPercentThresholdAndAnExplicitZeroDeductionIsAllowed() {
        var settings = new FederalTax2026.Settings(SINGLE, null, amount("0"), amount("1"));
        var result = FederalTax2026.estimate(settings, 70, 0, amount("1"), amount("0"),
                amount("560000"), amount("0"), amount("560000"));
        equal("0", result.deduction());
        equal("77307.50", result.capitalGainsTax());
    }

    @Test void spouseAgesIntoDeductionAndGainsCountTowardSocialSecurityTaxation() {
        var settings = new FederalTax2026.Settings(MARRIED_FILING_JOINTLY, 64, null, amount("1"));
        var first = FederalTax2026.estimate(settings, 67, 0, amount("1"), amount("30000"),
                amount("10000"), amount("20000"), amount("60000"));
        var second = FederalTax2026.estimate(settings, 68, 1, amount("1"), amount("30000"),
                amount("10000"), amount("20000"), amount("60000"));
        equal("11100", first.taxableSocialSecurity());
        equal("33850", first.deduction());
        equal("35500", second.deduction());
        equal("560", second.ordinaryIncomeTax());
    }
}
