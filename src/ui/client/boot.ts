import type { LocalDream, MemoryFragment, PluginConfig, PublicSpecimen, RuntimeStatus } from "../../types.ts";
import type { UiStrings } from "../i18n.ts";

export interface SensitivityPreset {
  minFragments: number;
  minSessions: number;
  minSpanMinutes: number;
  idleMinutes: number;
  sessionGapMinutes: number;
}

export interface BootConfig {
  i18n: UiStrings;
  sensitivityPresets: Record<string, SensitivityPreset>;
  clientToken: string;
  clientTokenParam: string;
  /** The service build this document was rendered from. */
  buildId?: string;
}

export interface StateResponse {
  /** The service's current build; differs from BOOT.buildId after a reload. */
  build?: string;
  status: RuntimeStatus;
  config: PluginConfig;
  magpieDefaults?: { imageModel?: string };
  dreams?: LocalDream[];
  fragments?: MemoryFragment[];
}

export interface HealthResponse {
  ok: boolean;
  build?: string;
  status?: RuntimeStatus;
}

export interface GalleryResponse {
  dreams?: PublicSpecimen[];
  page?: number;
  totalPages?: number;
}

export interface ModelsResponse {
  models?: Array<{ id: string; kind?: string }>;
}

export interface UploadResponse {
  dream?: { specimenCode?: string };
}

export interface EmpathyResponse {
  empathyCount?: number;
}

function readBootConfig(): BootConfig {
  const el = document.getElementById("boot-config");
  if (!el || !el.textContent) {
    throw new Error("Missing #boot-config");
  }
  return JSON.parse(el.textContent) as BootConfig;
}

export const BOOT = readBootConfig();
export const I18N = BOOT.i18n;
export const SENSITIVITY_PRESETS = BOOT.sensitivityPresets;

export function $<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

/**
 * One full turn of the reload icon, in ms. Keep in sync with the `spin`
 * animation duration in styles.css. A refresh that finishes faster than this
 * still spins for a whole revolution, so the feedback is actually visible
 * instead of flickering for two frames.
 */
const RELOAD_SPIN_MIN_MS = 900;

interface ReloadSpinState {
  pending: number;
  startedAt: number;
  stopTimer: number | undefined;
}

const reloadSpinStates = new WeakMap<HTMLButtonElement, ReloadSpinState>();

/**
 * Spin a button's reload icon while `task` runs — and always for at least one
 * full revolution, even when the request comes back almost instantly. Only
 * `transform` animates, so the icon's footprint (and the button's width) never
 * changes. Concurrent clicks share one spinner; the minimum is measured from
 * the first click, so a rapid burst cannot stretch the spin indefinitely.
 */
export async function withReloadSpin<T>(id: string, task: () => Promise<T>): Promise<T> {
  const btn = $<HTMLButtonElement>(id);
  if (!btn) return task();

  let state = reloadSpinStates.get(btn);
  if (!state) {
    state = { pending: 0, startedAt: 0, stopTimer: undefined };
    reloadSpinStates.set(btn, state);
  }

  if (state.pending === 0) {
    // A previous batch may still have a stop timer in flight; cancel it so
    // this new burst owns when the spinner comes down.
    if (state.stopTimer !== undefined) {
      clearTimeout(state.stopTimer);
      state.stopTimer = undefined;
    }
    state.startedAt = Date.now();
    btn.classList.add("is-loading");
    btn.setAttribute("aria-busy", "true");
  }
  state.pending += 1;

  const stop = () => {
    state!.pending -= 1;
    if (state!.pending > 0) return;

    // Hold until the icon has completed at least one revolution. If the task
    // itself already took longer, bring it down now.
    const elapsed = Date.now() - state!.startedAt;
    const remain = Math.max(0, RELOAD_SPIN_MIN_MS - elapsed);
    const finish = () => {
      btn.classList.remove("is-loading");
      btn.setAttribute("aria-busy", "false");
      state!.stopTimer = undefined;
    };
    if (remain === 0) {
      finish();
    } else {
      state!.stopTimer = window.setTimeout(finish, remain);
    }
  };

  try {
    return await task();
  } finally {
    stop();
  }
}

export type Child = Node | string | number | false | null | undefined;

export interface ElementProps {
  className?: string;
  id?: string;
  text?: string;
  disabled?: boolean;
  hidden?: boolean;
  attrs?: Record<string, string | number | boolean | undefined>;
  dataset?: Record<string, string | undefined>;
  style?: Partial<CSSStyleDeclaration>;
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (ev: HTMLElementEventMap[K]) => void }>;
}

/**
 * Safe DOM element builder. Text always goes through `createTextNode` / `textContent`,
 * avoiding manual `innerHTML` string concatenation and escaping bugs.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: ElementProps | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.className) el.className = props.className;
    if (props.id) el.id = props.id;
    if (props.text !== undefined) el.textContent = props.text;
    if (props.disabled !== undefined && "disabled" in el) {
      (el as HTMLButtonElement).disabled = props.disabled;
    }
    if (props.hidden !== undefined) el.hidden = props.hidden;
    if (props.attrs) {
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v === undefined || v === false) continue;
        el.setAttribute(k, v === true ? "" : String(v));
      }
    }
    if (props.dataset) {
      for (const [k, v] of Object.entries(props.dataset)) {
        if (v !== undefined) el.dataset[k] = v;
      }
    }
    if (props.style) {
      Object.assign(el.style, props.style);
    }
    if (props.on) {
      for (const [ev, handler] of Object.entries(props.on)) {
        if (handler) el.addEventListener(ev, handler as EventListener);
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.appendChild(typeof child === "string" || typeof child === "number" ? document.createTextNode(String(child)) : child);
  }
  return el;
}

// The service emits UTC ISO strings; everything on screen must be the
// host's local clock, otherwise "next REM window" reads hours off.
export function formatLocalStamp(iso: string | null | undefined): string {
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

export function formatLocalClock(iso: string | null | undefined): string {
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
