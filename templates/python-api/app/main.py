import os
from fastapi import FastAPI

app = FastAPI(
    title=os.getenv("APP_NAME", "Python API Starter"),
    docs_url="/docs" if os.getenv("APP_ENV", "development") != "production" else None,
    redoc_url=None,
)


@app.get("/health/live", tags=["health"])
async def health_live() -> dict[str, str]:
    """Process liveness only; does not imply database or dependency health."""
    return {"status": "ok"}


@app.get("/", tags=["root"])
async def root() -> dict[str, str]:
    return {"service": app.title, "docs": "/docs"}
