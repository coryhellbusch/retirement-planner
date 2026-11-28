package com.ch.retirement_planner.drawdown;

import com.ch.retirement_planner.projection.AccountType;
import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.*;

import static java.math.BigDecimal.ONE;
import static java.math.BigDecimal.ZERO;

/** All balances and cash flows are expressed in today's dollars. */
public final class DrawdownCalculator {
    private static final MathContext MC = MathContext.DECIMAL128;
    public enum Mode { INITIAL_PERCENT, ANNUAL_PERCENT, DOLLARS }

    /** Monthly benefit is a current-dollar planning estimate, not a future nominal benefit. */
    public record SocialSecurity(int claimAge, BigDecimal monthlyBenefit) {
        public SocialSecurity {
            if (claimAge < 62 || claimAge > 70 || monthlyBenefit == null || monthlyBenefit.signum() < 0) {
                throw new IllegalArgumentException("Social Security requires a claim age from 62 to 70 and a nonnegative monthly benefit.");
            }
        }
    }

    public record SpouseSocialSecurity(int startAge, SocialSecurity benefit) {
        public SpouseSocialSecurity {
            if (startAge < 0 || startAge > 250 || benefit == null) {
                throw new IllegalArgumentException("Provide the spouse’s age at the start of retirement and their benefit.");
            }
        }
    }

    public record Plan(int startAge, int endAge, Map<AccountType, BigDecimal> balances,
                       BigDecimal annualGrowthRate, BigDecimal inflationRate, Mode mode,
                       BigDecimal spending, boolean adjustForInflation, SocialSecurity socialSecurity,
                       FederalTax2026.Settings federalTax, SpouseSocialSecurity spouseSocialSecurity) {
        public Plan(int startAge, int endAge, Map<AccountType, BigDecimal> balances,
                    BigDecimal annualGrowthRate, BigDecimal inflationRate, Mode mode,
                    BigDecimal spending, boolean adjustForInflation) {
            this(startAge, endAge, balances, annualGrowthRate, inflationRate, mode,
                    spending, adjustForInflation, null, null, null);
        }
        public Plan(int startAge, int endAge, Map<AccountType, BigDecimal> balances,
                    BigDecimal annualGrowthRate, BigDecimal inflationRate, Mode mode,
                    BigDecimal spending, boolean adjustForInflation, SocialSecurity socialSecurity) {
            this(startAge, endAge, balances, annualGrowthRate, inflationRate, mode,
                    spending, adjustForInflation, socialSecurity, null, null);
        }
        public Plan(int startAge, int endAge, Map<AccountType, BigDecimal> balances,
                    BigDecimal annualGrowthRate, BigDecimal inflationRate, Mode mode,
                    BigDecimal spending, boolean adjustForInflation, SocialSecurity socialSecurity,
                    FederalTax2026.Settings federalTax) {
            this(startAge, endAge, balances, annualGrowthRate, inflationRate, mode,
                    spending, adjustForInflation, socialSecurity, federalTax, null);
        }
    }

    public record AccountYear(BigDecimal withdrawal, BigDecimal endingBalance) {}
    public record Year(int startAge, BigDecimal openingBalance,
                       BigDecimal spendingTarget, BigDecimal socialSecurityIncome,
                       BigDecimal primarySocialSecurityIncome, BigDecimal spouseSocialSecurityIncome,
                       BigDecimal incomeAppliedToSpending, BigDecimal excessIncome,
                       BigDecimal requestedWithdrawal,
                       BigDecimal withdrawal, BigDecimal shortfall, BigDecimal endingBalance,
                       Map<AccountType, AccountYear> accounts, FederalTax2026.Estimate federalTax) {}
    public record Result(BigDecimal startingBalance, List<Year> years) {}

    public Result calculate(Plan plan) {
        if (plan.startAge() < 0 || plan.endAge() <= plan.startAge()
                || (long) plan.endAge() - plan.startAge() > 120) {
            throw new IllegalArgumentException("End age must be 1 to 120 years after retirement age.");
        }
        if (plan.balances().size() != AccountType.values().length
                || plan.balances().values().stream().anyMatch(v -> v == null || v.signum() < 0)) {
            throw new IllegalArgumentException("Provide a nonnegative balance for each of the five accounts.");
        }
        var balances = new EnumMap<AccountType, BigDecimal>(AccountType.class);
        balances.putAll(plan.balances());
        BigDecimal initial = total(balances);
        BigDecimal inflationFactor = ONE.add(plan.inflationRate());
        BigDecimal realGrowthFactor = ONE.add(plan.annualGrowthRate()).divide(inflationFactor, MC);
        // Nominal benefits follow inflation with a zero floor. Deflation raises their real value.
        BigDecimal realColaFactor = ONE.add(plan.inflationRate().max(ZERO)).divide(inflationFactor, MC);
        var spouse = plan.spouseSocialSecurity();
        var taxSettings = plan.federalTax();
        if (spouse != null && taxSettings != null) {
            if (taxSettings.filingStatus() != FederalTax2026.FilingStatus.MARRIED_FILING_JOINTLY) {
                throw new IllegalArgumentException("Including a spouse’s benefit in the federal tax estimate requires joint filing.");
            }
            taxSettings = new FederalTax2026.Settings(taxSettings.filingStatus(), spouse.startAge(),
                    taxSettings.customDeduction(), taxSettings.brokerageGainShare());
        }
        var years = new ArrayList<Year>();
        for (int age = plan.startAge(); age < plan.endAge(); age++) {
            int elapsedYears = age - plan.startAge();
            BigDecimal opening = total(balances);
            BigDecimal target = switch (plan.mode()) {
                case INITIAL_PERCENT -> initial.multiply(plan.spending(), MC);
                case ANNUAL_PERCENT -> opening.multiply(plan.spending(), MC);
                case DOLLARS -> plan.spending();
            };
            // A percentage of the current balance already reflects the portfolio's purchasing power.
            if (!plan.adjustForInflation() && plan.mode() != Mode.ANNUAL_PERCENT) {
                target = target.divide(inflationFactor.pow(elapsedYears, MC), MC);
            }
            BigDecimal primaryIncome = benefitForYear(plan.socialSecurity(), plan.startAge(), elapsedYears, realColaFactor);
            BigDecimal spouseIncome = spouse == null ? ZERO
                    : benefitForYear(spouse.benefit(), spouse.startAge(), elapsedYears, realColaFactor);
            BigDecimal socialSecurityIncome = primaryIncome.add(spouseIncome);
            BigDecimal incomeApplied = socialSecurityIncome.min(target);
            BigDecimal excessIncome = socialSecurityIncome.subtract(incomeApplied);
            BigDecimal requested = target.subtract(incomeApplied);
            BigDecimal withdrawal = requested.min(opening);
            BigDecimal remainingWithdrawal = withdrawal;
            BigDecimal remainingOpening = opening;
            var accounts = new EnumMap<AccountType, AccountYear>(AccountType.class);
            for (var type : AccountType.values()) {
                BigDecimal balance = balances.get(type);
                // Allocate proportionally; the final funded account absorbs any decimal residual.
                BigDecimal taken = withdrawal.compareTo(opening) == 0 ? balance
                        : balance.signum() == 0 ? ZERO
                        : balance.compareTo(remainingOpening) == 0 ? remainingWithdrawal
                        : remainingWithdrawal.multiply(balance).divide(remainingOpening,
                                new MathContext(MC.getPrecision(), RoundingMode.DOWN));
                remainingOpening = remainingOpening.subtract(balance);
                remainingWithdrawal = remainingWithdrawal.subtract(taken);
                BigDecimal ending = balance.subtract(taken).multiply(realGrowthFactor, MC).stripTrailingZeros();
                balances.put(type, ending);
                accounts.put(type, new AccountYear(taken.stripTrailingZeros(), ending));
            }
            var federalTax = taxSettings == null ? null
                    : FederalTax2026.estimate(taxSettings, age, elapsedYears, inflationFactor.pow(elapsedYears, MC),
                            accounts.get(AccountType.TRADITIONAL_401K).withdrawal()
                                    .add(accounts.get(AccountType.TRADITIONAL_IRA).withdrawal()),
                            accounts.get(AccountType.BROKERAGE).withdrawal(), socialSecurityIncome,
                            withdrawal.add(socialSecurityIncome));
            years.add(new Year(age, opening.stripTrailingZeros(),
                    target.stripTrailingZeros(), socialSecurityIncome.stripTrailingZeros(),
                    primaryIncome.stripTrailingZeros(), spouseIncome.stripTrailingZeros(),
                    incomeApplied.stripTrailingZeros(), excessIncome.stripTrailingZeros(), requested.stripTrailingZeros(),
                    withdrawal.stripTrailingZeros(), requested.subtract(withdrawal).stripTrailingZeros(),
                    total(balances).stripTrailingZeros(), Map.copyOf(accounts), federalTax));
        }
        return new Result(initial.stripTrailingZeros(), List.copyOf(years));
    }

    private static BigDecimal benefitForYear(SocialSecurity benefit, int startAge, int elapsedYears,
                                             BigDecimal realColaFactor) {
        if (benefit == null || startAge + elapsedYears < benefit.claimAge()) return ZERO;
        int yearsReceiving = startAge + elapsedYears - Math.max(startAge, benefit.claimAge());
        return benefit.monthlyBenefit().multiply(BigDecimal.valueOf(12))
                .multiply(realColaFactor.pow(yearsReceiving, MC), MC);
    }

    private BigDecimal total(Map<AccountType, BigDecimal> balances) {
        return balances.values().stream().reduce(ZERO, BigDecimal::add);
    }
}
