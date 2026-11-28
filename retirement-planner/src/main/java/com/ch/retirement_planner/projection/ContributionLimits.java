package com.ch.retirement_planner.projection;

import java.math.BigDecimal;
import java.util.Map;

/** Versioned base limits only; eligibility and catch-up rules are outside this model. */
public record ContributionLimits(int year, BigDecimal workplaceCap, BigDecimal iraCap, String source) {
    private static final Map<Integer, ContributionLimits> TABLE = Map.of(2026,
            new ContributionLimits(2026, new BigDecimal("24500"), new BigDecimal("7500"),
                    "https://www.irs.gov/newsroom/401k-limit-increases-to-24500-for-2026-ira-limit-increases-to-7500"));

    public static ContributionLimits forYear(int year) {
        var limits = TABLE.get(year);
        if (limits == null) throw new IllegalArgumentException("Unsupported contribution limit year: " + year);
        return limits;
    }
}
