<h1 align="center">NoteCode – Code Sharing App | devChallenges</h1>

<div align="center">
   Solution for the <a href="https://devchallenges.io/challenge/code-shraing-app-note-code" target="_blank">Code Sharing</a> challenge from <a href="http://devchallenges.io" target="_blank">devChallenges.io</a>.
</div>

<div align="center">
  <h3>
    <a href="https://notecode-two.vercel.app">Demo</a>
    <span> | </span>
    <a href="https://github.com/fnvalena/notecode">Solution</a>
    <span> | </span>
    <a href="https://devchallenges.io/challenge/code-shraing-app-note-code">Challenge</a>
  </h3>
</div>

![screenshot](./thumbnail.jpg)

## Overview

NoteCode lets you write code in a full editor (Monaco, the editor behind VS Code), pick a language and a theme, and share it through a unique URL. Anyone who opens that URL gets the same code, language and theme.

## Features

- Monaco editor with syntax highlighting, folding and minimap (minimap hidden on ≤ 640px)
- Default HTML sample, 12 selectable languages and Light / Dark themes
- **Share** saves the snippet in the backend, generates a unique id and updates the URL to `/<id>`
- The link is copied to the clipboard and shown next to the button (click it to copy again)
- **Share** stays disabled after sharing until the code, language or theme changes
- Opening `/<id>` loads the saved snippet; unknown ids fall back to a new snippet
- `Ctrl/Cmd + S` shortcut to share
- Responsive layout matching the 1280 / 1024 / 640 / 412 px designs

## Built with

- HTML, CSS, vanilla JavaScript
- [Monaco Editor](https://microsoft.github.io/monaco-editor/) (via cdnjs)
- [FastAPI](https://fastapi.tiangolo.com/)
- SQLite locally, Postgres ([Neon](https://neon.tech)) in production
- Deployed on [Vercel](https://vercel.com)

## Project structure

```
index.html          # frontend
css/styles.css
js/app.js
resources/          # challenge assets
server/main.py      # FastAPI API + static file server
requirements.txt
```

## API

| Method | Endpoint              | Description                                   |
| ------ | --------------------- | --------------------------------------------- |
| POST   | `/api/snippets`       | Body `{code, language, theme}` → `{id}`       |
| GET    | `/api/snippets/{id}`  | Returns `{code, language, theme, created_at}` |
| GET    | `/{id}`               | Serves the frontend, which loads the snippet  |

## Run locally

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
uvicorn server.main:app --reload
```

Or just double-click `iniciar.bat` on Windows. Open http://127.0.0.1:8000. The database is created automatically at `server/notecode.db` (change it with the `NOTECODE_DB` env var).

> Opening `index.html` directly (or with Live Server) shows the UI, but sharing needs the backend running.

## Deploy (Vercel + Neon)

1. Import the repo in Vercel. `pyproject.toml` points Vercel to `server.main:app`.
2. In the project, open **Storage → Neon → Create** and connect it. This adds the `DATABASE_URL` env var.
3. Redeploy. Check `/api/health`: it should answer `{"db": "postgres"}`.

Without `DATABASE_URL` the app falls back to SQLite, which is fine locally but not persistent on Vercel.

## Contact

- GitHub [@fnvalena](https://github.com/fnvalena)

## Acknowledgements

- [devChallenges.io](https://devchallenges.io) for the design and assets
