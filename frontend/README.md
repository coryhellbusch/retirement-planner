# Retirement Planner frontend

The React and TypeScript client renders the savings and retirement forecasts. Vite runs the development server, Tailwind CSS supplies the utility classes, and the Java API calculates projections. See the [project README](../README.md) for requirements and setup.

## Development

```sh
npm ci
npm run dev
```

Start the backend on port 8080 before calculating a forecast. The Vite development server forwards requests under `/api` to the backend. The production assets in `dist/` require a host that serves the frontend and routes API requests to the backend.

## Code layout

- `src/App.tsx` manages savings inputs, the savings forecast, and the retirement handoff.
- `src/components/RetirementForecast.tsx` manages drawdown, Social Security, tax assumptions, and retirement results.
- `src/api/` validates responses and handles service errors.
- `src/model.ts`, `src/socialSecurity.ts`, and `src/federalTax.ts` hold frontend models, input validation, and reference data.
- `tests/` uses Node's built-in test runner for form, model, and response contract checks.

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
```
