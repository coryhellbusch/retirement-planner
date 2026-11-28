package com.ch.retirement_planner.api;

import com.ch.retirement_planner.drawdown.DrawdownCalculator;
import com.ch.retirement_planner.drawdown.FederalTax2026;
import com.ch.retirement_planner.projection.AccountType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.Map;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/retirement-forecasts")
public class DrawdownController {
    private final DrawdownCalculator calculator = new DrawdownCalculator();

    public record Request(
            @NotNull @Min(0) @Max(250) @Digits(integer = 3, fraction = 0) BigDecimal startAge,
            @NotNull @Min(0) @Max(250) @Digits(integer = 3, fraction = 0) BigDecimal endAge,
            @NotNull @Size(min = 5, max = 5)
            Map<AccountType, @NotNull @DecimalMin("0") @Digits(integer = 150, fraction = 150) BigDecimal> balances,
            @NotNull @DecimalMin(value = "-1", inclusive = false) @DecimalMax("1")
            @Digits(integer = 2, fraction = 8) BigDecimal annualGrowthRate,
            @NotNull @DecimalMin("-0.5") @DecimalMax("1")
            @Digits(integer = 2, fraction = 8) BigDecimal inflationRate,
            @NotNull DrawdownCalculator.Mode mode,
            @NotNull @DecimalMin("0") @Digits(integer = 15, fraction = 8) BigDecimal spending,
            @NotNull Boolean adjustForInflation,
            @Valid SocialSecurityRequest socialSecurity,
            @Valid FederalTaxRequest federalTax,
            @Valid SpouseSocialSecurityRequest spouseSocialSecurity) {}

    public record SpouseSocialSecurityRequest(
            @NotNull @Min(0) @Max(250) @Digits(integer = 3, fraction = 0) BigDecimal startAge,
            @NotNull @Valid SocialSecurityRequest benefit) {
        DrawdownCalculator.SpouseSocialSecurity toDomain() {
            return new DrawdownCalculator.SpouseSocialSecurity(startAge.intValueExact(), benefit.toDomain());
        }
    }

    public record FederalTaxRequest(
            @NotNull FederalTax2026.FilingStatus filingStatus,
            @Min(0) @Max(250) @Digits(integer = 3, fraction = 0) BigDecimal spouseStartAge,
            @DecimalMin("0") @Digits(integer = 15, fraction = 2) BigDecimal customDeduction,
            @DecimalMin("0") @DecimalMax("1") @Digits(integer = 1, fraction = 6) BigDecimal brokerageGainShare) {
        FederalTax2026.Settings toDomain() {
            return new FederalTax2026.Settings(filingStatus, spouseStartAge == null ? null : spouseStartAge.intValueExact(),
                    customDeduction, brokerageGainShare);
        }
    }

    public record SocialSecurityRequest(
            @NotNull @Min(62) @Max(70) @Digits(integer = 2, fraction = 0) BigDecimal claimAge,
            @NotNull @DecimalMin("0") @Digits(integer = 15, fraction = 2) BigDecimal monthlyBenefit) {
        DrawdownCalculator.SocialSecurity toDomain() {
            return new DrawdownCalculator.SocialSecurity(claimAge.intValueExact(), monthlyBenefit);
        }
    }

    @PostMapping(consumes = "application/json", produces = "application/json")
    public DrawdownCalculator.Result calculate(@Valid @RequestBody Request request) {
        if (request.mode() != DrawdownCalculator.Mode.DOLLARS
                && request.spending().compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("Withdrawal percentage must be between 0% and 100%.");
        }
        return calculator.calculate(new DrawdownCalculator.Plan(request.startAge().intValueExact(),
                request.endAge().intValueExact(), request.balances(), request.annualGrowthRate(),
                request.inflationRate(), request.mode(), request.spending(), request.adjustForInflation(),
                request.socialSecurity() == null ? null : request.socialSecurity().toDomain(),
                request.federalTax() == null ? null : request.federalTax().toDomain(),
                request.spouseSocialSecurity() == null ? null : request.spouseSocialSecurity().toDomain()));
    }
}
