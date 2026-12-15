/**
 * Countdown text for the next REM window.
 *
 * The scheduler emits an absolute ISO deadline. Rendering that verbatim makes
 * the user do the subtraction themselves; a relative countdown answers the
 * question actually being asked ("how long until?"). Pure on purpose — the
 * dashboard repaints it on its own timer, independent of the 15s state poll.
 */

export interface RelativeWindowStrings {
  /** Deadline passed but the status snapshot has not flipped yet. */
  nextWindowReady: string;
  /** Less than a minute left. */
  nextWindowSoon: string;
  /** "{n} minutes" — keep the unit terse in both languages. */
  nextWindowMinutes: string;
  /** "{h}h {m}m" form for long waits. */
  nextWindowHours: string;
  /** Whole-hour form, so we never print "2 小时 0 分钟后". */
  nextWindowHoursOnly: string;
}

/**
 * Last-resort copy for a page whose bundled JS is newer than the i18n blob
 * baked into its HTML. That happens during hot reload: the process keeps the
 * old `UI_STRINGS` in memory while `getAppJs()` rebuilds from disk. A missing
 * key must never take the whole dashboard down — the next full reload fixes
 * it, and until then the countdown just speaks a little English.
 */
const FALLBACK: RelativeWindowStrings = {
  nextWindowReady: "window ready",
  nextWindowSoon: "in under 1 min",
  nextWindowMinutes: "in {n} min",
  nextWindowHours: "in {h}h {m}m",
  nextWindowHoursOnly: "in {h}h",
};

function text(value: string | undefined, fallback: string): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

/**
 * Convert an ISO deadline into a short relative hint.
 *
 * Rounds **up** to the next minute: "0 分钟后" reads as broken, while
 * "不到 1 分钟" is honest for anything under a minute, including the few
 * seconds where the deadline has technically passed but the next status
 * snapshot has not arrived yet.
 */
export function formatRelativeWindow(
  iso: string | null | undefined,
  nowMs: number,
  s: RelativeWindowStrings,
): string {
  if (!iso) return "";
  const target = Date.parse(iso);
  if (!Number.isFinite(target)) return "";

  const diffMs = target - nowMs;
  if (diffMs <= 0) return text(s?.nextWindowReady, FALLBACK.nextWindowReady);

  const minutes = Math.ceil(diffMs / 60_000);
  // `Math.ceil` keeps 60.001s from reading "1 分钟后" for a full second.
  // Exactly 60s, however, is a real minute — show it as one.
  if (minutes <= 1 && diffMs < 60_000) {
    return text(s?.nextWindowSoon, FALLBACK.nextWindowSoon);
  }
  if (minutes < 60) {
    return text(s?.nextWindowMinutes, FALLBACK.nextWindowMinutes).replace("{n}", String(minutes));
  }

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) {
    return text(s?.nextWindowHoursOnly, FALLBACK.nextWindowHoursOnly).replace("{h}", String(hours));
  }
  return text(s?.nextWindowHours, FALLBACK.nextWindowHours)
    .replace("{h}", String(hours))
    .replace("{m}", String(rest));
}
