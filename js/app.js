(() => {
  "use strict";

  const MONACO_BASE = "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min";
  // Si la página se abre con Live Server (puerto 5500/5501) o como archivo,
  // la API vive en el backend FastAPI (puerto 8000). Si la sirve FastAPI, es el mismo origen.
  const BACKEND = "http://127.0.0.1:8000";
  const IS_STATIC = window.location.protocol === "file:" || /^550\d$/.test(window.location.port);
  const API = `${IS_STATIC ? BACKEND : ""}/api/snippets`;
  const BACKEND_DOWN_MSG = "Backend not running. Start it with iniciar.bat (port 8000).";

  const DEFAULT_CODE = `<html>
  <head>
    <title>HTML Sample</title>
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <style type="text/css">
      h1 {
        color: #CCA3A3;
      }
    </style>
    <script type="text/javascript">
      alert("I am a sample..., visit devChallenges.io for more projects");
    </script>
  </head>
  <body>
    <h1>Heading No.1</h1>
    <input disabled type="button" value="Click me" />
  </body>
</html>`;

  const $ = (id) => document.getElementById(id);
  const card = $("card");
  const editorEl = $("editor");
  const statusEl = $("editorStatus");
  const languageSel = $("language");
  const themeSel = $("theme");
  const shareBtn = $("shareBtn");
  const shareLink = $("shareLink");
  const shareLinkText = $("shareLinkText");
  const toast = $("toast");

  let editor = null;
  // Snapshot of what is currently saved (or loaded). Share is enabled only when it differs.
  let saved = null;
  let currentUrl = null;

  // ---------- Helpers ----------
  let toastTimer;
  function showToast(msg, isError = false) {
    clearTimeout(toastTimer);
    toast.textContent = msg;
    toast.classList.toggle("toast--error", isError);
    toast.classList.add("toast--show");
    toastTimer = setTimeout(() => toast.classList.remove("toast--show"), isError ? 5000 : 2600);
  }

  const ID_RE = /^[A-Za-z0-9_-]{4,32}$/;

  function getIdFromPath() {
    // FastAPI: /<id>   |   Live Server: index.html?id=<id>
    const fromQuery = new URLSearchParams(window.location.search).get("id");
    if (fromQuery && ID_RE.test(fromQuery)) return fromQuery;
    if (IS_STATIC) return null;
    const id = window.location.pathname.replace(/^\/+|\/+$/g, "");
    return ID_RE.test(id) ? id : null;
  }

  function buildShareUrl(id) {
    if (IS_STATIC) return `${window.location.origin}${window.location.pathname}?id=${id}`;
    return `${window.location.origin}/${id}`;
  }

  function homeUrl() {
    return IS_STATIC ? window.location.pathname : "/";
  }

  function friendlyError(err) {
    // fetch lanza TypeError cuando no hay servidor escuchando
    return err instanceof TypeError ? BACKEND_DOWN_MSG : err.message;
  }

  function currentState() {
    return {
      code: editor ? editor.getValue() : "",
      language: languageSel.value,
      theme: themeSel.value,
    };
  }

  function isDirty() {
    if (!saved) return true;
    const s = currentState();
    return s.code !== saved.code || s.language !== saved.language || s.theme !== saved.theme;
  }

  function refreshShareButton() {
    shareBtn.disabled = !editor || !isDirty() || !editor.getValue().trim();
  }

  function shortUrl(url) {
    const u = new URL(url);
    const id = u.searchParams.get("id") || u.pathname.replace(/^\//, "");
    return `.../${id}`;
  }

  function showLink(url) {
    currentUrl = url;
    shareLinkText.textContent = shortUrl(url);
    shareLink.title = `Copy ${url}`;
    shareLink.hidden = false;
  }

  function hideLink() {
    shareLink.hidden = true;
    currentUrl = null;
  }

  function applyTheme(theme) {
    card.classList.toggle("card--dark", theme === "vs-dark");
    if (window.monaco) monaco.editor.setTheme(theme === "vs-dark" ? "vs-dark" : "vs");
  }

  function applyLanguage(lang) {
    if (window.monaco && editor) monaco.editor.setModelLanguage(editor.getModel(), lang);
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback for http / older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    }
  }

  // ---------- API ----------
  async function fetchSnippet(id) {
    const res = await fetch(`${API}/${encodeURIComponent(id)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Error ${res.status}`);
    return res.json();
  }

  async function createSnippet(data) {
    const res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      let detail = `Error ${res.status}`;
      try {
        const body = await res.json();
        if (typeof body.detail === "string") detail = body.detail;
      } catch { /* ignore */ }
      throw new Error(detail);
    }
    return res.json();
  }

  // ---------- Share ----------
  async function share() {
    if (shareBtn.disabled) return;
    shareBtn.disabled = true;
    const label = shareBtn.querySelector("span");
    label.textContent = "Sharing…";

    const data = currentState();
    const request = createSnippet(data).then(({ id }) => ({ id, url: buildShareUrl(id) }));

    // El navegador solo permite copiar durante el clic. Con ClipboardItem la copia se
    // pide YA (dentro del clic) y se completa cuando llega la URL del servidor.
    let copyPromise = null;
    if (navigator.clipboard && window.ClipboardItem) {
      try {
        const blob = request.then(({ url }) => new Blob([url], { type: "text/plain" }));
        copyPromise = navigator.clipboard
          .write([new ClipboardItem({ "text/plain": blob })])
          .then(() => true, () => false);
      } catch {
        copyPromise = null;
      }
    }

    try {
      const { id, url } = await request;
      history.pushState({ id }, "", url);
      saved = data;
      showLink(url);
      let copied = copyPromise ? await copyPromise : false;
      if (!copied) copied = await copyToClipboard(url);
      showToast(copied ? "Link copied to clipboard!" : "Shared! Click the link to copy it.");
    } catch (err) {
      showToast(`Couldn't share: ${friendlyError(err)}`, true);
    } finally {
      label.textContent = "Share";
      refreshShareButton();
    }
  }

  // ---------- Load ----------
  async function loadInitial() {
    const id = getIdFromPath();
    if (!id) return { code: DEFAULT_CODE, language: "html", theme: "light", id: null };
    try {
      const snippet = await fetchSnippet(id);
      if (snippet) return { ...snippet, id };
      showToast("Snippet not found. Starting a new one.", true);
    } catch (err) {
      showToast(`Couldn't load snippet: ${friendlyError(err)}`, true);
    }
    history.replaceState(null, "", homeUrl());
    return { code: DEFAULT_CODE, language: "html", theme: "light", id: null };
  }

  function initEditor(initial) {
    require.config({ paths: { vs: `${MONACO_BASE}/vs` } });
    // Workers from a CDN need a same-origin proxy script
    window.MonacoEnvironment = {
      getWorkerUrl() {
        const src = `self.MonacoEnvironment = { baseUrl: '${MONACO_BASE}/' };
importScripts('${MONACO_BASE}/vs/base/worker/workerMain.js');`;
        return `data:text/javascript;charset=utf-8,${encodeURIComponent(src)}`;
      },
    };

    require(["vs/editor/editor.main"], () => {
      statusEl.remove();
      editorEl.removeAttribute("aria-busy");

      languageSel.value = initial.language;
      themeSel.value = initial.theme;
      applyTheme(initial.theme);

      editor = monaco.editor.create(editorEl, {
        value: initial.code,
        language: initial.language,
        theme: initial.theme === "vs-dark" ? "vs-dark" : "vs",
        automaticLayout: true,
        fontSize: 14,
        lineHeight: 18,
        scrollBeyondLastLine: false,
        minimap: { enabled: window.innerWidth > 640 },
        renderLineHighlight: "line",
        tabSize: 2,
        padding: { top: 4 },
        showFoldingControls: "always",
        overviewRulerLanes: 0,
        overviewRulerBorder: false,
        hideCursorInOverviewRuler: true,
        scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
      });

      if (initial.id) {
        saved = { code: initial.code, language: initial.language, theme: initial.theme };
        showLink(buildShareUrl(initial.id));
      }

      // Minimapa solo en pantallas > 640px (como en la referencia)
      const mq = window.matchMedia("(min-width: 641px)");
      const syncMinimap = () => editor.updateOptions({ minimap: { enabled: mq.matches } });
      mq.addEventListener("change", syncMinimap);

      editor.onDidChangeModelContent(() => {
        if (isDirty()) hideLink();
        refreshShareButton();
      });
      refreshShareButton();
      // Cursor al final del código, como en el diseño (línea 18, después de </html>)
      const model = editor.getModel();
      const lastLine = model.getLineCount();
      editor.setPosition({ lineNumber: lastLine, column: model.getLineMaxColumn(lastLine) });
      editor.focus();
    }, (err) => {
      statusEl.textContent = "Couldn't load the editor. Check your connection and reload.";
      console.error(err);
    });
  }

  // ---------- Events ----------
  languageSel.addEventListener("change", () => {
    applyLanguage(languageSel.value);
    if (isDirty()) hideLink();
    refreshShareButton();
  });

  themeSel.addEventListener("change", () => {
    applyTheme(themeSel.value);
    if (isDirty()) hideLink();
    refreshShareButton();
  });

  shareBtn.addEventListener("click", share);

  shareLink.addEventListener("click", async () => {
    if (!currentUrl) return;
    const ok = await copyToClipboard(currentUrl);
    showToast(ok ? "Link copied to clipboard!" : "Couldn't copy the link", !ok);
  });

  // Ctrl/Cmd + S shares the snippet
  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      share();
    }
  });

  // Back/forward between shared snippets
  window.addEventListener("popstate", () => window.location.reload());

  loadInitial().then(initEditor);
})();
