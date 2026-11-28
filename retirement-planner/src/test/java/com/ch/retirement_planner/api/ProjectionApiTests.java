package com.ch.retirement_planner.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class ProjectionApiTests {
    @Autowired MockMvc mvc;

    private static final String BODY = """
            {
              "currentAge": 25,
              "retirementAge": 26,
              "annualGrowthRate": 0.12,
              "annualInflationRate": 0.02,
              "contributionLimitYear": 2026,
              "accounts": {
                "TRADITIONAL_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
                "ROTH_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
                "TRADITIONAL_IRA": {"startingBalance": 0, "initialAnnualContribution": 0},
                "ROTH_IRA": {"startingBalance": 1000, "initialAnnualContribution": 1200},
                "BROKERAGE": {"startingBalance": 0, "initialAnnualContribution": 0}
              }
            }
            """;

    @Test void calculatesAndSerializesARealProjection() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk()).andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.years", hasSize(2)))
                .andExpect(jsonPath("$.years[0].total.futureDollarBalance").value(1000))
                .andExpect(jsonPath("$.years[1].age").value(26))
                .andExpect(jsonPath("$.years[1].total.futureDollarBalance", closeTo(2396.64979083532, 0.000001), Double.class))
                .andExpect(jsonPath("$.years[1].total.todaysDollarBalance", closeTo(2349.656657681686, 0.000001), Double.class))
                .andExpect(jsonPath("$.years[1].accounts.ROTH_IRA.actualContribution").value(1200))
                .andExpect(jsonPath("$.limits.year").value(2026))
                .andExpect(jsonPath("$.assumptions", not(empty())))
                .andExpect(jsonPath("$.taxes").doesNotExist());
    }

    @Test void zeroHorizonReturnsOnlyInitialBalances() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"retirementAge\": 26", "\"retirementAge\": 25")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.years", hasSize(1)))
                .andExpect(jsonPath("$.years[0].total.actualContribution").value(0));
    }

    @Test void nestedValidationReportsFieldPathsWithoutFinancialValues() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"startingBalance\": 1000", "\"startingBalance\": -12345")))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors[0].field", containsString("startingBalance")))
                .andExpect(content().string(not(containsString("-12345"))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"currentAge", "retirementAge", "annualGrowthRate", "annualInflationRate", "contributionLimitYear"})
    void missingRequiredFieldsAreRejected(String field) throws Exception {
        String body = BODY.replaceFirst("\"" + field + "\": [0-9.]+,", "");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[*].field", hasItem(field)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"-1", "-2", "1001", "0.1234567890123"})
    void invalidGrowthRatesAreRejected(String rate) throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"annualGrowthRate\": 0.12", "\"annualGrowthRate\": " + rate)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[*].field", hasItem("annualGrowthRate")));
    }

    @Test void fractionalAgeIsNotSilentlyTruncated() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"currentAge\": 25", "\"currentAge\": 25.5")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[*].field", hasItem("currentAge")));
    }

    @Test void fractionalLimitYearIsNotSilentlyTruncated() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("2026", "2026.5")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field", hasItem("contributionLimitYear")));
    }

    @Test void annualContributionIncreasesAreAcceptedAndApplied() throws Exception {
        String body = BODY.replace("\"retirementAge\": 26", "\"retirementAge\": 27")
                .replace("\"initialAnnualContribution\": 1200", "\"initialAnnualContribution\": 1200, \"annualContributionIncreaseRate\": 0.1");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[2].accounts.ROTH_IRA.requestedContribution").value(1320));
    }

    @ParameterizedTest @ValueSource(strings = {"24", "146"})
    void engineAgeValidationIsMappedToBadRequest(String age) throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"retirementAge\": 26", "\"retirementAge\": " + age)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail", containsString("horizon")));
    }

    @Test void unsupportedLimitYearHasAClearError() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("2026", "2099")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.detail", containsString("Unsupported contribution limit year")));
    }

    @ParameterizedTest @ValueSource(strings = {"", "null", "{", "[]", "{\"accounts\":{\"UNKNOWN\":{}}}"})
    void malformedBodiesHaveConsistentProblemResponses(String body) throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Malformed projection request"));
    }

    @Test void missingAccountIsRejected() throws Exception {
        String body = BODY.replace("\"TRADITIONAL_401K\": {\"startingBalance\": 0, \"initialAnnualContribution\": 0},", "");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[*].field", hasItem("accounts")));
    }

    @Test void nullAccountIsRejected() throws Exception {
        String body = BODY.replace("\"ROTH_IRA\": {\"startingBalance\": 1000, \"initialAnnualContribution\": 1200}", "\"ROTH_IRA\": null");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors", not(empty())));
    }

    @Test void enforcesSharedCapsOverHttp() throws Exception {
        String body = BODY.replace("\"TRADITIONAL_IRA\": {\"startingBalance\": 0, \"initialAnnualContribution\": 0}",
                        "\"TRADITIONAL_IRA\": {\"startingBalance\": 0, \"initialAnnualContribution\": 6000}")
                .replace("\"initialAnnualContribution\": 1200", "\"initialAnnualContribution\": 4000");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[1].accounts.TRADITIONAL_IRA.actualContribution").value(4500))
                .andExpect(jsonPath("$.years[1].accounts.ROTH_IRA.actualContribution").value(3000));
    }

    private static String withSpouse(String contributionYears) {
        return BODY.replace("\"accounts\": {", """
                "spouse": {
                  "contributionYears": %s,
                  "accounts": {
                    "TRADITIONAL_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
                    "ROTH_401K": {"startingBalance": 0, "initialAnnualContribution": 0},
                    "TRADITIONAL_IRA": {"startingBalance": 0, "initialAnnualContribution": 0},
                    "ROTH_IRA": {"startingBalance": 500, "initialAnnualContribution": 10000}
                  }
                },
                "accounts": {
                """.formatted(contributionYears));
    }

    @Test void spouseAccountsGetTheirOwnCapAndDefaultToTheFullTimeline() throws Exception {
        String body = withSpouse("null").replace("\"retirementAge\": 26", "\"retirementAge\": 27")
                .replace("\"initialAnnualContribution\": 1200", "\"initialAnnualContribution\": 9000");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[0].total.futureDollarBalance").value(1500))
                .andExpect(jsonPath("$.years[2].accounts.ROTH_IRA.actualContribution").value(7500))
                .andExpect(jsonPath("$.years[2].spouseAccounts.ROTH_IRA.actualContribution").value(7500))
                .andExpect(jsonPath("$.years[2].brokerage.redirectedInContribution").value(4000))
                .andExpect(jsonPath("$.years[2].total.actualContribution").value(19000));
    }

    @Test void zeroSpouseContributionYearsKeepsTheBalanceButStopsDepositsImmediately() throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(withSpouse("0")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[1].spouseAccounts.ROTH_IRA.actualContribution").value(0))
                .andExpect(jsonPath("$.years[1].spouseAccounts.ROTH_IRA.futureDollarBalance", closeTo(560, 0.000001), Double.class))
                .andExpect(jsonPath("$.years[1].brokerage.redirectedInContribution").value(0));
    }

    @ParameterizedTest @ValueSource(strings = {"-1", "1.5", "121"})
    void invalidSpouseContributionYearsAreRejected(String years) throws Exception {
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(withSpouse(years)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field", hasItem("spouse.contributionYears")));
    }

    @Test void spouseCannotHaveASecondBrokerage() throws Exception {
        String body = withSpouse("null").replaceFirst("\"TRADITIONAL_401K\"", "\"BROKERAGE\"");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail", containsString("shared brokerage")));
    }

    @Test void wrongMethodAndContentTypeUseProblemResponses() throws Exception {
        mvc.perform(get("/api/projections")).andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        mvc.perform(post("/api/projections").contentType(MediaType.TEXT_PLAIN).content(BODY))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }
    @Test void omittedRoutingDefaultsToEnabledAndExcessAddsToPlannedBrokerage() throws Exception {
        String body = BODY.replace("\"initialAnnualContribution\": 1200", "\"initialAnnualContribution\": 10000")
                .replace("\"BROKERAGE\": {\"startingBalance\": 0, \"initialAnnualContribution\": 0}",
                        "\"BROKERAGE\": {\"startingBalance\": 500, \"initialAnnualContribution\": 1200}");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[1].brokerage.actualContribution").value(3700))
                .andExpect(jsonPath("$.years[1].brokerage.redirectedInContribution").value(2500))
                .andExpect(jsonPath("$.years[1].total.actualContribution").value(11200))
                .andExpect(jsonPath("$.years[1].total.unfundedContribution").value(0));
    }

    @Test void routingCanBeExplicitlyDisabledOverHttp() throws Exception {
        String body = BODY.replace("\"currentAge\": 25,", "\"redirectExcessToBrokerage\": false, \"currentAge\": 25,")
                .replace("\"initialAnnualContribution\": 1200", "\"initialAnnualContribution\": 10000");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[1].brokerage.actualContribution").value(0))
                .andExpect(jsonPath("$.years[1].total.unfundedContribution").value(2500));
    }

    @Test void missingBrokerageIsRejected() throws Exception {
        String body = BODY.replace(",\n    \"BROKERAGE\": {\"startingBalance\": 0, \"initialAnnualContribution\": 0}", "");
        mvc.perform(post("/api/projections").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[*].field", hasItem("accounts")));
    }

}
