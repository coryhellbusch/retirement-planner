# Retirement Planner

A U.S. retirement planning app that projects savings through retirement and estimates how withdrawals, Social Security, and federal income tax affect spending power. The React frontend calls a Spring Boot API, and the financial calculations run in plain Java.

## What it does

- **Saving for retirement** projects traditional and Roth 401(k)s and IRAs, plus one brokerage account. Joint forecasts model both spouses' retirement accounts with separate 2026 base contribution limits. You can set a separate contribution timeline for your spouse and direct excess contributions to brokerage.
- **In retirement** starts with balances from the savings forecast or balances entered manually. Choose a fixed annual spending amount, a percentage of the initial portfolio, or a percentage of each year's opening balance. The forecast shows annual withdrawals, shortfalls, and ending balances in today's or future dollars.
- **Social Security** supports a separate claiming age and monthly benefit for each spouse. The forecast applies the household's benefits toward the spending target.
- **Federal tax estimates** use 2026 brackets and a standard or custom deduction. The estimate accounts for traditional withdrawals, taxable Social Security, and estimated long-term gains on brokerage sales. Results show after-tax cash from the planned withdrawals.

The model uses deterministic returns and proportional withdrawals. State taxes, early-withdrawal rules, and required minimum distributions are outside the current model. The app uses the 2026 rules as a scenario and requires neither an account nor a database.

## Run locally

Install **JDK 25** and **Node.js 24 with npm**. The backend includes a Maven wrapper. Run these commands in two terminals from the repository root.

**Backend**

```sh
cd retirement-planner
./mvnw spring-boot:run
```

On Windows, use `mvnw.cmd spring-boot:run`. The API listens on port 8080 by default.

**Frontend**

```sh
cd frontend
npm ci
npm run dev
```

Open the URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Select **Load example** for a synthetic savings scenario, then **Calculate forecast**. Select **Continue to retirement forecast** to carry those balances forward. Vite proxies development requests under `/api` to the backend. A production deployment needs its own routing for `/api`.

## Project structure

| Path | Contents |
| --- | --- |
| [frontend/](frontend/) | React, TypeScript, Vite, and Tailwind CSS |
| [retirement-planner/](retirement-planner/) | Java 25, Spring Boot, REST endpoints, and calculation engines |
| [docs/](docs/) | Calculation assumptions, request and response contracts, and engine usage |

## Verify changes

Run `./mvnw verify` in `retirement-planner/` to test and package the backend. Run these commands in `frontend/` after installing dependencies.

```sh
npm test
npm run build
npm run lint
npm run format:check
```

See the [calculation rules](docs/calculation-rules.md), [API documentation](docs/projections-api.md), and [computation engine guide](docs/computation-engine.md) for details. Use synthetic data for examples and tests. Keep personal workbooks, exports, credentials, and local configuration out of source control.
