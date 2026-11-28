package com.ch.retirement_planner.api;

import java.math.BigDecimal;
import java.util.EnumMap;
import java.util.Map;

import com.ch.retirement_planner.projection.AccountType;
import com.ch.retirement_planner.projection.ProjectionRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

/** HTTP-only validation stays separate from the plain Java engine. */
public record ProjectionApiRequest(
        @NotNull @DecimalMin("0") @DecimalMax("2147483647") @Digits(integer = 10, fraction = 0)
        BigDecimal currentAge,
        @NotNull @DecimalMin("0") @DecimalMax("2147483647") @Digits(integer = 10, fraction = 0)
        BigDecimal retirementAge,
        @NotNull @DecimalMin(value = "-1", inclusive = false) @DecimalMax("1000")
        @Digits(integer = 4, fraction = 12) BigDecimal annualGrowthRate,
        @NotNull @DecimalMin(value = "-1", inclusive = false) @DecimalMax("1000")
        @Digits(integer = 4, fraction = 12) BigDecimal annualInflationRate,
        @NotNull @Min(2000) @Max(9999) @Digits(integer = 4, fraction = 0) BigDecimal contributionLimitYear,
        @NotNull @Size(min = 5, max = 5)
        Map<AccountType, @NotNull @Valid AccountApiInput> accounts,
        Boolean redirectExcessToBrokerage,
        @Valid SpouseApiInput spouse) {

    public ProjectionRequest toDomain() {
        var spouseInput = spouse == null ? null
                : new ProjectionRequest.Spouse(toDomainAccounts(spouse.accounts()),
                        spouse.contributionYears() == null ? null : spouse.contributionYears().intValueExact());
        return new ProjectionRequest(currentAge.intValueExact(), retirementAge.intValueExact(),
                annualGrowthRate, annualInflationRate, contributionLimitYear.intValueExact(), toDomainAccounts(accounts),
                redirectExcessToBrokerage == null || redirectExcessToBrokerage, spouseInput);
    }

    private static Map<AccountType, ProjectionRequest.AccountInput> toDomainAccounts(
            Map<AccountType, AccountApiInput> accounts) {
        var inputs = new EnumMap<AccountType, ProjectionRequest.AccountInput>(AccountType.class);
        accounts.forEach((type, input) -> inputs.put(type, new ProjectionRequest.AccountInput(
                input.startingBalance(), input.initialAnnualContribution(),
                input.annualContributionIncreaseRate() == null ? BigDecimal.ZERO
                        : input.annualContributionIncreaseRate())));
        return inputs;
    }

    public record SpouseApiInput(
            @NotNull @Size(min = 4, max = 4)
            Map<AccountType, @NotNull @Valid AccountApiInput> accounts,
            @DecimalMin("0") @DecimalMax("120") @Digits(integer = 3, fraction = 0)
            BigDecimal contributionYears) {}

    public record AccountApiInput(
            @NotNull @DecimalMin("0") @Digits(integer = 15, fraction = 12) BigDecimal startingBalance,
            @NotNull @DecimalMin("0") @Digits(integer = 15, fraction = 12) BigDecimal initialAnnualContribution,
            @DecimalMin("0") @DecimalMax("1000") @Digits(integer = 4, fraction = 12)
            BigDecimal annualContributionIncreaseRate) {}
}
