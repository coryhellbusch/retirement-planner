package com.ch.retirement_planner.api;

import com.ch.retirement_planner.projection.RetirementCalculator;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/projections")
public class ProjectionController {
    private final RetirementCalculator calculator;

    public ProjectionController(RetirementCalculator calculator) {
        this.calculator = calculator;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ProjectionApiResponse calculate(@Valid @RequestBody ProjectionApiRequest request) {
        return ProjectionApiResponse.from(calculator.calculate(request.toDomain()));
    }
}
