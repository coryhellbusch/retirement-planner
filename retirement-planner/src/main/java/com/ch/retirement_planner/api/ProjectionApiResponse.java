package com.ch.retirement_planner.api;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import com.ch.retirement_planner.projection.AccountType;
import com.ch.retirement_planner.projection.ContributionLimits;
import com.ch.retirement_planner.projection.ProjectionResult;
import com.ch.retirement_planner.projection.ProjectionResult.*;

/** Preserve unrounded engine values while removing insignificant decimal zeros for JSON. */
public record ProjectionApiResponse(ContributionLimits limits, List<String> assumptions, List<YearResult> years) {
    public ProjectionApiResponse {
        assumptions = List.copyOf(assumptions);
        years = List.copyOf(years);
    }

    static ProjectionApiResponse from(ProjectionResult result) {
        return new ProjectionApiResponse(result.limits(), result.assumptions(),
                result.years().stream().map(ProjectionApiResponse::normalize).toList());
    }

    private static YearResult normalize(YearResult year) {
        return new YearResult(year.year(), year.age(), normalizeAccounts(year.accounts()),
                normalizeAccounts(year.spouseAccounts()), normalize(year.total()), normalize(year.traditional()),
                normalize(year.roth()), normalize(year.brokerage()));
    }

    private static Map<AccountType, AccountYear> normalizeAccounts(Map<AccountType, AccountYear> amounts) {
        var accounts = new EnumMap<AccountType, AccountYear>(AccountType.class);
        amounts.forEach((type, a) -> accounts.put(type, new AccountYear(
                a.openingBalance().stripTrailingZeros(), a.requestedContribution().stripTrailingZeros(),
                a.actualContribution().stripTrailingZeros(), a.unfundedContribution().stripTrailingZeros(),
                a.redirectedInContribution().stripTrailingZeros(), a.redirectedOutContribution().stripTrailingZeros(),
                a.investmentGrowth().stripTrailingZeros(), a.futureDollarBalance().stripTrailingZeros(),
                a.todaysDollarBalance().stripTrailingZeros())));
        return accounts;
    }

    private static Totals normalize(Totals t) {
        return new Totals(t.openingBalance().stripTrailingZeros(), t.requestedContribution().stripTrailingZeros(),
                t.actualContribution().stripTrailingZeros(), t.unfundedContribution().stripTrailingZeros(),
                t.redirectedInContribution().stripTrailingZeros(), t.redirectedOutContribution().stripTrailingZeros(),
                t.investmentGrowth().stripTrailingZeros(), t.futureDollarBalance().stripTrailingZeros(),
                t.todaysDollarBalance().stripTrailingZeros());
    }
}
