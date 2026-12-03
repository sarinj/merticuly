# Meticuly MES

Meticuly MES tracks personalized implant orders across five manufacturing stages. Operators reserve physical stock at printing, sterilization, and packaging, reconcile actual consumption when those steps finish, and record quality holds, rework, and UDI dispatch against the same order.

## Run with Docker

Install Docker with Compose, then run this command from the project root.

```sh
docker compose up --build
```

Open [Meticuly MES](http://localhost:3000). The API is served at [localhost:8000/api/v1](http://localhost:8000/api/v1/dashboard/summary/). The backend applies migrations and installs the 12-order demo snapshot during startup. The PostgreSQL volume persists activity across restarts. Running the seed again preserves that activity. Upgrading an existing database preserves its physical balances and material ledger. A fresh database includes two titanium lots and one lot for each other material. The lot migration checks legacy receipt and deduction balances before carrying them forward. If a legacy lot cannot reconcile, the migration reports the affected material so its records can be reviewed.

To preview the new seed alongside an existing Docker database, create a separate database once and point Compose at it.

```sh
docker compose exec -T db createdb -U meticuly meticuly_lots_demo
POSTGRES_DB=meticuly_lots_demo docker compose up -d --build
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

## Use the demo

1. Open **New Manufacturing Order** and enter an anonymized case reference, hospital code, implant category, due date, and priority. Review the estimated allocation for all five steps before submitting.
2. Open a queued order from the pipeline or directory. Choose your operator from the sidebar, select an available station, and start work.
3. Open the order again, select each lot you used, and enter the quantity from each. Choose **Split Across Second Lot** to add a lot. Confirm to deduct stock and record operator verification. Steps 1–4 queue the next step. Step 5 generates a UDI and dispatches the order.
4. Open `ORD-2026-081` to see a seeded quality hold. Resume at the same station or send the order to an earlier step for a new attempt.
5. On **Resource & Inventory**, replenish titanium to clear the stock deficit on `ORD-2026-083`. A printer slot must also open before the step can start. Use **Adjust Stock** to record a lot count correction. Search the **Stock Movement Ledger** for consumption, receiving, and adjustments by order, lot, or operator.

## Architecture

Next.js Server Components fetch initial data with native `fetch` and hydrate a request-scoped TanStack Query cache. Browser queries and mutations use Axios. Successful mutations invalidate MES queries across the views. TanStack Table renders the grids, and React Hook Form and Zod validate action forms.

The four pools hold titanium powder, PEEK filament, autoclave sterile packs, and sterile UDI kits. The material breakdown expands each pool into its individual lots. Each lot has its own consumed, reserved, and available quantities.

Django REST Framework validates requests. Django ORM transactions lock the order, relevant step and station, and resource and lot rows before making state changes. The step reserves the oldest available lots first. Completion records a separate ledger entry for every lot used and releases any unused reservation. PostgreSQL constraints enforce pool balances, unique attempts, and station occupancy. The API appends consumption and audit records as part of the same transactions. Rework releases the held step's reservation while retaining all posted consumption.

This is an assignment prototype for anonymized, synthetic data. The sidebar starts with the seeded demo operator, Somchai Charoen. Switching operator applies to subsequent actions in the current browser tab. The API records the selected user on audit and stock movements. Authentication and role-based authorization are outside the prototype scope.

## Verify

```sh
cd backend
../.venv/bin/pytest -q
cd ../frontend
npm run typecheck
npm run build
```

Run the backend tests against PostgreSQL because they exercise row locks. The database role needs permission to create a test database.

## AI tool use

OpenAI Codex implemented and verified the prototype from the supplied specification. The Figma Rust MCP provided the six visual references and the exported shared navigation and utility icons.
