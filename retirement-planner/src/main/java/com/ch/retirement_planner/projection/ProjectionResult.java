package com.ch.retirement_planner.projection;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

public record ProjectionResult(ContributionLimits limits, List<String> assumptions, List<YearResult> years) {
    public ProjectionResult {
        assumptions = List.copyOf(assumptions);
        years = List.copyOf(years);
    }

    public YearResult atRetirement() { return years.getLast(); }

    public record YearResult(int year, int age, Map<AccountType, AccountYear> accounts,
                             Map<AccountType, AccountYear> spouseAccounts,
                             Totals total, Totals traditional, Totals roth, Totals brokerage) {
        public YearResult {
            accounts = Map.copyOf(accounts);
            spouseAccounts = Map.copyOf(spouseAccounts);
        }
    }

    public record AccountYear(BigDecimal openingBalance, BigDecimal requestedContribution,
                              BigDecimal actualContribution, BigDecimal unfundedContribution,
                              BigDecimal redirectedInContribution, BigDecimal redirectedOutContribution,
                              BigDecimal investmentGrowth, BigDecimal futureDollarBalance,
                              BigDecimal todaysDollarBalance) {}

    public record Totals(BigDecimal openingBalance, BigDecimal requestedContribution,
                         BigDecimal actualContribution, BigDecimal unfundedContribution,
                         BigDecimal redirectedInContribution, BigDecimal redirectedOutContribution,
                         BigDecimal investmentGrowth, BigDecimal futureDollarBalance,
                         BigDecimal todaysDollarBalance) {}
}
