# Meticuly

This prototype tracks manufacturing orders through five steps and records material consumption by lot.

## Run the assignment

With Docker running and Docker Compose 2.24.4 or later installed, run this command from the repository root. Ports 3000, 8000, and 5432 must be free.

```sh
docker compose up --build --wait
```

The command builds the app, applies database migrations, loads demo data, and waits for the app to respond. Open the [dashboard](http://localhost:3000/) when it finishes. The Docker setup includes Python, Node.js, and PostgreSQL and uses built-in settings on a fresh checkout.

## Run locally for development

Use Python 3.12 and Node.js 22 in a POSIX shell. If the full Docker stack is running, run `docker compose down` from the repository root first to free ports 3000 and 8000.

Run these commands from the repository root to start PostgreSQL on port 5432, install the backend dependencies, apply migrations, load demo data, and start Django.

```sh
docker compose up -d --wait db
python3.12 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python backend/manage.py migrate
.venv/bin/python backend/manage.py seed_demo_data
.venv/bin/python backend/manage.py runserver
```

If you override `POSTGRES_DB` or `POSTGRES_PORT` in a root `.env` file, export the same values in the Django terminal before running the commands. Compose reads the root `.env` file automatically. Django uses the shell environment.

When Django reports that it is serving at port 8000, open a second terminal at the repository root and start Next.js.

```sh
cd frontend
npm ci
npm run dev
```

Open the [dashboard](http://localhost:3000/) and verify that you can see demo orders. To stop local development, press **Ctrl+C** in both server terminals and run `docker compose down` from the repository root.

## Run tests

Start the full stack with the assignment command above. From the repository root, check for missing migrations and run the backend tests.

```sh
docker compose exec backend python manage.py makemigrations --check --dry-run
docker compose exec backend python -m pytest -q
```

For the frontend checks, use Node.js 22 and start in the repository root. Keep Docker running for the browser tests and leave ports 13000 and 18000 free for the test stack.

```sh
cd frontend
npm ci
npm run lint
npm run typecheck
npx playwright install --with-deps chromium
npm run test:e2e
```
