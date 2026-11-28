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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class SocialSecurityApiTests {
    @Autowired MockMvc mvc;
    private static final String BASE = """
        {
          "startAge":65, "endAge":68,
          "balances":{"BROKERAGE":100000,"ROTH_IRA":0,"TRADITIONAL_IRA":0,"ROTH_401K":0,"TRADITIONAL_401K":0},
          "annualGrowthRate":0, "inflationRate":0, "mode":"DOLLARS", "spending":1000,
          "adjustForInflation":true
        }
        """;
    private String withIncome(String income) {
        return BASE.replace("\"startAge\":65", "\"socialSecurity\":" + income + ",\"startAge\":65");
    }

    @Test void incomeBeginsAtClaimAgeAndOffsetsTheSpendingTargetOverHttp() throws Exception {
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON)
                .content(withIncome("{\"claimAge\":67,\"monthlyBenefit\":50}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[0].socialSecurityIncome").value(0))
                .andExpect(jsonPath("$.years[0].withdrawal").value(1000))
                .andExpect(jsonPath("$.years[2].spendingTarget").value(1000))
                .andExpect(jsonPath("$.years[2].socialSecurityIncome").value(600))
                .andExpect(jsonPath("$.years[2].withdrawal").value(400))
                .andExpect(jsonPath("$.years[2].endingBalance").value(97600));
    }

    @Test void missingOrNullIncomePreservesEarlierRequests() throws Exception {
        for (String body : new String[]{BASE, withIncome("null")}) {
            mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.years[0].socialSecurityIncome").value(0))
                    .andExpect(jsonPath("$.years[0].requestedWithdrawal").value(1000));
        }
    }

    @Test void federalEstimateUsesDefaultGainsAndPreservesPortfolioDraws() throws Exception {
        String body = BASE.replace("\"startAge\":65", "\"startAge\":64,\"federalTax\":{\"filingStatus\":\"SINGLE\"}")
                .replace("\"spending\":1000", "\"spending\":100000");
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[0].withdrawal").value(100000))
                .andExpect(jsonPath("$.years[0].federalTax.brokerageGains").value(70000))
                .andExpect(jsonPath("$.years[0].federalTax.totalTax").value(667.50))
                .andExpect(jsonPath("$.years[0].federalTax.afterTaxCash").value(99332.50))
                .andExpect(jsonPath("$.years[1].federalTax.totalTax").value(0));
    }

    @Test void invalidBrokerageGainShareHasAFieldError() throws Exception {
        String body = BASE.replace("\"startAge\":65", """
                "startAge":65, "federalTax":{"filingStatus":"SINGLE","brokerageGainShare":1.1}
                """);
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field", hasItem("federalTax.brokerageGainShare")));
    }

    @Test void twoClaimAgesUseEachPersonsOwnAgeAndFeedTheSameSpendingTarget() throws Exception {
        String body = withIncome("{\"claimAge\":65,\"monthlyBenefit\":100}")
                .replace("\"startAge\":65", """
                        "startAge":65,
                        "spouseSocialSecurity":{"startAge":62,"benefit":{"claimAge":63,"monthlyBenefit":200}}
                        """)
                .replace("\"spending\":1000", "\"spending\":3000");
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[0].primarySocialSecurityIncome").value(1200))
                .andExpect(jsonPath("$.years[0].spouseSocialSecurityIncome").value(0))
                .andExpect(jsonPath("$.years[0].withdrawal").value(1800))
                .andExpect(jsonPath("$.years[1].spouseSocialSecurityIncome").value(2400))
                .andExpect(jsonPath("$.years[1].socialSecurityIncome").value(3600))
                .andExpect(jsonPath("$.years[1].withdrawal").value(0))
                .andExpect(jsonPath("$.years[1].excessIncome").value(600));
    }

    @Test void jointTaxesUseBothBenefitsAndTheSpousesForecastAge() throws Exception {
        String body = withIncome("{\"claimAge\":65,\"monthlyBenefit\":2000}")
                .replace("\"startAge\":65", """
                        "startAge":65,
                        "spouseSocialSecurity":{"startAge":65,"benefit":{"claimAge":62,"monthlyBenefit":1000}},
                        "federalTax":{"filingStatus":"MARRIED_FILING_JOINTLY"}
                        """)
                .replace("\"spending\":1000", "\"spending\":81000")
                .replace("\"BROKERAGE\":100000", "\"BROKERAGE\":0")
                .replace("\"TRADITIONAL_IRA\":0", "\"TRADITIONAL_IRA\":200000");
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.years[0].socialSecurityIncome").value(36000))
                .andExpect(jsonPath("$.years[0].withdrawal").value(45000))
                .andExpect(jsonPath("$.years[0].federalTax.deduction").value(35500))
                .andExpect(jsonPath("$.years[0].federalTax.taxableSocialSecurity").value(22150));
    }

    @Test void spouseClaimRequiresTheirStartAge() throws Exception {
        String body = BASE.replace("\"startAge\":65", """
                "startAge":65, "spouseSocialSecurity":{"benefit":{"claimAge":67,"monthlyBenefit":1000}}
                """);
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field", hasItem("spouseSocialSecurity.startAge")));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"claimAge\":61,\"monthlyBenefit\":50}",
            "{\"claimAge\":71,\"monthlyBenefit\":50}",
            "{\"claimAge\":67.5,\"monthlyBenefit\":50}",
            "{\"claimAge\":67,\"monthlyBenefit\":-1}",
            "{\"claimAge\":67,\"monthlyBenefit\":1.001}",
            "{\"monthlyBenefit\":50}", "{\"claimAge\":67}"})
    void invalidSocialSecurityFieldsHaveStructuredValidationErrors(String income) throws Exception {
        mvc.perform(post("/api/retirement-forecasts").contentType(MediaType.APPLICATION_JSON).content(withIncome(income)))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors[*].field", hasItem(startsWith("socialSecurity."))));
    }
}
