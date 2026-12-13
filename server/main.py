"""NoteCode backend: FastAPI + SQLite.

Sirve el frontend estático y expone una API mínima para guardar y leer snippets.

    POST /api/snippets        -> crea un snippet y devuelve {"id": "..."}
    GET  /api/snippets/{id}   -> devuelve {"code", "language", "theme", "created_at"}
    GET  /{id}                -> index.html (el frontend carga el snippet)
"""

from __future__ import annotations

import os
import re
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.getenv("NOTECODE_DB", ROOT / "server" / "notecode.db"))
MAX_CODE_CHARS = 100_000
ID_RE = re.compile(r"^[A-Za-z0-9_-]{4,32}$")

Language = Literal[
    "html", "css", "javascript", "typescript", "python", "java",
    "csharp", "cpp", "php", "sql", "json", "markdown",
]
Theme = Literal["light", "vs-dark"]


class SnippetIn(BaseModel):
    code: str = Field(..., min_length=1, max_length=MAX_CODE_CHARS)
    language: Language = "html"
    theme: Theme = "light"


class SnippetOut(SnippetIn):
    created_at: str


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS snippets (
                id         TEXT PRIMARY KEY,
                code       TEXT NOT NULL,
                language   TEXT NOT NULL,
                theme      TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )


app = FastAPI(title="NoteCode API")

# Permite usar el frontend desde Live Server (VS Code) mientras el backend corre en :8000
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^http://(127\.0\.0\.1|localhost):550\d$",
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
init_db()


@app.post("/api/snippets", status_code=201)
def create_snippet(snippet: SnippetIn) -> dict:
    if not snippet.code.strip():
        raise HTTPException(422, "Code can't be empty")
    created_at = datetime.now(timezone.utc).isoformat()
    with db() as conn:
        for _ in range(5):
            snippet_id = secrets.token_urlsafe(6)  # 8 chars, URL-safe
            try:
                conn.execute(
                    "INSERT INTO snippets (id, code, language, theme, created_at) VALUES (?, ?, ?, ?, ?)",
                    (snippet_id, snippet.code, snippet.language, snippet.theme, created_at),
                )
                return {"id": snippet_id}
            except sqlite3.IntegrityError:
                continue  # colisión de id (muy improbable): reintenta
    raise HTTPException(500, "Couldn't generate a unique id")


@app.get("/api/snippets/{snippet_id}", response_model=SnippetOut)
def get_snippet(snippet_id: str) -> dict:
    if not ID_RE.match(snippet_id):
        raise HTTPException(404, "Snippet not found")
    with db() as conn:
        row = conn.execute(
            "SELECT code, language, theme, created_at FROM snippets WHERE id = ?",
            (snippet_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(404, "Snippet not found")
    return dict(row)


# ---------- Frontend estático ----------
app.mount("/css", StaticFiles(directory=ROOT / "css"), name="css")
app.mount("/js", StaticFiles(directory=ROOT / "js"), name="js")
app.mount("/resources", StaticFiles(directory=ROOT / "resources"), name="resources")

INDEX = ROOT / "index.html"


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return FileResponse(ROOT / "resources" / "favicon.ico")


@app.get("/", include_in_schema=False)
@app.get("/{snippet_id}", include_in_schema=False)
def index(snippet_id: str | None = None):
    # Cualquier /<id> devuelve el frontend; el JS se encarga de pedir el snippet.
    return FileResponse(INDEX)
