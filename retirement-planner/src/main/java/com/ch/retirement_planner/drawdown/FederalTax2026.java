package com.ch.retirement_planner.drawdown;

import java.math.BigDecimal;
import java.math.MathContext;

import static java.math.BigDecimal.ZERO;

/** Regular federal income tax for the modeled income sources under 2026 rules. */
public final class FederalTax2026 {
    public enum FilingStatus { SINGLE, MARRIED_FILING_JOINTLY }

    private static final BigDecimal DEFAULT_GAIN_SHARE = new BigDecimal("0.70");
    private static final BigDecimal HALF = new BigDecimal("0.50");
    private static final BigDecimal SOCIAL_SECURITY_MAX_SHARE = new BigDecimal("0.85");
    private static final int[] SINGLE_BRACKET_CEILINGS = {12400, 50400, 105700, 201775, 256225, 640600};
    private static final int[] JOINT_BRACKET_CEILINGS = {24800, 100800, 211400, 403550, 512450, 768700};
    private static final int[] ORDINARY_RATES = {10, 12, 22, 24, 32, 35, 37};

    public record Settings(FilingStatus filingStatus, Integer spouseStartAge,
                           BigDecimal customDeduction, BigDecimal brokerageGainShare) {
        public Settings {
            if (filingStatus == null || (spouseStartAge != null && (spouseStartAge < 0 || spouseStartAge > 250))
                    || (customDeduction != null && customDeduction.signum() < 0)) {
                throw new IllegalArgumentException("Provide a filing status, an optional valid spouse age, and a nonnegative deduction.");
            }
            if (brokerageGainShare == null) brokerageGainShare = DEFAULT_GAIN_SHARE;
            if (brokerageGainShare.signum() < 0 || brokerageGainShare.compareTo(BigDecimal.ONE) > 0) {
                throw new IllegalArgumentException("Brokerage gain share must be between 0% and 100%.");
            }
        }
    }

    public record Estimate(BigDecimal deduction, BigDecimal taxableSocialSecurity, BigDecimal brokerageGains,
                           BigDecimal ordinaryIncomeTax, BigDecimal capitalGainsTax,
                           BigDecimal totalTax, BigDecimal afterTaxCash) {}

    private FederalTax2026() {}

    static Estimate estimate(Settings settings, int age, int elapsedYears, BigDecimal deflator,
                             BigDecimal traditional, BigDecimal brokerage, BigDecimal socialSecurity,
                             BigDecimal grossCash) {
        boolean joint = settings.filingStatus() == FilingStatus.MARRIED_FILING_JOINTLY;
        BigDecimal deduction = settings.customDeduction();
        if (deduction == null) {
            int amount = joint ? 32200 : 16100;
            if (age >= 65) amount += joint ? 1650 : 2050;
            if (joint && settings.spouseStartAge() != null && settings.spouseStartAge() + elapsedYears >= 65) {
                amount += 1650;
            }
            deduction = BigDecimal.valueOf(amount);
        }
        BigDecimal gains = brokerage.multiply(settings.brokerageGainShare());
        BigDecimal taxableSocialSecurity = taxableBenefits(socialSecurity, traditional.add(gains), joint, deflator);
        BigDecimal ordinaryIncome = traditional.add(taxableSocialSecurity);
        BigDecimal taxableOrdinary = ordinaryIncome.subtract(deduction).max(ZERO);
        BigDecimal taxableTotal = ordinaryIncome.add(gains).subtract(deduction).max(ZERO);
        BigDecimal ordinaryTax = ordinaryTax(taxableOrdinary, joint ? JOINT_BRACKET_CEILINGS : SINGLE_BRACKET_CEILINGS);
        BigDecimal gainsCeilingAtZero = BigDecimal.valueOf(joint ? 98900 : 49450);
        BigDecimal gainsCeilingAtFifteen = BigDecimal.valueOf(joint ? 613700 : 545500);
        BigDecimal gainsAtFifteen = taxableTotal.min(gainsCeilingAtFifteen)
                .subtract(taxableOrdinary.max(gainsCeilingAtZero)).max(ZERO);
        BigDecimal gainsAtTwenty = taxableTotal.subtract(taxableOrdinary.max(gainsCeilingAtFifteen)).max(ZERO);
        BigDecimal gainsTax = gainsAtFifteen.multiply(new BigDecimal("0.15"))
                .add(gainsAtTwenty.multiply(new BigDecimal("0.20")));
        BigDecimal totalTax = ordinaryTax.add(gainsTax);
        return new Estimate(deduction.stripTrailingZeros(), taxableSocialSecurity.stripTrailingZeros(),
                gains.stripTrailingZeros(), ordinaryTax.stripTrailingZeros(), gainsTax.stripTrailingZeros(),
                totalTax.stripTrailingZeros(), grossCash.subtract(totalTax).stripTrailingZeros());
    }

    private static BigDecimal taxableBenefits(BigDecimal benefits, BigDecimal otherIncome, boolean joint,
                                             BigDecimal deflator) {
        if (benefits.signum() == 0) return ZERO;
        // These statutory thresholds stay fixed in nominal dollars, so convert them to the forecast's real units.
        BigDecimal first = BigDecimal.valueOf(joint ? 32000 : 25000).divide(deflator, MathContext.DECIMAL128);
        BigDecimal second = BigDecimal.valueOf(joint ? 44000 : 34000).divide(deflator, MathContext.DECIMAL128);
        BigDecimal combinedIncome = otherIncome.add(benefits.multiply(HALF));
        BigDecimal atHalf = combinedIncome.min(second).subtract(first).max(ZERO).multiply(HALF)
                .min(benefits.multiply(HALF));
        BigDecimal atEightyFive = combinedIncome.subtract(second).max(ZERO).multiply(SOCIAL_SECURITY_MAX_SHARE);
        return atHalf.add(atEightyFive).min(benefits.multiply(SOCIAL_SECURITY_MAX_SHARE));
    }

    private static BigDecimal ordinaryTax(BigDecimal income, int[] ceilings) {
        BigDecimal tax = ZERO;
        BigDecimal floor = ZERO;
        for (int i = 0; i < ceilings.length; i++) {
            BigDecimal ceiling = BigDecimal.valueOf(ceilings[i]);
            tax = tax.add(income.min(ceiling).subtract(floor).max(ZERO)
                    .multiply(BigDecimal.valueOf(ORDINARY_RATES[i], 2)));
            if (income.compareTo(ceiling) <= 0) return tax;
            floor = ceiling;
        }
        return tax.add(income.subtract(floor).multiply(BigDecimal.valueOf(ORDINARY_RATES[ceilings.length], 2)));
    }
}
