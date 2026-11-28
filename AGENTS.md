# Retirement planner project guidance

## Purpose and scope
- Build a portfolio web app for retirement forecasting and comparing financial scenarios.
- The developer is targeting junior to mid-level roles and has primarily JavaScript experience. Explain significant Java, TypeScript, and architecture decisions clearly and concisely.
- Work in focused, reviewable increments. Prefer a complete working flow over adding technologies solely to showcase them.

## Planned stack
- Frontend: React and TypeScript with strict checking, using Vite.
- Backend: Java 25, Spring Boot, Maven, executable JAR packaging, and YAML configuration.
- API: REST initially. Do not introduce GraphQL or Kotlin without a concrete project need or user request.
- Persistence: PostgreSQL when saved scenarios are implemented. The initial calculation endpoint does not require a database.
- Follow the actual build configuration if it differs from these planned defaults; explain material discrepancies before changing the stack.

## Structure and design
- The current backend lives in `retirement-planner/` beneath this project root. Preserve that layout unless the user requests a reorganization. Add a sibling `frontend/` when building the React app. Keep model documentation in root-level `docs/`.
- Keep financial calculations in plain Java, independent of Spring, HTTP, and database code.
- Keep controllers thin and separate API request/response types from persistence entities.
- Treat the backend calculation engine as authoritative; avoid duplicating financial formulas in the frontend.
- Use explicit units and descriptive names for money, rates, ages, and periods. Avoid TypeScript `any` when an accurate type is practical.
- Validate requests at runtime; frontend TypeScript types do not validate incoming JSON.
- Use version-controlled migrations when introducing database schema changes.

## Calculation correctness
- Use the existing Excel calculator as a reference once it is available. Do not invent its formulas or assume it is error-free.
- Record calculation rules in `docs/calculation-rules.md`, including contribution and withdrawal timing, compounding frequency, inflation treatment, rate units, rounding, and depleted-balance behavior.
- Preserve a few documented spreadsheet scenarios as test fixtures with expected yearly results.
- Investigate mismatches rather than adjusting formulas merely to match a final balance.
- Choose numeric representations deliberately. Use decimal arithmetic for exact monetary operations, and document rounding and tolerances for projected results.
- Start with deterministic projections. Add simulations only after the basic model is verified; use reproducible seeds when testing randomized simulations.
- Make assumptions and limitations visible in the interface. Distinguish nominal values from values in today's dollars.

## Verification and tooling
- Add meaningful tests for financial calculations, including known examples, zero growth, no contributions, and savings depletion.
- Test API validation and error behavior when implementing endpoints. Test against PostgreSQL when introducing persistence.
- Frontend: ESLint for linting and Prettier for formatting. Use Java tooling for Java formatting.
- Run backend commands from the nested `retirement-planner/` directory using the Maven wrapper: `./mvnw test` for tests, `./mvnw verify` for verification, and `./mvnw spring-boot:run` to run locally (Windows: `mvnw.cmd`). These commands are derived from the existing Maven project; they have not been verified as part of creating this guidance.
- Frontend commands (run from `frontend/`): `npm ci` to install locked dependencies, `npm run dev` for development, `npm run build` for type checking plus production assets, `npm run lint` for ESLint, and `npm run format:check` for Prettier. `npm run typecheck` runs TypeScript separately. `npm test` runs form validation, model, response-contract, and API-client tests with Node's built-in test runner (Node 24 recommended). Do not claim checks passed unless they ran.
- Frontend styling uses Tailwind through its Vite plugin. Do not add Bootstrap alongside it. Development requests use the `/api` proxy to the backend at port 8080; deployment requires its own API routing configuration.
- Run checks relevant to each change and report the outcome, including checks that could not run and why.
- Avoid unnecessary dependencies and infrastructure. Introduce tools when the current feature needs them.

## Product and collaboration
- First milestone: enter assumptions in React and receive a backend projection that matches a documented spreadsheet scenario.
- Provide a prefilled example, clear validation, useful loading/error states, and accessible form labels.
- Keep secrets and personal financial data out of source control. Use synthetic examples and environment variables for credentials.
- Preserve unrelated user changes. Explain what changed, why, how it was verified, and any unresolved assumptions.
