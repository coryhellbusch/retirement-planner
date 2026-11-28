package com.ch.retirement_planner.projection;

import java.math.BigDecimal;
import java.util.Map;

/** Rates are decimal fractions; contributions are annual dollar amounts. */
public record ProjectionRequest(
        int currentAge,
        int retirementAge,
        BigDecimal annualGrowthRate,
        BigDecimal annualInflationRate,
        int contributionLimitYear,
        Map<AccountType, AccountInput> accounts,
        boolean redirectExcessToBrokerage,
        Spouse spouse) {

    public ProjectionRequest(int currentAge, int retirementAge, BigDecimal annualGrowthRate,
                             BigDecimal annualInflationRate, int contributionLimitYear,
                             Map<AccountType, AccountInput> accounts) {
        this(currentAge, retirementAge, annualGrowthRate, annualInflationRate,
                contributionLimitYear, accounts, true, null);
    }

    public ProjectionRequest(int currentAge, int retirementAge, BigDecimal annualGrowthRate,
                             BigDecimal annualInflationRate, int contributionLimitYear,
                             Map<AccountType, AccountInput> accounts, boolean redirectExcessToBrokerage) {
        this(currentAge, retirementAge, annualGrowthRate, annualInflationRate,
                contributionLimitYear, accounts, redirectExcessToBrokerage, null);
    }

    public ProjectionRequest {
        accounts = copyAccounts(accounts);
    }

    public record Spouse(Map<AccountType, AccountInput> accounts, Integer contributionYears) {
        public Spouse { accounts = copyAccounts(accounts); }
    }

    private static Map<AccountType, AccountInput> copyAccounts(Map<AccountType, AccountInput> accounts) {
        if (accounts == null) throw new IllegalArgumentException("accounts is required");
        if (accounts.entrySet().stream().anyMatch(e -> e.getKey() == null || e.getValue() == null)) {
            throw new IllegalArgumentException("Account types and inputs must not be null");
        }
        return Map.copyOf(accounts);
    }

    public record AccountInput(BigDecimal startingBalance, BigDecimal initialAnnualContribution,
                               BigDecimal annualContributionIncreaseRate) {
        public AccountInput(BigDecimal startingBalance, BigDecimal initialAnnualContribution) {
            this(startingBalance, initialAnnualContribution, BigDecimal.ZERO);
        }
    }
}
