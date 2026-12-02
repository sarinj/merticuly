# Meticuly MES

Meticuly MES tracks personalized implant orders across five manufacturing stages. Operators reserve physical stock at printing, sterilization, and packaging, reconcile actual consumption when those steps finish, and record quality holds, rework, and UDI dispatch against the same order.

## Run with Docker

Install Docker with Compose, then run this command from the project root.

```sh
docker compose up --build
```

Open [Meticuly MES](http://localhost:3000). The API is served at [localhost:8000/api/v1](http://localhost:8000/api/v1/dashboard/summary/). The backend applies migrations and installs the 12-order demo snapshot during startup. The PostgreSQL volume persists activity across restarts. Running the seed again preserves that activity. Upgrading an existing database preserves its physical balances and material ledger. A fresh database starts with the new four-pool demo balances.

To preview the new seed alongside an existing Docker database, create a separate database once and point Compose at it.

```sh
docker compose exec -T db createdb -U meticuly meticuly_material_demo
POSTGRES_DB=meticuly_material_demo docker compose up -d --build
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
2. Open a queued order from the pipeline or directory. Select an available station and enter an operator ID such as `OP-ENG-04`.
3. Open the order again, enter actual consumption when applicable, and confirm to record operator verification. Steps 1–4 queue the next step. Step 5 generates a UDI and dispatches the order.
4. Open `ORD-2026-081` to see a seeded quality hold. Resume at the same station or send the order to an earlier step for a new attempt.
5. On **Resource & Inventory**, replenish titanium to clear the stock deficit on `ORD-2026-083`. A printer slot must also open before the step can start. Use the consumption ledger to find the corresponding order, lot, station, or operator.

## Architecture

Next.js Server Components fetch initial data with native `fetch` and hydrate a request-scoped TanStack Query cache. Browser queries and mutations use Axios. Successful mutations invalidate MES queries across the views. TanStack Table renders the grids, and React Hook Form and Zod validate action forms.

The four pools hold titanium powder, PEEK filament, autoclave sterile packs, and sterile UDI kits. The material breakdown shows each pool in its own unit.

Django REST Framework validates requests. Django ORM transactions lock the order, relevant step and station, and resource rows before making state changes. PostgreSQL constraints enforce pool balances, unique attempts, and station occupancy. The API appends consumption and audit records as part of the same transactions. Rework releases the held step's reservation while retaining all posted consumption.

This is an assignment prototype for anonymized, synthetic data. Operator IDs are entered as attribution, and there is no login or role-based authorization.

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
