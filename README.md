# Meticuly MES

## Run with Docker

From the repository root, start the app and its seeded PostgreSQL database.

```sh
docker compose up --build
```

Open the [app](http://localhost:3000), [API docs](http://localhost:8000/api/docs/).

## Run locally for development

Use Python 3.12 and Node.js 22. From the repository root, start PostgreSQL 16 with Docker and run Django locally.

```sh
docker compose up -d --wait db
python3.12 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/python backend/manage.py migrate
.venv/bin/python backend/manage.py seed_demo_data
.venv/bin/python backend/manage.py runserver
```

In a second terminal, start the frontend from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

## Run tests

With the Docker app running, check migrations and run the backend tests from the repository root.

```sh
docker compose exec backend python manage.py makemigrations --check --dry-run
docker compose exec backend python -m pytest -q
```

For frontend checks and browser tests, use Node.js 22 and Docker Compose 2.24.4 or later. The browser suite builds the app and starts its own stack on ports 13000 and 18000.

```sh
cd frontend
npm ci
npm run lint
npm run typecheck
npx playwright install --with-deps chromium
npm run test:e2e
```
