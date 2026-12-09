import fs from "node:fs";
import path from "node:path";
import {
  CLIENT_TOKEN_PARAM,
  DEFAULT_CYBER_DREAM_URL,
  DREAM_SENSITIVITY_PRESETS,
  MAX_DREAMS_PER_DAY,
} from "../config.ts";
import { UI_STRINGS, type UiLang, type UiStrings } from "./i18n.ts";

const UI_DIR = import.meta.dir;
const HTML_TEMPLATE_PATH = path.join(UI_DIR, "index.html");
const CSS_PATH = path.join(UI_DIR, "styles.css");
const CLIENT_ENTRY_PATH = path.join(UI_DIR, "client", "main.ts");

let cachedTemplate: string | null = null;
let cachedCss: string | null = null;
let cachedJsPromise: Promise<string> | null = null;

function readTemplate(): string {
  if (!cachedTemplate) {
    cachedTemplate = fs.readFileSync(HTML_TEMPLATE_PATH, "utf8");
  }
  return cachedTemplate;
}

/**
 * Escape a value that lands inside an HTML attribute in the template.
 */
function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Escape `<` inside inline JSON `<script>` blocks so `</script>` cannot break out.
 */
function safeInlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Self-contained Voight-Kampff Cyberpunk Dream Journal UI served by the local
 * Bun service. Uses strictly relative `api/...`, `app.css`, and `app.js` paths
 * so it works identically on `127.0.0.1:<port>` (desktop) and
 * `/_magpie/service/<token>/` (magpie web).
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
  const bootConfig = safeInlineJson({
    i18n: t,
    sensitivityPresets: DREAM_SENSITIVITY_PRESETS,
    clientToken,
    clientTokenParam: CLIENT_TOKEN_PARAM,
  });

  return readTemplate().replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (raw, key: string) => {
    if (key === "htmlLang") return t.htmlLang;
    if (key === "homeUrl") return homeUrl;
    if (key === "maxDreamsPerDay") return String(MAX_DREAMS_PER_DAY);
    if (key === "bootConfig") return bootConfig;
    if (key.startsWith("t.")) {
      const prop = key.slice(2) as keyof UiStrings;
      return escapeAttr(t[prop] ?? "");
    }
    return raw;
  });
}

export function getAppCss(): string {
  if (!cachedCss) {
    cachedCss = fs.readFileSync(CSS_PATH, "utf8");
  }
  return cachedCss;
}

export function getAppJs(): Promise<string> {
  if (!cachedJsPromise) {
    cachedJsPromise = (async () => {
      const result = await Bun.build({
        entrypoints: [CLIENT_ENTRY_PATH],
        target: "browser",
        minify: false,
      });
      if (!result.success) {
        const errors = result.logs.map((l) => l.message).join("; ");
        cachedJsPromise = null;
        throw new Error(`Failed to bundle client UI: ${errors}`);
      }
      const output = result.outputs[0];
      if (!output) {
        cachedJsPromise = null;
        throw new Error("Failed to bundle client UI: empty build output");
      }
      return await output.text();
    })();
  }
  return cachedJsPromise;
}
