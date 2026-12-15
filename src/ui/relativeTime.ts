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
  if (diffMs <= 0) return s.nextWindowReady;

  const minutes = Math.ceil(diffMs / 60_000);
  // `Math.ceil` keeps 60.001s from reading "1 分钟后" for a full second.
  // Exactly 60s, however, is a real minute — show it as one.
  if (minutes <= 1 && diffMs < 60_000) return s.nextWindowSoon;
  if (minutes < 60) return s.nextWindowMinutes.replace("{n}", String(minutes));

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return s.nextWindowHoursOnly.replace("{h}", String(hours));
  return s.nextWindowHours
    .replace("{h}", String(hours))
    .replace("{m}", String(rest));
}
