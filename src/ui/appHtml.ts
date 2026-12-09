import { CLIENT_TOKEN_PARAM, DEFAULT_CYBER_DREAM_URL, MAX_DREAMS_PER_DAY } from "../config.ts";
import { UI_STRINGS, type UiLang } from "./i18n.ts";

/**
 * Escape a value that lands inside an HTML attribute in the template below.
 * The client-side `escapeHtml` is only available inside the served page script.
 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Self-contained Voight-Kampff Cyberpunk Dream Journal UI served by the local
 * Bun service. Uses strictly relative `api/...` paths so it works identically
 * on `127.0.0.1:<port>` (desktop) and `/_magpie/service/<token>/` (magpie web).
 *
 * All copy comes from `./i18n.ts`; the language is decided by the host (magpie's
 * own language setting), so the page ships no language switch of its own.
 *
 * `archiveUrl` is the configured ELECTRIC SHEEP deployment (root = its home
 * page); it powers the "leave the sidebar" links instead of a hard-coded host.
 */
export function renderAppHtml(
  lang: UiLang = "zh",
  archiveUrl: string = DEFAULT_CYBER_DREAM_URL,
  clientToken = "",
): string {
  const t = UI_STRINGS[lang];
  const homeUrl = escapeAttr(archiveUrl.replace(/\/+$/, "") || DEFAULT_CYBER_DREAM_URL);
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ELECTRIC SHEEP // Cyber Dream</title>
  <style>
    :root {
      --bg: #07090d;
      --panel: #0e131b;
      --panel-2: #141b26;
      --line: rgba(148, 163, 184, 0.16);
      --fg: #e2e8f0;
      --muted: #8b9bb4;
      --accent: #38f2a6;
      --accent-soft: rgba(56, 242, 166, 0.14);
      --amber: #f5a623;
      --danger: #f87171;
      --toast-bg: rgba(14, 19, 27, 0.92);
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    }
    html[data-theme="light"] {
      --bg: #f4f6f8;
      --panel: #ffffff;
      --panel-2: #eef2f6;
      --line: rgba(15, 23, 42, 0.12);
      --fg: #0f172a;
      --muted: #526075;
      --accent: #0f9d68;
      --accent-soft: rgba(15, 157, 104, 0.12);
      --amber: #b45309;
      --danger: #dc2626;
      --toast-bg: rgba(255, 255, 255, 0.94);
    }
    * { box-sizing: border-box; }
    /* Reserve the vertical scrollbar track permanently, so a tab that grows
       tall enough to scroll never steals width from the layout (no reflow,
       no horizontal jiggle). The track is themed below so it stays discreet. */
    html {
      overflow-y: scroll;
      overflow-x: hidden;
      scrollbar-gutter: stable;
      scrollbar-color: rgba(148, 163, 184, 0.34) transparent;
      scrollbar-width: thin;
    }
    ::-webkit-scrollbar { width: 10px; height: 10px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb {
      background-color: rgba(148, 163, 184, 0.34);
      border-radius: 999px;
      border: 2px solid transparent;
      background-clip: padding-box;
    }
    ::-webkit-scrollbar-thumb:hover { background-color: rgba(148, 163, 184, 0.55); }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--fg);
      font-family: var(--sans);
      font-size: 13px;
      line-height: 1.5;
    }
    .wrap {
      max-width: 1120px;
      margin: 0 auto;
      padding: 18px 20px 40px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 14px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 16px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 12px var(--accent);
    }
    .brand h1 {
      margin: 0;
      font-family: var(--mono);
      font-size: 14px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }
    .brand small {
      display: block;
      font-size: 11px;
      color: var(--muted);
      font-family: var(--mono);
    }
    .tabs {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .nav {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }
    .nav-sep {
      width: 1px;
      height: 18px;
      background: var(--line);
    }
    /* Outbound links (ELECTRIC SHEEP homepage): a way out of the sidebar, never
       a view. Kept un-pilled and monospace so they never read as a 4th tab. */
    .link-out {
      display: inline-flex;
      align-items: center;
      font-family: var(--mono);
      font-size: 10.5px;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--muted);
      text-decoration: none;
      padding: 6px 8px;
      border-radius: 6px;
      transition: color .15s, background .15s;
    }
    .link-out::after {
      content: "↗";
      margin-left: 4px;
      opacity: 0.8;
    }
    .link-out:hover {
      color: var(--accent);
      background: var(--accent-soft);
    }
    a.btn,
    .brand-link {
      text-decoration: none;
      color: inherit;
    }
    .brand-link:hover h1 {
      color: var(--accent);
    }
    /* Narrow sidebar: the tabs take the first row, so the divider would dangle
       at the end of it. Drop it and right-align the exit link instead. */
    @media (max-width: 430px) {
      .nav-sep { display: none; }
      .nav .link-out { margin-left: auto; }
    }
    button, input, select {
      font: inherit;
      color: inherit;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 7px;
      border: 1px solid var(--line);
      background: var(--panel);
      cursor: pointer;
      transition: border-color .15s, background .15s;
    }
    .btn:hover:not(:disabled) {
      border-color: var(--accent);
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .btn-primary {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }
    /* The button reports a save itself; keep it from greying out with :disabled. */
    .btn.saved,
    .btn.saved:disabled {
      opacity: 1;
      cursor: default;
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
    }
    .btn-danger {
      color: var(--danger);
    }
    .btn.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
    }
    .telemetry {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .stat {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 9px;
      padding: 10px 12px;
    }
    .stat-label {
      font-family: var(--mono);
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
    }
    .stat-val {
      margin-top: 4px;
      font-family: var(--mono);
      font-size: 15px;
      font-weight: 600;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 14px;
    }
    .toolbar-left, .toolbar-right {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .pager {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .pager-bottom {
      display: flex;
      justify-content: center;
      margin-top: 16px;
    }
    .page-label {
      min-width: 58px;
      text-align: center;
      font-family: var(--mono);
      font-size: 11px;
      letter-spacing: 0.08em;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .reload-icon {
      display: inline-block;
    }
    .btn.is-loading .reload-icon {
      animation: spin 0.9s linear infinite;
    }
    /* Receipts float above the page and take no row of it: showing one moves
       nothing. A click or the timeout takes it away again. */
    .toast {
      position: fixed;
      left: 50%;
      bottom: 24px;
      z-index: 60;
      max-width: min(560px, calc(100% - 32px));
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid var(--line);
      background: var(--toast-bg);
      -webkit-backdrop-filter: blur(8px);
      backdrop-filter: blur(8px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.5;
      color: var(--fg);
      cursor: pointer;
      opacity: 0;
      visibility: hidden;
      transform: translate(-50%, 6px);
      transition: opacity 140ms cubic-bezier(.2, .8, .2, 1),
        transform 140ms cubic-bezier(.2, .8, .2, 1), visibility 0s 140ms;
    }
    .toast.show {
      opacity: 1;
      visibility: visible;
      transform: translate(-50%, 0);
      transition-delay: 0s;
    }
    .toast.error {
      border-color: rgba(248, 113, 113, 0.55);
      color: var(--danger);
    }
    .toast.ok {
      border-color: rgba(56, 242, 166, 0.5);
      color: var(--accent);
    }
    /* A failed save stays where it happened: a hairline, no fill, no overlay. */
    .field-error {
      margin-top: 10px;
      padding-left: 8px;
      border-left: 2px solid var(--danger);
      font-family: var(--mono);
      font-size: 12px;
      line-height: 1.5;
      color: var(--danger);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 14px;
      transition: opacity 150ms cubic-bezier(.2, .8, .2, 1);
    }
    .grid.is-loading {
      opacity: 0.55;
      pointer-events: none;
    }
    .card {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .img-wrap {
      position: relative;
      aspect-ratio: 4 / 3;
      background: #04060a;
      overflow: hidden;
    }
    .img-wrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    /* Clicking the plate opens the public specimen page in a new tab. */
    .img-link {
      display: block;
      width: 100%;
      height: 100%;
    }
    .img-link:hover img,
    .img-link:focus-visible img {
      filter: brightness(1.07);
    }
    /* The plate opens its details in place. A page inside magpie web's frame
       is sandboxed with allow-scripts only, so no link in it can open a tab at
       all — the details come to the reader instead of the reader leaving. */
    button.img-link {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      color: inherit;
      cursor: zoom-in;
    }
    .sheet {
      position: fixed;
      inset: 0;
      z-index: 40;
      display: grid;
      place-items: center;
      padding: 14px;
      background: rgba(4, 6, 10, 0.78);
      backdrop-filter: blur(2px);
    }
    .sheet-card {
      width: min(460px, 100%);
      max-height: calc(100vh - 28px);
      overflow: auto;
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 12px;
      display: flex;
      flex-direction: column;
    }
    .sheet-card > img {
      display: block;
      width: 100%;
      height: auto;
      background: #04060a;
    }
    .sheet-body {
      padding: 12px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .sheet-facts {
      display: flex;
      flex-direction: column;
      gap: 3px;
      font-family: var(--mono);
      font-size: 11px;
    }
    .sheet-fact {
      display: grid;
      grid-template-columns: 84px 1fr;
      gap: 8px;
    }
    .sheet-fact > span:first-child { color: var(--muted); }
    .sheet-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 2px;
    }
    .sheet-close {
      border: 1px solid var(--line);
      background: none;
      color: var(--muted);
      border-radius: 8px;
      padding: 4px 9px;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .sheet-close:hover { color: var(--fg); border-color: var(--muted); }
    .badge-row {
      position: absolute;
      top: 8px;
      left: 8px;
      right: 8px;
      display: flex;
      justify-content: space-between;
      gap: 6px;
      pointer-events: none;
    }
    .badge {
      font-family: var(--mono);
      font-size: 10px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(7, 9, 13, 0.78);
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(4px);
    }
    .badge.approved, .badge.featured { border-color: var(--accent); color: var(--accent); }
    .badge.pending { border-color: var(--amber); color: var(--amber); }
    .badge.failed { border-color: var(--danger); color: var(--danger); }
    .card-body {
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 1;
    }
    .monologue {
      margin: 0;
      font-size: 13px;
      font-weight: 500;
    }
    .trigger {
      margin: 0;
      font-size: 12px;
      color: var(--muted);
    }
    .meta {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    /* Journal cards carry only the date under the text. */
    .card-date {
      margin-top: auto;
      padding-top: 6px;
    }
    .card-actions {
      margin-top: auto;
      padding-top: 8px;
      border-top: 1px solid var(--line);
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    /* Empathy is an icon + counter, not a labelled button. */
    .btn-empathy {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 40px;
      justify-content: center;
      padding-left: 10px;
      padding-right: 10px;
    }
    .btn-empathy .heart {
      font-size: 12px;
      line-height: 1;
      color: var(--muted);
      opacity: 0.9;
    }
    /* Filled heart = you already gave this specimen empathy. */
    .btn-empathy.is-voted {
      border-color: rgba(248, 113, 113, 0.45);
      cursor: default;
    }
    .btn-empathy.is-voted .heart {
      color: var(--danger);
      opacity: 1;
    }
    .btn-empathy .empathy-count {
      font-family: var(--mono);
      font-size: 11px;
      line-height: 1;
      font-variant-numeric: tabular-nums;
      color: var(--fg);
      opacity: 0.85;
    }
    .card-actions .btn {
      padding: 4px 9px;
      font-size: 11px;
    }
    .panel {
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: 14px 16px;
      margin-top: 16px;
    }
    .panel h2 {
      margin: 0 0 10px;
      font-size: 13px;
      font-family: var(--mono);
      text-transform: uppercase;
      letter-spacing: 0.08em;
    }
    .frag-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 220px;
      overflow: auto;
    }
    .frag-item {
      padding: 7px 9px;
      border-radius: 7px;
      background: var(--panel-2);
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .frag-meta {
      font-family: var(--mono);
      font-size: 10px;
      color: var(--muted);
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 5px;
    }
    .field label {
      font-size: 12px;
      color: var(--muted);
    }
    .field input[type="text"],
    .field input[type="number"],
    .field input[type="password"],
    .field select {
      padding: 7px 9px;
      border-radius: 7px;
      border: 1px solid var(--line);
      background: var(--panel-2);
    }
    .toggle-row {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 8px;
      background: var(--panel-2);
      border: 1px solid var(--line);
      cursor: pointer;
    }
    .toggle-row input {
      margin-top: 3px;
      accent-color: var(--accent);
      width: 15px;
      height: 15px;
    }
    .empty {
      padding: 36px 18px;
      text-align: center;
      border: 1px dashed var(--line);
      border-radius: 10px;
      color: var(--muted);
    }
    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <span class="brand-dot" id="dot"></span>
        <div>
          <a class="brand-link" href="${homeUrl}" data-external="${homeUrl}" target="_blank" rel="noopener noreferrer">
            <h1>ELECTRIC SHEEP // CYBER DREAM</h1>
          </a>
          <small id="subtitle">Ambient REM Subconscious Archive for magpie</small>
        </div>
      </div>
      <div class="nav">
        <div class="tabs">
          <button class="btn active" data-tab="journal" id="tabJournal">${t.tabJournal}</button>
          <button class="btn" data-tab="archive" id="tabArchive">${t.tabArchive}</button>
          <button class="btn" data-tab="settings" id="tabSettings">${t.tabSettings}</button>
        </div>
        <span class="nav-sep" aria-hidden="true"></span>
        <a class="link-out" id="linkHome" href="${homeUrl}" data-external="${homeUrl}" target="_blank" rel="noopener noreferrer">${t.linkHomepage}</a>
      </div>
    </header>

    <div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>

    <div id="sheet" class="sheet" hidden role="dialog" aria-modal="true" aria-labelledby="sheetMonologue">
      <div class="sheet-card">
        <img id="sheetImg" alt="" />
        <div class="sheet-body">
          <p class="monologue" id="sheetMonologue"></p>
          <p class="trigger" id="sheetTrigger"></p>
          <div class="sheet-facts" id="sheetFacts"></div>
          <div class="sheet-foot">
            <a class="btn" id="sheetSite" target="_blank" rel="noopener" hidden>${t.sheetOpenSite}</a>
            <button class="sheet-close" id="sheetClose" type="button">${t.sheetClose}</button>
          </div>
        </div>
      </div>
    </div>

    <section id="view-journal">
      <div class="telemetry">
        <div class="stat">
          <div class="stat-label" id="lblState">REM STATUS</div>
          <div class="stat-val" id="valState">STANDBY</div>
        </div>
        <div class="stat">
          <div class="stat-label" id="lblFragments">MEMORY TRACES</div>
          <div class="stat-val" id="valFragments">0 / 4</div>
        </div>
        <div class="stat">
          <div class="stat-label" id="lblToday">TODAY DREAMS</div>
          <div class="stat-val" id="valToday">0 / 1</div>
        </div>
        <div class="stat">
          <div class="stat-label" id="lblUploadMode">ARCHIVE SYNC</div>
          <div class="stat-val" id="valUploadMode">MANUAL</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-left">
          <button class="btn btn-primary" id="btnDreamNow">${t.btnDreamNow}</button>
          <button class="btn" id="btnRefresh">${t.btnRefresh}</button>
        </div>
        <div class="toolbar-right">
          <span class="meta" id="nextHint"></span>
        </div>
      </div>

      <div id="dreamGrid" class="grid"></div>
      <div id="dreamEmpty" class="empty" hidden>
        ${t.dreamEmpty}
      </div>

      <div class="panel">
        <div class="toolbar" style="margin-bottom:8px;">
          <h2 style="margin:0;" id="lblBufferTitle">${t.bufferTitle}</h2>
          <button class="btn" id="btnClearFragments">${t.btnClearFragments}</button>
        </div>
        <ul id="fragList" class="frag-list"></ul>
        <div id="fragEmpty" class="meta" hidden>${t.fragEmpty}</div>
      </div>
    </section>

    <section id="view-archive" hidden>
      <div class="toolbar">
        <div class="toolbar-left">
          <button class="btn active" data-filter="latest">${t.filterLatest}</button>
          <button class="btn" data-filter="featured">${t.filterFeatured}</button>
          <button class="btn" data-filter="empathy">${t.filterEmpathy}</button>
        </div>
        <div class="toolbar-right">
          <div class="pager">
            <button class="btn" id="btnGalleryPrev" disabled>${t.prevPage}</button>
            <span class="page-label" id="galleryPageLabel">1 / 1</span>
            <button class="btn" id="btnGalleryNext" disabled>${t.nextPage}</button>
          </div>
          <button class="btn" id="btnReloadGallery"><span class="reload-icon" aria-hidden="true">↻</span> ${t.reloadGallery}</button>
        </div>
      </div>
      <div id="galleryGrid" class="grid"></div>
      <div id="galleryLoading" class="empty" hidden>${t.pageLoading}</div>
      <div id="galleryEmpty" class="empty" hidden>${t.galleryEmpty}</div>
      <div class="pager pager-bottom" id="galleryPagerBottom" hidden>
        <button class="btn" id="btnGalleryPrevBottom" disabled>${t.prevPage}</button>
        <span class="page-label" id="galleryPageLabelBottom">1 / 1</span>
        <button class="btn" id="btnGalleryNextBottom" disabled>${t.nextPage}</button>
      </div>
    </section>

    <section id="view-settings" hidden>
      <div class="panel" style="margin-top:0;">
        <h2>REM SLEEP &amp; PRIVACY CONTROLS</h2>
        <div class="form-grid" style="margin-bottom:14px;">
          <label class="toggle-row">
            <input type="checkbox" id="cfgAutoDream" />
            <div>
              <strong>${t.autoDreamTitle}</strong>
              <div class="meta">${t.autoDreamDesc}</div>
            </div>
          </label>
          <label class="toggle-row">
            <input type="checkbox" id="cfgAutoUpload" />
            <div>
              <strong>${t.autoUploadTitle}</strong>
              <div class="meta">${t.autoUploadDesc}</div>
            </div>
          </label>
        </div>

        <div class="form-grid">
          <div class="field">
            <label for="cfgTextModel">${t.labelTextModel}</label>
            <input type="text" id="cfgTextModel" list="textModelList" placeholder="${t.placeholderTextModel}" />
            <datalist id="textModelList"></datalist>
          </div>
          <div class="field">
            <label for="cfgImageModel">${t.labelImageModel}</label>
            <input type="text" id="cfgImageModel" list="imageModelList" placeholder="${t.placeholderImageModel}" />
            <datalist id="imageModelList"></datalist>
          </div>
          <div class="field">
            <label for="cfgMinFragments">${t.labelMinFragments}</label>
            <input type="number" id="cfgMinFragments" min="1" max="50" />
          </div>
          <div class="field">
            <label for="cfgIdleMinutes">${t.labelIdleMinutes}</label>
            <input type="number" id="cfgIdleMinutes" min="1" max="1440" />
          </div>
          <div class="field">
            <label for="cfgMaxPerDay">${t.labelMaxPerDay} (1–${MAX_DREAMS_PER_DAY})</label>
            <input type="number" id="cfgMaxPerDay" min="1" max="${MAX_DREAMS_PER_DAY}" />
          </div>
        </div>

        <div class="toolbar" style="margin-top:16px;margin-bottom:0;">
          <button class="btn btn-primary" id="btnSaveConfig">${t.btnSaveConfig}</button>
          <button class="btn" id="btnRefreshModels">${t.btnRefreshModels}</button>
        </div>
        <div class="field-error" id="settingsError" hidden></div>
      </div>
    </section>
  </div>

  <script>
    (() => {
      const params = new URLSearchParams(location.search);
      if (params.get("dark") === "0") {
        document.documentElement.dataset.theme = "light";
      }

      // Resolved server-side from magpie's language setting; the page has no
      // picker of its own.
      const I18N = ${JSON.stringify(t)};

      const $ = (id) => document.getElementById(id);
      let currentTab = "journal";
      let galleryFilter = "latest";
      let galleryPage = 1;
      let galleryTotalPages = 1;
      let galleryRequestSeq = 0;
      let galleryLoading = false;
      let cachedConfig = null;

      // The public list API has no per-visitor "voted" flag, so this browser
      // remembers which specimens it already gave empathy to.
      const EMPATHY_STORAGE_KEY = "cyber-dream.empathy.v1";
      let votedCodes = new Set();
      try {
        const stored = JSON.parse(localStorage.getItem(EMPATHY_STORAGE_KEY) || "[]");
        if (Array.isArray(stored)) {
          votedCodes = new Set(stored.filter((c) => typeof c === "string"));
        }
      } catch {
        votedCodes = new Set();
      }
      function rememberVote(code) {
        votedCodes.add(code);
        try {
          localStorage.setItem(EMPATHY_STORAGE_KEY, JSON.stringify([...votedCodes]));
        } catch {
          // Private mode / storage disabled: the UI still updates for this session
        }
      }

      let toastTimer = 0;
      let savedTimer = 0;
      /** The background error already announced, so polling doesn't re-toast it. */
      let shownStateError = "";

      /** A save's receipt lands on its own button: no new node, no moved row. */
      function saySaved(btn) {
        clearTimeout(savedTimer);
        btn.textContent = I18N.btnSaved;
        btn.classList.add("saved");
        btn.disabled = true;
        savedTimer = setTimeout(() => {
          btn.textContent = I18N.btnSaveConfig;
          btn.classList.remove("saved");
          btn.disabled = false;
        }, 1600);
      }

      function hideToast() {
        const el = $("toast");
        clearTimeout(toastTimer);
        el.classList.remove("show");
      }

      // Receipts stay out of the document flow: bottom-anchored, so showing or
      // hiding one moves nothing. Saves go away on their own; errors linger,
      // and a click dismisses either one.
      function showToast(msg, type = "") {
        const el = $("toast");
        clearTimeout(toastTimer);
        if (!msg) {
          hideToast();
          return;
        }
        el.className = "toast" + (type ? " " + type : "");
        el.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
        el.textContent = msg;
        requestAnimationFrame(() => el.classList.add("show"));
        toastTimer = setTimeout(hideToast, type === "error" ? 7000 : 2600);
        el.onclick = hideToast;
      }

      // The service only answers JSON calls that prove they came from this page.
      // The token rides in the URL — deliberately NOT in a header: this document
      // may be cross-origin to the service (the host can frame it from its own
      // origin), and a custom header would then force a preflight the service
      // refuses, killing the request before the token is ever read. A query
      // parameter needs no preflight and survives any proxy.
      const CLIENT_TOKEN = ${JSON.stringify(clientToken)};
      const CLIENT_TOKEN_PARAM = ${JSON.stringify(CLIENT_TOKEN_PARAM)};

      function withToken(path) {
        const sep = path.indexOf("?") === -1 ? "?" : "&";
        return path + sep + CLIENT_TOKEN_PARAM + "=" + encodeURIComponent(CLIENT_TOKEN);
      }

      async function api(path, init) {
        const res = await fetch(withToken(path), init || {});
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 403 && data && data.error === "Missing client credentials") {
            try {
              const key = "cyber_dream_reloaded_at";
              const now = Date.now();
              const prev = Number(sessionStorage.getItem(key) || "0");
              if (!Number.isFinite(prev) || now - prev > 10000) {
                sessionStorage.setItem(key, String(now));
                location.reload();
              }
            } catch {}
          }
          throw new Error(data.error || ("HTTP " + res.status));
        }
        return data;
      }

      // The service emits UTC ISO strings; everything on screen must be the
      // host's local clock, otherwise "next REM window" reads hours off.
      function formatLocalStamp(iso) {
        const d = new Date(iso || "");
        if (!Number.isFinite(d.getTime())) return "";
        try {
          return d.toLocaleString(undefined, {
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZoneName: "short",
          });
        } catch {
          return String(iso).slice(0, 16).replace("T", " ");
        }
      }

      function formatLocalClock(iso) {
        const d = new Date(iso || "");
        if (!Number.isFinite(d.getTime())) return "";
        try {
          return d.toLocaleTimeString(undefined, {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false,
          });
        } catch {
          return String(iso).slice(11, 19);
        }
      }

      function escapeHtml(s) {
        return String(s ?? "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
      }

      // What a plate's details are made of, by data-detail key ("d:<id>" for a
      // local dream, "s:<code>" for a specimen). Rendering fills it in, the
      // sheet reads it back — no second fetch, and nothing to leave the page
      // for on the way.
      const details = new Map();

      function factRow(label, value) {
        if (!value) return "";
        return (
          '<div class="sheet-fact"><span>' + escapeHtml(label) + "</span><span>" + escapeHtml(value) + "</span></div>"
        );
      }

      function openSheet(key) {
        const d = details.get(key);
        if (!d) return;
        const img = $("sheetImg");
        img.src = d.img;
        img.alt = d.alt || "";
        $("sheetMonologue").textContent = d.monologue ? "\u201c" + d.monologue + "\u201d" : "";
        $("sheetTrigger").textContent = d.trigger || "";
        $("sheetFacts").innerHTML =
          factRow(I18N.sheetStyle, d.style) +
          factRow(I18N.sheetLucidity, d.lucidity) +
          factRow(I18N.sheetDreamer, d.dreamer) +
          factRow(I18N.sheetTraces, d.traces);
        const site = $("sheetSite");
        if (d.site) {
          site.hidden = false;
          site.href = d.site;
          site.dataset.external = d.site;
        } else {
          site.hidden = true;
          site.removeAttribute("href");
          delete site.dataset.external;
        }
        $("sheet").hidden = false;
        $("sheetClose").focus();
      }

      function closeSheet() {
        $("sheet").hidden = true;
      }

      function renderDreams(dreams) {
        const grid = $("dreamGrid");
        const empty = $("dreamEmpty");
        if (!dreams || dreams.length === 0) {
          grid.innerHTML = "";
          empty.hidden = false;
          return;
        }
        empty.hidden = true;
        grid.innerHTML = dreams.map((d) => {
          const stateClass = d.uploadState || "local";
          const errNote = d.uploadError
            ? \`<div class="meta" style="color:var(--danger);">\${escapeHtml(d.uploadError)}</div>\`
            : "";
          const imgTag =
            '<img src="api/images/' + encodeURIComponent(d.id) + '" alt="Dream ' + escapeHtml(d.id) + '" loading="lazy" />';
          const detailKey = "d:" + d.id;
          details.set(detailKey, {
            img: "api/images/" + encodeURIComponent(d.id),
            alt: "Dream " + d.id,
            monologue: d.dreamMonologue,
            trigger: d.triggerFragment,
            style: d.styleName,
            lucidity: Math.round(Number(d.lucidity || 0) * 100) + "%",
            dreamer: [d.dreamerClient, d.dreamerModel].filter(Boolean).join(" · "),
            traces: d.fragmentCount ? String(d.fragmentCount) : "",
            site: d.specimenUrl || "",
          });
          // The plate opens its details in place — uploaded from here or not.
          const media =
            '<button type="button" class="img-link" data-detail="' + escapeHtml(detailKey) +
            '" aria-label="' + escapeHtml(d.dreamMonologue || detailKey) + '">' + imgTag + "</button>";
          const canUpload = !d.specimenUrl && (stateClass === "local" || stateClass === "failed");
          const actions = canUpload
            ? \`<div class="card-actions" style="margin-top:4px;"><button class="btn" data-upload="\${escapeHtml(d.id)}">\${escapeHtml(I18N.btnUpload)}</button></div>\`
            : "";
          return \`
            <article class="card">
              <div class="img-wrap">
                \${media}
                <div class="badge-row">
                  <span class="badge \${escapeHtml(stateClass)}">\${escapeHtml(stateClass.toUpperCase())}</span>
                </div>
              </div>
              <div class="card-body">
                <p class="monologue">“\${escapeHtml(d.dreamMonologue)}”</p>
                <p class="trigger">\${escapeHtml(d.triggerFragment)}</p>
                \${errNote}
                <div class="meta card-date">
                  <span>\${escapeHtml(formatLocalStamp(d.createdAt))}</span>
                </div>
                \${actions}
              </div>
            </article>
          \`;
        }).join("");
      }

      function renderFragments(frags) {
        const list = $("fragList");
        const empty = $("fragEmpty");
        if (!frags || frags.length === 0) {
          list.innerHTML = "";
          empty.hidden = false;
          return;
        }
        empty.hidden = true;
        list.innerHTML = frags.slice().reverse().map((f) => \`
          <li class="frag-item">
            <span class="frag-meta">\${escapeHtml(formatLocalClock(f.timestamp))} · \${escapeHtml(f.agent)} · \${escapeHtml(f.model)}\${f.cwdHint ? " · " + escapeHtml(f.cwdHint) : ""}</span>
            <span>\${escapeHtml(f.summary)}</span>
          </li>
        \`).join("");
      }

      function populateConfig(cfg, magpieDefaults) {
        cachedConfig = cfg;
        $("cfgAutoDream").checked = Boolean(cfg.autoDreamEnabled);
        $("cfgAutoUpload").checked = Boolean(cfg.autoUploadEnabled);
        $("cfgTextModel").value = cfg.textModel || "";
        $("cfgImageModel").value = cfg.imageModel || "";
        const defImg = magpieDefaults && magpieDefaults.imageModel ? magpieDefaults.imageModel : "";
        $("cfgImageModel").placeholder = defImg
          ? (I18N.modelFollowing + defImg)
          : I18N.modelBlankFollow;
        $("cfgMinFragments").value = cfg.minFragments;
        $("cfgIdleMinutes").value = cfg.idleMinutes;
        $("cfgMaxPerDay").value = cfg.maxDreamsPerDay;
      }

      async function loadState() {
        try {
          const data = await api("api/state");
          const st = data.status;
          const cfg = data.config;
          populateConfig(cfg, data.magpieDefaults);
          $("valState").textContent = st.synthesizing ? "DREAMING…" : (cfg.autoDreamEnabled ? "REM ARMED" : "MANUAL");
          $("valFragments").textContent = \`\${st.fragmentCount} / \${cfg.minFragments}\`;
          $("valToday").textContent = \`\${st.todayDreamCount} / \${cfg.maxDreamsPerDay}\`;
          $("valUploadMode").textContent = cfg.autoUploadEnabled ? "AUTO UPLOAD" : "LOCAL FIRST";
          $("btnDreamNow").disabled = Boolean(st.synthesizing);
          $("nextHint").textContent = st.nextEligibleAt
            ? (I18N.nextHintPrefix + formatLocalStamp(st.nextEligibleAt))
            : "";
          // Status polls every 15s; announce a given error once, not every time.
          if (st.lastError) {
            if (st.lastError !== shownStateError) {
              shownStateError = st.lastError;
              showToast(st.lastError, "error");
            }
          } else if (shownStateError) {
            shownStateError = "";
            if ($("toast").classList.contains("error")) hideToast();
          }
          renderDreams(data.dreams);
          renderFragments(data.fragments);
        } catch (err) {
          showToast(I18N.msgStateFail + err.message, "error");
        }
      }

      async function loadModels() {
        try {
          const data = await api("api/models");
          const models = data.models || [];
          const textModels = models.filter((m) => m.kind !== "image");
          const imageModels = models.filter((m) => m.kind === "image");
          $("textModelList").innerHTML = (textModels.length > 0 ? textModels : models)
            .map((m) => \`<option value="\${escapeHtml(m.id)}"></option>\`)
            .join("");
          $("imageModelList").innerHTML = (imageModels.length > 0 ? imageModels : models)
            .map((m) => \`<option value="\${escapeHtml(m.id)}"></option>\`)
            .join("");
          showToast(I18N.modelsDetected.replace("{n}", String(models.length)), "ok");
        } catch (err) {
          showToast(I18N.msgModelsFail + err.message, "error");
        }
      }

      function updateGalleryPager() {
        const total = Math.max(1, galleryTotalPages);
        const text = galleryPage + " / " + total;
        const disablePrev = galleryLoading || galleryPage <= 1;
        const disableNext = galleryLoading || galleryPage >= total;

        const label = $("galleryPageLabel");
        const prev = $("btnGalleryPrev");
        const next = $("btnGalleryNext");
        if (label) label.textContent = text;
        if (prev) prev.disabled = disablePrev;
        if (next) next.disabled = disableNext;

        const bottomWrap = $("galleryPagerBottom");
        const labelB = $("galleryPageLabelBottom");
        const prevB = $("btnGalleryPrevBottom");
        const nextB = $("btnGalleryNextBottom");
        if (bottomWrap) bottomWrap.hidden = total <= 1;
        if (labelB) labelB.textContent = text;
        if (prevB) prevB.disabled = disablePrev;
        if (nextB) nextB.disabled = disableNext;

        const grid = $("galleryGrid");
        const loadingBox = $("galleryLoading");
        const reloadBtn = $("btnReloadGallery");
        const hasCards = Boolean(grid && grid.children.length > 0);
        if (grid) grid.classList.toggle("is-loading", galleryLoading && hasCards);
        if (loadingBox) loadingBox.hidden = !(galleryLoading && !hasCards);
        if (reloadBtn) {
          reloadBtn.classList.toggle("is-loading", galleryLoading);
          reloadBtn.disabled = galleryLoading;
        }
      }

      async function loadGallery(page) {
        const target = Math.max(1, Math.round(Number(page) || galleryPage));
        const previousPage = galleryPage;
        const seq = ++galleryRequestSeq;
        galleryLoading = true;
        updateGalleryPager();
        const grid = $("galleryGrid");
        const empty = $("galleryEmpty");
        // Keep the current page visible while the next one loads, so a slow
        // upstream never collapses the layout or blanks the grid mid-fetch.
        empty.hidden = true;
        try {
          const data = await api(
            "api/gallery?filter=" + encodeURIComponent(galleryFilter) + "&limit=12&page=" + target,
          );
          if (seq !== galleryRequestSeq) return;
          const items = data.dreams || [];
          galleryPage = Number(data.page) || target;
          galleryTotalPages = Math.max(1, Number(data.totalPages) || 1);
          galleryLoading = false;
          updateGalleryPager();
          if (items.length === 0) {
            grid.innerHTML = "";
            empty.hidden = false;
            return;
          }
          grid.innerHTML = items.map((s) => {
            const thumbSrc = s.thumbnail_url
              ? "api/gallery-image?url=" + encodeURIComponent(s.thumbnail_url)
              : "";
            const fullSrc = s.image_url
              ? "api/gallery-image?url=" + encodeURIComponent(s.image_url)
              : "";
            const imgSrc = thumbSrc || fullSrc;
            const code = s.specimen_code || "";
            const empathyCount = Number(s.empathy_count || 0);
            const voted = votedCodes.has(code);
            const heart = voted ? "♥" : "♡";
            const detailUrl = s.detail_url || "";
            const imgTag =
              '<img src="' + imgSrc + '" data-fallback="' + escapeHtml(fullSrc) + '" alt="' + escapeHtml(code) + '" loading="lazy" />';
            const detailKey = "s:" + code;
            details.set(detailKey, {
              img: imgSrc,
              alt: code,
              monologue: s.dream_monologue,
              trigger: s.trigger_fragment,
              lucidity: Number.isFinite(Number(s.lucidity))
                ? Math.round(Number(s.lucidity) * 100) + "%"
                : "",
              dreamer: [s.dreamer_client, s.dreamer_model].filter(Boolean).join(" · "),
              traces: "",
              site: detailUrl,
            });
            const media =
              '<button type="button" class="img-link" data-detail="' + escapeHtml(detailKey) +
              '" aria-label="' + escapeHtml(s.dream_monologue || code) + '">' + imgTag + "</button>";
            return \`
              <article class="card">
                <div class="img-wrap">
                  \${media}
                  <div class="badge-row">
                    <span class="badge">\${escapeHtml(code)}</span>
                  </div>
                </div>
                <div class="card-body">
                  <p class="monologue">“\${escapeHtml(s.dream_monologue)}”</p>
                  <p class="trigger">\${escapeHtml(s.trigger_fragment)}</p>
                  <div class="card-actions">
                    <button class="btn btn-empathy\${voted ? ' is-voted' : ''}" data-empathy="\${escapeHtml(code)}" title="${t.empathyLabel}" aria-label="${t.empathyLabel}"\${voted ? ' disabled' : ''}><span class="heart" aria-hidden="true">\${heart}</span>\${empathyCount > 0 ? '<span class="empathy-count">' + empathyCount + '</span>' : ''}</button>
                  </div>
                </div>
              </article>
            \`;
          }).join("");
          grid.querySelectorAll("img[data-fallback]").forEach((img) => {
            img.addEventListener("error", () => {
              const fb = img.dataset.fallback;
              if (fb && img.getAttribute("src") !== fb) {
                img.removeAttribute("data-fallback");
                img.src = fb;
              }
            });
          });
          // Switching pages should start at the top of the new page,
          // otherwise the grid looks unchanged while you're staring at mid-page.
          if (previousPage !== galleryPage) {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        } catch (err) {
          if (seq !== galleryRequestSeq) return;
          galleryLoading = false;
          updateGalleryPager();
          showToast(I18N.msgGalleryFail + err.message, "error");
        }
      }

      // Tab switching
      document.querySelectorAll("[data-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          currentTab = btn.dataset.tab;
          document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b === btn));
          $("view-journal").hidden = currentTab !== "journal";
          $("view-archive").hidden = currentTab !== "archive";
          $("view-settings").hidden = currentTab !== "settings";
          if (currentTab === "archive") loadGallery();
          if (currentTab === "settings") loadModels();
        });
      });

      // Trigger REM sleep now
      $("btnDreamNow").addEventListener("click", async () => {
        $("btnDreamNow").disabled = true;
        showToast(I18N.msgDreaming, "ok");
        try {
          await api("api/dream", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
          showToast(I18N.msgDreamDone, "ok");
          await loadState();
        } catch (err) {
          await loadState();
          showToast(I18N.msgDreamFail + err.message, "error");
          $("btnDreamNow").disabled = false;
        }
      });

      $("btnRefresh").addEventListener("click", () => loadState());
      $("btnReloadGallery").addEventListener("click", () => loadGallery(galleryPage));
      $("btnGalleryPrev").addEventListener("click", () => loadGallery(galleryPage - 1));
      $("btnGalleryNext").addEventListener("click", () => loadGallery(galleryPage + 1));
      $("btnGalleryPrevBottom").addEventListener("click", () => loadGallery(galleryPage - 1));
      $("btnGalleryNextBottom").addEventListener("click", () => loadGallery(galleryPage + 1));
      $("btnRefreshModels").addEventListener("click", () => loadModels());

      $("btnClearFragments").addEventListener("click", async () => {
        await api("api/fragments", { method: "DELETE" });
        showToast(I18N.msgBufferCleared, "ok");
        await loadState();
      });

      // Empathy renders as heart + count only; a zero count shows the heart alone.
      function markEmpathyVoted(btn) {
        btn.classList.add("is-voted");
        btn.disabled = true;
        const heart = btn.querySelector(".heart");
        if (heart) heart.textContent = "♥";
      }

      function setEmpathyCount(btn, rawCount) {
        const count = Number(rawCount) || 0;
        let span = btn.querySelector(".empathy-count");
        if (count > 0) {
          if (!span) {
            span = document.createElement("span");
            span.className = "empathy-count";
            btn.appendChild(span);
          }
          span.textContent = String(count);
        } else if (span) {
          span.remove();
        }
        btn.setAttribute("aria-label", I18N.empathyLabel + (count > 0 ? " " + count : ""));
      }

      // Where the click may open its own tab is decided by the hostname, not by
      // whether we're framed: magpie web also frames this page, and its frame
      // does allow popups. The desktop sidebar loads from a local host
      // (wails.localhost, or 127.0.0.1 when run standalone) and has no
      // allow-popups at all — a popup attempt there only logs the sandbox
      // error the user reads as a failure. So local hosts go straight to the
      // host process, everything else tries a tab and falls back to it.
      function isLocalHostname(host) {
        return (
          !host ||
          host === "localhost" ||
          host === "127.0.0.1" ||
          host === "::1" ||
          host === "[::1]" ||
          /\\.localhost$/.test(host)
        );
      }

      // Whether this document may open a popup at all, asked of the browser
      // rather than guessed at. magpie's plugin frames are sandboxed with
      // allow-scripts only, so popups are off — and an attempt there returns null *and* logs
      // "Blocked opening ... allow-popups is not set", which reads to the user
      // as a failure. No API to ask (old WebKit): assume allowed and find out.
      function popupsAllowed() {
        try {
          const policy = document.permissionsPolicy || document.featurePolicy;
          if (!policy || typeof policy.allowsFeature !== "function") return true;
          if (policy.allowsFeature("popups") === false) return false;
        } catch {
          return false;
        }
        try {
          // A sandbox without allow-same-origin has an opaque origin, and an
          // opaque origin can never open a browsing context.
          return location.origin !== "null";
        } catch {
          return false;
        }
      }

      function externalTargetOf(ev) {
        const node = ev.target;
        if (!node || typeof node.closest !== "function") return "";
        const link = node.closest("[data-external]");
        return (link && link.dataset && link.dataset.external) || "";
      }

      async function openExternal(targetUrl, ev) {
        // Cancel the anchor's own navigation FIRST: letting a blocked
        // target="_blank" fire before we decide does nothing except log the
        // sandbox error the user sees as a failure.
        if (ev && ev.cancelable) ev.preventDefault();
        if (!isLocalHostname(location.hostname) && popupsAllowed()) {
          try {
            const opened = window.open(targetUrl, "_blank", "noopener,noreferrer");
            if (opened) return;
          } catch {
            // Blocked anyway — fall through to the host.
          }
        }
        try {
          await api("api/open-external", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: targetUrl }),
          });
        } catch (err) {
          showToast(I18N.msgOpenFail + err.message, "error");
        }
      }

      // A plate opens its own details, which asks nothing of the browser — so
      // it works even where no tab can be opened at all.
      document.addEventListener("click", (ev) => {
        const node = ev.target;
        if (!node || typeof node.closest !== "function") return;
        const plate = node.closest("[data-detail]");
        if (!plate) return;
        ev.preventDefault();
        openSheet(plate.dataset.detail);
      });

      $("sheetClose").addEventListener("click", closeSheet);
      $("sheet").addEventListener("click", (ev) => {
        if (ev.target === $("sheet")) closeSheet();
      });
      document.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && !$("sheet").hidden) closeSheet();
      });

      document.addEventListener("click", (ev) => {
        const targetUrl = externalTargetOf(ev);
        if (!targetUrl) return;
        void openExternal(targetUrl, ev);
      });

      // Middle-click asks for a new tab too, and the same sandbox eats it.
      document.addEventListener("auxclick", (ev) => {
        if (ev.button !== 1) return;
        const targetUrl = externalTargetOf(ev);
        if (!targetUrl) return;
        void openExternal(targetUrl, ev);
      });

      $("dreamGrid").addEventListener("click", async (ev) => {
        const uploadBtn = ev.target.closest("[data-upload]");
        if (!uploadBtn) return;
        const id = uploadBtn.dataset.upload;
        if (!id) return;
        uploadBtn.disabled = true;
        showToast(I18N.msgUploading, "ok");
        try {
          const res = await api("api/dreams/" + encodeURIComponent(id) + "/upload", { method: "POST" });
          const code = res.dream && res.dream.specimenCode ? res.dream.specimenCode : id;
          showToast(I18N.msgUploadOk + code, "ok");
          await loadState();
        } catch (err) {
          showToast(I18N.msgUploadFail + err.message, "error");
          uploadBtn.disabled = false;
          await loadState();
        }
      });

      // Gallery filter & empathy vote
      document.querySelectorAll("[data-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          galleryFilter = btn.dataset.filter;
          galleryPage = 1;
          document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
          loadGallery(1);
        });
      });

      $("galleryGrid").addEventListener("click", async (ev) => {
        const empBtn = ev.target.closest("[data-empathy]");
        if (!empBtn) return;
        const code = empBtn.dataset.empathy;
        empBtn.disabled = true;
        try {
          const res = await api("api/gallery/" + encodeURIComponent(code) + "/empathy", { method: "POST" });
          if (typeof res.empathyCount === "number") {
            setEmpathyCount(empBtn, res.empathyCount);
          }
          rememberVote(code);
          markEmpathyVoted(empBtn);
        } catch (err) {
          showToast(I18N.msgEmpathyFail + err.message, "error");
          empBtn.disabled = false;
        }
      });

      // Save settings
      $("btnSaveConfig").addEventListener("click", async () => {
        try {
          const payload = {
            autoDreamEnabled: $("cfgAutoDream").checked,
            autoUploadEnabled: $("cfgAutoUpload").checked,
            textModel: $("cfgTextModel").value,
            imageModel: $("cfgImageModel").value,
            minFragments: Number($("cfgMinFragments").value),
            idleMinutes: Number($("cfgIdleMinutes").value),
            maxDreamsPerDay: Number($("cfgMaxPerDay").value),
          };
          await api("api/config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          $("settingsError").hidden = true;
          saySaved($("btnSaveConfig"));
          await loadState();
        } catch (err) {
          $("settingsError").textContent = I18N.msgConfigFail + err.message;
          $("settingsError").hidden = false;
        }
      });

      loadState();
      setInterval(() => {
        if (currentTab === "journal") loadState();
      }, 15000);
    })();
  </script>
</body>
</html>`;
}
