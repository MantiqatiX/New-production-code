# Python API Template

## Included runnable starter

This folder contains a minimal FastAPI application with:
- `GET /health/live` process liveness endpoint;
- `GET /` service information endpoint;
- OpenAPI docs enabled outside production;
- a standard-library async unit test.

## Run locally

```bash
python -m venv .venv
source .venv/bin/activate
# Windows PowerShell: .venv\\Scripts\\Activate.ps1
pip install --require-hashes -r requirements.lock
# To update dependency constraints, edit requirements.txt and regenerate requirements.lock.
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
python -m unittest discover -s tests -v
```

## Production requirements

Use a supported Python runtime and lock dependencies for deployment. Configure `APP_ENV=production` to disable interactive API docs. Add request/response schemas, authentication, server-side authorization, database migrations, rate limits, bounded external-service timeouts, structured redacted logs, graceful shutdown, integration tests and a deployment/rollback process. Do not run with `--reload` in production.
