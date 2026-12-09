import {
  CLIENT_TOKEN_PARAM,
  DEFAULT_CYBER_DREAM_URL,
  DREAM_SENSITIVITY_PRESETS,
  MAX_DREAMS_PER_DAY,
} from "../config.ts";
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
    /* The ELECTRIC SHEEP origami unicorn (same mark as the site favicon),
       faceted in accent green with the faint bloom the old dot had. Decoration
       only, never a button. */
    .brand-mark {
      width: 21px;
      height: 21px;
      flex: 0 0 auto;
      color: var(--accent);
      filter: drop-shadow(0 0 4px var(--accent));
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
    /* Grid items refuse to shrink below their content by default, and a native
       <select> is as wide as its longest option — which is how one long label
       used to shove the neighbouring fields out of alignment. */
    .form-grid > * {
      min-width: 0;
    }
    .field {
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 5px;
      min-width: 0;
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
      width: 100%;
      min-width: 0;
      font: inherit;
      color: inherit;
    }
    /* Explanations live outside the grid: a hint that wraps inside a field
       makes that field taller and lifts its input out of line with the row. */
    .form-note {
      margin-top: 10px;
      font-family: var(--mono);
      font-size: 11px;
      line-height: 1.6;
      color: var(--muted);
    }
    .form-note + .form-note {
      margin-top: 2px;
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

    /* ------------------------------------------------------------------
       REM synthesis feedback.
       A dream takes 10–30s through the gateway, and the POST only answers at
       the very end. So the page has to say "working" in three places at once:
       the trigger button, the REM STATUS chip (and the header pill, so the
       other tabs see it too), and a placeholder plate holding the slot the
       new dream will occupy. Everything here is decorative; the real state
       is the server's synthesizing flag.
       ------------------------------------------------------------------ */
    @keyframes rem-breathe {
      0%, 100% { opacity: .22; transform: scale(.9); }
      50%      { opacity: .6;  transform: scale(1.05); }
    }
    @keyframes rem-scan {
      0%   { transform: translateY(-110%); opacity: 0; }
      12%  { opacity: 1; }
      88%  { opacity: 1; }
      100% { transform: translateY(320%); opacity: 0; }
    }
    @keyframes rem-pulse {
      0%, 100% { box-shadow: 0 0 0 0 var(--accent-soft); opacity: 1; }
      50%      { box-shadow: 0 0 0 4px var(--accent-soft); opacity: .5; }
    }
    @keyframes rem-sweep {
      0%   { transform: translateX(-110%); }
      100% { transform: translateX(320%); }
    }
    @keyframes rem-shimmer {
      from { background-position: 140% 0; }
      to   { background-position: -140% 0; }
    }
    @keyframes rem-fade-in {
      from { opacity: 0; transform: translateY(-2px); }
      to   { opacity: 1; transform: none; }
    }
    @keyframes card-born {
      from { opacity: 0; transform: translateY(-6px) scale(.99); }
      to   { opacity: 1; transform: none; }
    }

    /* The trigger reports its own state; it must not read as "greyed out and
       broken" for half a minute, so it keeps the accent while it spins. */
    .btn.is-dreaming,
    .btn.is-dreaming:disabled {
      opacity: 1;
      cursor: progress;
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
    }
    .rem-spin {
      display: none;
      width: 11px;
      height: 11px;
      flex: 0 0 auto;
      border-radius: 50%;
      border: 2px solid currentColor;
      border-top-color: transparent;
      opacity: .95;
    }
    .btn.is-dreaming .rem-spin {
      display: inline-block;
      animation: spin .8s linear infinite;
    }
    /* Header pill: the only dream-state signal the archive/settings tabs get. */
    .rem-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 9px;
      border-radius: 999px;
      border: 1px solid var(--accent);
      background: var(--accent-soft);
      color: var(--accent);
      font-family: var(--mono);
      font-size: 10px;
      letter-spacing: .08em;
      text-transform: uppercase;
      white-space: nowrap;
      animation: rem-fade-in .2s ease-out;
    }
    .rem-pill::before {
      content: "";
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent);
      animation: rem-pulse 1.15s ease-in-out infinite;
    }

    /* The status chip stops being a static word and starts breathing. */
    .stat.is-dreaming {
      border-color: var(--accent);
      background: var(--accent-soft);
      transition: background .2s, border-color .2s;
    }
    .stat.is-dreaming .stat-val {
      color: var(--accent);
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .stat.is-dreaming .stat-val::before {
      content: "";
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--accent);
      animation: rem-pulse 1.15s ease-in-out infinite;
    }

    /* Placeholder plate: same geometry as a real card, so nothing jumps when
       the image lands in its place. */
    .card.is-pending {
      border-color: var(--accent);
      box-shadow: 0 0 0 1px var(--accent-soft), 0 12px 32px rgba(0, 0, 0, .35);
    }
    .card.is-pending .img-wrap {
      isolation: isolate;
    }
    /* Faint CRT lattice — the same green grid the dreams are built on. */
    .pending-field {
      position: absolute;
      inset: 0;
      background-image:
        repeating-linear-gradient(0deg, var(--accent-soft) 0 1px, transparent 1px 20px),
        repeating-linear-gradient(90deg, var(--accent-soft) 0 1px, transparent 1px 20px);
      opacity: .5;
    }
    .pending-glow {
      position: absolute;
      inset: -30%;
      background: radial-gradient(circle at 50% 50%, var(--accent-soft), transparent 62%);
      animation: rem-breathe 3.4s ease-in-out infinite;
    }
    /* The scan line: one pass = one "reading the latent space" beat. */
    .pending-scan {
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
      height: 26%;
      background: linear-gradient(180deg, transparent 0%, var(--accent-soft) 65%, var(--accent) 100%);
      opacity: .55;
      animation: rem-scan 2.8s cubic-bezier(.4, .05, .5, .95) infinite;
    }
    .pending-label {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 0 14px;
      text-align: center;
      font-family: var(--mono);
      font-size: 10.5px;
      letter-spacing: .16em;
      text-transform: uppercase;
      color: var(--accent);
      text-shadow: 0 0 12px var(--accent-soft);
    }
    .pending-elapsed {
      font-size: 9.5px;
      letter-spacing: .1em;
      color: var(--muted);
      text-shadow: none;
      font-variant-numeric: tabular-nums;
      opacity: .9;
    }
    /* Indeterminate progress: must never imply a percentage it can't know. */
    .pending-bar {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background: var(--accent-soft);
      overflow: hidden;
    }
    .pending-bar::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      width: 32%;
      background: linear-gradient(90deg, transparent, var(--accent), transparent);
      animation: rem-sweep 1.5s ease-in-out infinite;
    }
    /* Skeleton text rows where the monologue and the trigger will be. */
    .pending-lines {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin: 2px 0 6px;
    }
    .pending-lines span {
      height: 8px;
      border-radius: 4px;
      background-image: linear-gradient(
        90deg,
        var(--panel-2) 0%,
        var(--accent-soft) 45%,
        var(--panel-2) 90%
      );
      background-size: 220% 100%;
      background-repeat: no-repeat;
      animation: rem-shimmer 1.7s linear infinite;
    }
    .pending-lines span:nth-child(2) { width: 82%; }
    .pending-lines span:nth-child(3) { width: 56%; }
    .pending-copy {
      color: var(--accent);
      font-weight: 500;
    }
    .pending-hint {
      margin-top: auto;
    }
    /* The plate that just landed announces itself once. */
    .card.born {
      animation: card-born .45s cubic-bezier(.2, .8, .2, 1) both;
    }

    /* Respect the OS setting: keep the shape, drop the motion. */
    @media (prefers-reduced-motion: reduce) {
      .pending-glow,
      .pending-bar::after,
      .pending-lines span,
      .rem-pill::before,
      .stat.is-dreaming .stat-val::before,
      .btn.is-dreaming .rem-spin,
      .card.born {
        animation: none !important;
      }
      .pending-scan {
        animation: none !important;
        transform: translateY(160%);
      }
      /* Park the progress sliver in the middle instead of off-canvas. */
      .pending-bar::after {
        left: 34%;
      }
    }

    [hidden] { display: none !important; }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <svg class="brand-mark" id="dot" viewBox="10 6 44 51" fill="currentColor" aria-hidden="true" focusable="false">
          <path opacity=".55" d="M13 9.3 L13.2 11 L24.1 23 L24 24 L14.5 34 L15.4 36 L17 36.9 L29 32.8 L30.8 33 L23.4 54 L24 54.5 L35 49.6 L51.7 40 L40.7 24 L30 13.7 L28.6 14 L28 19.4 Z" />
          <path opacity=".78" d="M14 10.6 L24.6 23 L24.5 24 L15.8 33 L15.2 34 L16 36.1 L33 31.5 L37 29.6 L37.9 30 L36 34.2 L35 34.6 L32 33.4 L31 34.1 L24 53.5 L34.9 49 L51.1 40 L40.1 24 L30 14.4 L29.2 15 L29.3 19 L28 20 Z" />
          <path d="M17 12.9 L17 14 L25.5 23 L16 33.7 L15.9 35 L16.9 36 L37 29 L37 26 L34.8 21 L38.1 23 L30 14.9 L29.7 20 L28 21 Z M40 24.7 L38.7 30 L32 47.5 L29 40.1 L24.7 53 L36 48 L50.3 40 Z M26 19.9 L25 21 L26 22.5 L27.9 21 Z" />
        </svg>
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
        <span class="rem-pill" id="remPill" hidden aria-hidden="true">${t.remPill}</span>
        <span class="nav-sep" aria-hidden="true"></span>
        <a class="link-out" id="linkHome" href="${homeUrl}" data-external="${homeUrl}" target="_blank" rel="noopener noreferrer">${t.linkHomepage}</a>
      </div>
    </header>

    <div id="toast" class="toast" role="status" aria-live="polite" aria-atomic="true"></div>

    <section id="view-journal">
      <div class="telemetry">
        <div class="stat" id="statState">
          <div class="stat-label" id="lblState">REM STATUS</div>
          <div class="stat-val" id="valState">STANDBY</div>
        </div>
        <div class="stat">
          <div class="stat-label" id="lblFragments">MEMORY TRACES</div>
          <div class="stat-val" id="valFragments">0 conv · 0 traces</div>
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
          <button class="btn btn-primary" id="btnDreamNow" aria-busy="false"><span class="rem-spin" aria-hidden="true"></span><span class="btn-dream-label">${t.btnDreamNow}</span></button>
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
            <label for="cfgSensitivity">${t.labelSensitivity}</label>
            <select id="cfgSensitivity">
              <option value="sensitive">${t.sensitivitySensitive}</option>
              <option value="standard">${t.sensitivityStandard}</option>
              <option value="sparse">${t.sensitivitySparse}</option>
            </select>
          </div>
          <div class="field">
            <label for="cfgMaxPerDay">${t.labelMaxPerDay} (1–${MAX_DREAMS_PER_DAY})</label>
            <input type="number" id="cfgMaxPerDay" min="1" max="${MAX_DREAMS_PER_DAY}" />
          </div>
        </div>

        <div class="form-note" id="sensitivityDetail"></div>
        <div class="form-note" id="sensitivityHint">${t.sensitivityHint}</div>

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

      // The four trigger gates are one user-facing decision, so the panel only
      // picks a preset and the page writes the numbers behind it.
      const SENSITIVITY_PRESETS = ${JSON.stringify(DREAM_SENSITIVITY_PRESETS)};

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

      // ---- REM synthesis state -------------------------------------------
      // dreaming is what the page shows. It is derived from two sources:
      // the server's synthesizing flag (covers ambient/auto dreams) and
      // dreamLock, set synchronously by a click. The lock exists because
      // the 15s status poll can answer a request that left BEFORE the click
      // and would otherwise re-enable the button mid-synthesis.
      let dreaming = false;
      let dreamLock = false;
      let dreamStartedAt = 0;
      let dreamElapsedTimer = 0;
      let dreamJustFinished = false;
      let lastDreamSignature = null;

      /** Did the click actually start something? Guarded by the lock too. */
      function dreamInProgress() {
        return dreamLock || dreaming;
      }

      /**
       * Single source of truth for every "a dream is being synthesized" cue.
       * Called from loadState(), the fast status poll and the click handler —
       * all of them may pass a stale answer, which is why the lock wins.
       */
      function applyDreaming(on) {
        on = Boolean(on);
        const was = dreaming;
        dreaming = on;

        const btn = $("btnDreamNow");
        if (btn) {
          btn.classList.toggle("is-dreaming", on);
          btn.disabled = on;
          btn.setAttribute("aria-busy", on ? "true" : "false");
          const label = btn.querySelector(".btn-dream-label");
          if (label) label.textContent = on ? I18N.btnDreaming : I18N.btnDreamNow;
        }

        const pill = $("remPill");
        if (pill) pill.hidden = !on;

        const stat = $("statState");
        if (stat) stat.classList.toggle("is-dreaming", on);
        const val = $("valState");
        if (val) {
          val.textContent = on
            ? "DREAMING…"
            : cachedConfig && cachedConfig.autoDreamEnabled
              ? "REM ARMED"
              : "MANUAL";
        }

        if (on && !was) {
          dreamStartedAt = Date.now();
          ensurePendingCard();
          startElapsed();
          const empty = $("dreamEmpty");
          if (empty) empty.hidden = true;
        } else if (!on && was) {
          stopElapsed();
          const card = $("dreamPending");
          if (card) card.remove();
          dreamJustFinished = true;
          // The plate that just landed should announce itself; if the dream
          // failed and nothing landed, the empty hint comes back instead.
          const grid = $("dreamGrid");
          const empty = $("dreamEmpty");
          if (empty) empty.hidden = Boolean(grid && grid.children.length > 0);
        } else if (on) {
          // Still dreaming: repair the placeholder after any re-render.
          ensurePendingCard();
        }
      }

      /** The placeholder plate sits in the slot the finished dream will take. */
      function ensurePendingCard() {
        const grid = $("dreamGrid");
        if (!grid) return;
        if ($("dreamPending")) return;
        const card = document.createElement("article");
        card.className = "card is-pending";
        card.id = "dreamPending";
        card.innerHTML =
          '<div class="img-wrap">' +
          '<div class="pending-field" aria-hidden="true"></div>' +
          '<div class="pending-glow" aria-hidden="true"></div>' +
          '<div class="pending-scan" aria-hidden="true"></div>' +
          '<div class="pending-label">' +
          '<span role="status" id="dreamPendingCaption"></span>' +
          '<span class="pending-elapsed" id="dreamElapsed" aria-hidden="true">0s</span>' +
          '</div>' +
          '<div class="badge-row"><span class="badge pending">REM</span></div>' +
          '<div class="pending-bar" aria-hidden="true"></div>' +
          "</div>" +
          '<div class="card-body">' +
          '<p class="monologue pending-copy"></p>' +
          '<div class="pending-lines" aria-hidden="true"><span></span><span></span><span></span></div>' +
          '<p class="trigger pending-hint"></p>' +
          "</div>";
        // Text goes in as textContent: no markup and no language assumptions
        // leaking through innerHTML.
        const caption = card.querySelector("#dreamPendingCaption");
        if (caption) caption.textContent = I18N.dreamPendingTitle;
        const copy = card.querySelector(".pending-copy");
        if (copy) copy.textContent = I18N.dreamPendingDesc;
        const hint = card.querySelector(".pending-hint");
        if (hint) hint.textContent = I18N.dreamPendingHint;
        tickElapsed(card);
        grid.prepend(card);
      }

      function tickElapsed(root) {
        const el = (root || document).querySelector("#dreamElapsed");
        if (!el) return;
        const secs = Math.max(0, Math.round((Date.now() - dreamStartedAt) / 1000));
        el.textContent = secs + "s";
      }

      // Honest progress: the seconds really elapsed, never a fake percentage.
      function startElapsed() {
        stopElapsed();
        dreamElapsedTimer = setInterval(() => tickElapsed(null), 1000);
      }

      function stopElapsed() {
        if (dreamElapsedTimer) {
          clearInterval(dreamElapsedTimer);
          dreamElapsedTimer = 0;
        }
      }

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

      /** Ids + states only: everything else on a card is immutable once saved. */
      function dreamSignature(dreams) {
        return (dreams || [])
          .map((d) => [d.id, d.uploadState, d.uploadError || "", d.specimenUrl || ""].join("~"))
          .join("|");
      }

      function renderDreams(dreams) {
        const grid = $("dreamGrid");
        const empty = $("dreamEmpty");
        const list = dreams || [];

        // Polling every 15s used to rebuild the whole grid, which restarted the
        // placeholder's scan line mid-dream. Repaint only on a real change.
        const signature = dreamSignature(list);
        if (signature === lastDreamSignature) return;

        // Keep the live placeholder node across the rebuild so its animation
        // (and its elapsed clock) survives the repaint.
        const pending = $("dreamPending");
        if (pending) pending.remove();
        lastDreamSignature = signature;
        const born = dreamJustFinished;
        dreamJustFinished = false;

        if (list.length === 0) {
          grid.innerHTML = "";
          if (pending) grid.prepend(pending);
          empty.hidden = Boolean(pending);
          return;
        }
        empty.hidden = true;
        grid.innerHTML = list.map((d) => {
          const stateClass = d.uploadState || "local";
          const errNote = d.uploadError
            ? \`<div class="meta" style="color:var(--danger);">\${escapeHtml(d.uploadError)}</div>\`
            : "";
          const imgTag =
            '<img src="api/images/' + encodeURIComponent(d.id) + '" alt="Dream ' + escapeHtml(d.id) + '" loading="lazy" />';
          // Uploaded dreams open their public specimen page; local-only ones are not links.
          const media = d.specimenUrl
            ? '<a class="img-link" href="' + escapeHtml(d.specimenUrl) + '" data-external="' + escapeHtml(d.specimenUrl) + '" target="_blank" rel="noopener">' + imgTag + '</a>'
            : imgTag;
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
        if (born) {
          const first = grid.firstElementChild;
          if (first) first.classList.add("born");
        }
        if (pending) grid.prepend(pending);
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
        list.innerHTML = frags.slice().reverse().map((f) => {
          // One row per conversation; later turns folded in are shown as ×N.
          const folded = Number(f.samples) > 1 ? \` · ×\${Number(f.samples)}\` : "";
          return \`
          <li class="frag-item">
            <span class="frag-meta">\${escapeHtml(formatLocalClock(f.timestamp))} · \${escapeHtml(f.agent)} · \${escapeHtml(f.model)}\${f.cwdHint ? " · " + escapeHtml(f.cwdHint) : ""}\${folded}</span>
            <span>\${escapeHtml(f.summary)}</span>
          </li>
        \`;
        }).join("");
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
        applySensitivityChoice(cfg);
        $("sensitivityDetail").textContent = I18N.sensitivityDetail
          .replace("{traces}", String(cfg.minFragments))
          .replace("{sessions}", String(cfg.minSessions))
          .replace("{span}", String(cfg.minSpanMinutes))
          .replace("{idle}", String(cfg.idleMinutes));
        $("cfgMaxPerDay").value = cfg.maxDreamsPerDay;
      }

      // Normally the select holds exactly the three presets. A hand-tuned config
      // (the gates are still settable through api/config) matches none of them,
      // so it gets a one-off option instead of being silently snapped to the
      // nearest preset — and picking it back to a preset is how you undo it.
      function applySensitivityChoice(cfg) {
        const select = $("cfgSensitivity");
        const choice = sensitivityOf(cfg);
        const existing = select.querySelector('option[value="custom"]');
        if (choice === "custom" && !existing) {
          const option = document.createElement("option");
          option.value = "custom";
          option.textContent = I18N.sensitivityCustom;
          select.appendChild(option);
        } else if (choice !== "custom" && existing) {
          existing.remove();
        }
        select.value = choice;
      }

      function sensitivityOf(cfg) {
        for (const name of Object.keys(SENSITIVITY_PRESETS)) {
          const p = SENSITIVITY_PRESETS[name];
          if (p.minFragments === cfg.minFragments &&
              p.minSessions === cfg.minSessions &&
              p.minSpanMinutes === cfg.minSpanMinutes &&
              p.idleMinutes === cfg.idleMinutes &&
              p.sessionGapMinutes === cfg.sessionGapMinutes) {
            return name;
          }
        }
        return "custom";
      }

      async function loadState() {
        try {
          const data = await api("api/state");
          const st = data.status;
          const cfg = data.config;
          populateConfig(cfg, data.magpieDefaults);
          // One entry per conversation now, so the tile reports breadth
          // (conversations) and substance (folded-in samples) separately.
          $("valFragments").textContent = \`\${st.sessionCount} conv · \${st.sampleCount} traces\`;
          $("valToday").textContent = \`\${st.todayDreamCount} / \${cfg.maxDreamsPerDay}\`;
          $("valUploadMode").textContent = cfg.autoUploadEnabled ? "AUTO UPLOAD" : "LOCAL FIRST";
          // The button label/disabled state and the DREAMING chip all live in
          // one place; a click that already locked the button is never undone
          // by a status snapshot taken before it.
          applyDreaming(Boolean(st.synthesizing) || dreamLock);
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
            // The plate links to its public specimen page, e.g. /specimen/33edba3d
            const media = detailUrl
              ? '<a class="img-link" href="' + escapeHtml(detailUrl) + '" data-external="' + escapeHtml(detailUrl) + '" target="_blank" rel="noopener">' + imgTag + '</a>'
              : imgTag;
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

      // Trigger REM sleep now. The POST does not answer until the dream is
      // finished (10–30s), so everything the user sees during that window has
      // to be set up front — and locked, so a stale poll can't unlock it.
      $("btnDreamNow").addEventListener("click", async () => {
        if (dreamInProgress()) return;
        dreamLock = true;
        applyDreaming(true);
        showToast(I18N.msgDreaming, "");
        try {
          await api("api/dream", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
          dreamLock = false;
          showToast(I18N.msgDreamDone, "ok");
          // loadState() turns the dreaming cues off and reveals the new plate.
          await loadState();
        } catch (err) {
          dreamLock = false;
          // Ask the server what actually happened before crying failure: the
          // ambient scheduler may have won the race (409), or the request may
          // have died while the dream kept rendering behind it.
          await loadState();
          if (dreaming) {
            showToast(I18N.msgDreamRunning, "");
          } else {
            showToast(I18N.msgDreamFail + err.message, "error");
          }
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

      // The sidebar is a sandboxed iframe WITHOUT allow-popups. That blocks two
      // things, not one: a plain target="_blank" navigation, and window.open()
      // — the latter is what logs "Blocked opening ... allow-popups is not
      // set". So a popup is only ever attempted from a top-level page (a real
      // browser tab on remote magpie web); everywhere else, including the
      // desktop Wails webview serving from wails.localhost, the click goes
      // straight to the host, which opens the OS browser.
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

      function isEmbeddedFrame() {
        try {
          return window.self !== window.top;
        } catch {
          // Cross-origin ancestor: reading window.top threw, so we are framed.
          return true;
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
        if (!isEmbeddedFrame() && !isLocalHostname(location.hostname)) {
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
            // A custom selection (hand-tuned via api/config) maps to no preset,
            // so nothing is sent and the gates stay exactly as they are.
            ...(SENSITIVITY_PRESETS[$("cfgSensitivity").value] || {}),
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

      // An ambient dream starts with nobody clicking, so the page has to notice
      // on its own. api/health carries the same status without the dream
      // list, and a 3s beat means the button is never offered mid-synthesis.
      let statusSeq = 0;
      async function pollDreaming() {
        if (document.hidden) return;
        const seq = ++statusSeq;
        try {
          const data = await api("api/health");
          if (seq !== statusSeq) return;
          const st = (data && data.status) || {};
          const on = Boolean(st.synthesizing) || dreamLock;
          const finished = dreaming && !on;
          applyDreaming(on);
          // The dream is done: pull the plate that just landed (and the new
          // fragment buffer) rather than waiting for the 15s full poll.
          if (finished) await loadState();
        } catch {
          // A missed beat is not worth a toast; the full poll reports errors.
        }
      }
      setInterval(pollDreaming, 3000);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) return;
        void pollDreaming();
        if (currentTab === "journal") void loadState();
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
