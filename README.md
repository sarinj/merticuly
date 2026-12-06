# Meticuly MES

Meticuly MES tracks personalized implant orders across five manufacturing stages. Operators reserve physical stock at printing, sterilization, and packaging, reconcile actual consumption when those steps finish, and record quality holds, rework, and UDI dispatch against the same order.

## Run with Docker

Install Docker with Compose, then run this command from the project root.

```sh
docker compose up --build
```

Read the [one-page assignment summary](SUMMARY_ONE_PAGER.md) for the operating rules, design decisions, and user manual.

Open [Meticuly MES](http://localhost:3000). The API is served at [localhost:8000/api/v1](http://localhost:8000/api/v1/dashboard/summary/). The backend applies migrations and installs the 12-order demo snapshot during startup. The PostgreSQL volume persists activity across restarts. Running the seed again preserves that activity. A fresh database includes two titanium lots, a historical split deduction on `ORD-2026-074`, a titanium receipt, and a cycle-count adjustment. The resulting titanium pool has 45g unreserved.

To start with a clean demo alongside an existing Docker database, create a separate database once and point Compose at it. Set `POSTGRES_DB` in the repository's local `.env` file to keep using that database on subsequent starts.

```sh
docker compose exec -T db createdb -U meticuly meticuly_clean_demo
POSTGRES_DB=meticuly_clean_demo docker compose up -d --no-deps --build backend frontend
```

## Run services locally

Use Python 3.12+, Node.js 22, and PostgreSQL 16. The commands below start PostgreSQL in Docker and run Django and Next.js directly.

```sh
docker compose up -d db
python3.12 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
cd backend
../.venv/bin/python manage.py migrate
../.venv/bin/python manage.py seed_demo_data
../.venv/bin/python manage.py runserver
```

In a second terminal, start the frontend.

```sh
cd frontend
npm ci
npm run dev
```

Django reads `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, and `POSTGRES_PORT`. The defaults match Compose. Next.js uses `INTERNAL_API_URL` for server requests and `NEXT_PUBLIC_API_URL` for browser requests. Both default to `http://localhost:8000/api/v1/` during local development. Set the public URL before building. Update Django's `CORS_ALLOWED_ORIGINS` when serving the frontend from a different origin.

## API documentation

Use [Swagger UI](http://localhost:8000/api/docs/) to inspect requests and responses or try endpoints against the running API. Download the [OpenAPI schema](http://localhost:8000/api/schema/) for use in other tools.

Order details include `current_execution.id`. Send it as `execution_id` with a step action so a stale form cannot change a restarted attempt. The return-to-queue endpoint requires this ID, a reason, and an explicit `work_not_started: true` confirmation. If another terminal has changed the attempt, the API returns HTTP 409.

The dashboard counts an urgent surgery case once per hospital when an active order is due today or tomorrow in the shop’s Bangkok time zone. A stock lock means a queued order lacks enough material to start its current step. The dispatch card reports recorded QC inspection sign-offs.

The dashboard API also exposes `udi_generated_count` for dispatched orders with a generated identifier. Existing v1 clients can read the same count through the deprecated `udi_verified_count` alias.

## Use the demo

1. Open **New Manufacturing Order** and enter a synthetic case reference, hospital code, implant category, due date, and priority. Review the estimate and submit. The drawer opens with the new order ID and its first step.
2. Choose your operator in the sidebar. In a queued order, select an available station and start work. If you started the wrong order, choose **Return to queue**, enter a reason, and confirm that work on this step has not begun. The order keeps its place in the same step’s queue. The station and reserved lots become available again, and the timeline records both the start and the return.
3. Enter the actual quantity from each lot used. Choose **Add Lot** to split consumption. Steps 1–4 queue the next step. At step 5, confirming consumption of at least one whole UDI kit generates the identifier and dispatches the order.
4. Open `ORD-2026-081` and choose **Resume Current Step** or **Send Back to Rework**. Sign with the local demo QA username `OP-QA-01` and password `demo-qa-release`. The timeline records the reviewer who authorized the decision.
5. To see a split deduction, receive 3 g of titanium into a new lot, complete printing on `ORD-2026-084` using its reserved amount, then start and complete printing on `ORD-2026-083`. Search the **Stock Movement Ledger** for that order. Its two printing entries account for 45 g and 3 g.

Open **Settings** to edit an implant’s five-step recipe, assign stations to steps, or change material pool thresholds. **Save Recipe** publishes the complete recipe for future orders. Each order keeps the recipe and implant name recorded at intake. Rows marked **On Step Start** reserve stock when work begins. Rows marked **On Step Complete** draw from available lots when the operator confirms actual usage. Both timings post actual consumption at completion. The final step requires a UDI kit for dispatch.

The [hands-on practice guide](INTERVIEW_PRACTICE.md) walks through these cases in a separate demo database. Fresh seeds use non-overlapping station schedules. Existing installations preserve their recorded history.

## Architecture

Next.js Server Components fetch initial data with native `fetch` and hydrate a request-scoped TanStack Query cache. Browser queries and mutations use Axios. Successful mutations invalidate MES queries across the views. TanStack Table renders the grids, and React Hook Form and Zod validate action forms.

The demo includes pools for titanium powder, PEEK filament, autoclave sterile packs, and sterile UDI kits. The material breakdown expands each pool into its individual lots. Each lot has its own consumed, reserved, and available quantities.

The backend separates business rules from Django and DRF. Within `backend/src/`, `domain/` owns stock and order rules, `application/` runs write workflows through transaction interfaces, and `adapters/` handles HTTP, OpenAPI, and PostgreSQL. `bootstrap.py` connects the application to Django. The demo seed calls the same write workflows as the API. Read adapters handle filtering, pagination, and aggregation directly in PostgreSQL.

The `src.models` package groups Django models into production, orders, inventory, and operators. Django registers the app under the `manufacturing` label for compatibility with the existing tables and migrations.

The Django write adapters acquire locks on the order, current step, and execution before station and inventory locks. Inventory operations acquire the pool lock before its lot locks. Starting a step reserves the oldest available lots for its start-timed materials. Completion writes per-lot deductions, execution and order state, and audit events in one transaction. Rework releases the held step's reservation and retains posted consumption.

The interface uses synthetic case references. Visible order, production and inventory views poll every ten seconds so a second operator can see changes on another terminal. The sidebar selects the demo operator for ordinary manufacturing and inventory actions. Hold release uses Django authentication and the `manufacturing.release_quality_hold` permission. The API obtains the signatory from the authenticated account. Use the demo credentials on localhost and HTTPS for any remote sign-off. To set the demo password on first seed, set `DEMO_QA_PASSWORD` before starting. For an existing account use `docker compose exec backend python manage.py changepassword OP-QA-01`.

## Verify

Backend tests live in `backend/test/` and mirror the source layout. For example, the inventory domain tests for `src/domain/inventory.py` are in `test/domain/test_inventory.py`.

```sh
cd backend
../.venv/bin/pytest -q
cd ../frontend
npm run lint
npm run typecheck
npm run build
```

Run the backend tests against PostgreSQL because they exercise row locks. The database role needs permission to create a test database.

Run the browser suite from `frontend/` with Docker Compose 2.24.4+ and ports 13000 and 18000 available.

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

The browser runner builds the application, seeds its own database, and removes its Compose project after the run. GitHub Actions runs the PostgreSQL suite, migration check, frontend lint and type checks, production build, and browser tests on pushes and pull requests.

## AI tool use

OpenAI Codex implemented the prototype and exercised it in a browser. Review exposed a zero-kit dispatch and a stock warning that persisted after a receipt on another terminal. Both scenarios are covered by the verification workflow. The Figma Rust MCP provided the visual references and shared interface icons.
