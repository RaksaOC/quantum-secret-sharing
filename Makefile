.PHONY: install backend frontend dev test test-db typecheck db migrate data-key up down logs

# Homebrew Postgres; override with PG_BIN=/path/to/bin
PG_BIN ?= $(shell brew --prefix postgresql@16 2>/dev/null)/bin
TEST_DB ?= postgresql+psycopg://$(USER)@localhost:5432/qss_test

## --- Local (no Docker) ---
install:            ## install both apps
	cd backend && uv sync
	cd frontend && npm install

backend:            ## FastAPI on :8000 (docs at /docs)
	cd backend && uv run uvicorn app.main:app --reload --port 8000

frontend:           ## Next.js on :3200
	cd frontend && npm run dev

dev:                ## both, in one terminal
	$(MAKE) -j2 backend frontend

test:               ## backend tests (the Postgres ones are skipped)
	cd backend && uv run pytest -q

test-db:            ## backend tests, the Postgres ones included (needs `make db`)
	cd backend && QSS_TEST_DATABASE_URL=$(TEST_DB) uv run pytest -q

## --- Database ---
db:                 ## create the local databases qss and qss_test, then migrate both
	-$(PG_BIN)/createdb qss
	-$(PG_BIN)/createdb qss_test
	$(MAKE) migrate

migrate:            ## apply migrations to the database in backend/.env, and to qss_test
	cd backend && uv run alembic upgrade head
	cd backend && QSS_DATABASE_URL=$(TEST_DB) uv run alembic upgrade head

data-key:           ## print a new QSS_DATA_KEY (put it in backend/.env)
	@python3 -c "import os, base64; print(base64.b64encode(os.urandom(32)).decode())"

typecheck:
	cd frontend && npm run typecheck

## --- Docker ---
up:                 ## build and start everything in containers
	docker compose up --build -d
	@echo "Web: http://localhost:3200   API docs: http://localhost:8000/docs"

down:
	docker compose down

logs:
	docker compose logs -f
