package com.ch.retirement_planner.api;

import com.ch.retirement_planner.projection.RetirementCalculator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class ProjectionConfiguration {
    @Bean
    RetirementCalculator retirementCalculator() {
        return new RetirementCalculator();
    }
}
