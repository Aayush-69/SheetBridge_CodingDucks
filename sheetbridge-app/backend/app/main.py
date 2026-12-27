from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api import crm, imports, integrations, system, templates
from app.core.config import ALLOWED_ORIGINS, DIST_DIR
from app.core.db import init_db


def create_app() -> FastAPI:
    init_db()

    application = FastAPI(title="SheetBridge API", version="2.0.0")

    application.add_middleware(
        CORSMiddleware,
        allow_origins=ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(system.router)
    application.include_router(templates.router)
    application.include_router(imports.router)
    application.include_router(crm.router)
    application.include_router(integrations.router)

    if DIST_DIR.is_dir():
        assets_dir = DIST_DIR / "assets"
        if assets_dir.is_dir():
            application.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @application.get("/{full_path:path}")
        def serve_spa(full_path: str):
            # Never swallow unknown API paths
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found")
            if full_path:
                candidate = (DIST_DIR / full_path).resolve()
                # Path traversal guard: only serve files strictly inside DIST_DIR
                if candidate.is_relative_to(DIST_DIR) and candidate.is_file():
                    return FileResponse(str(candidate))
            return FileResponse(str(DIST_DIR / "index.html"))

    return application


app = create_app()
