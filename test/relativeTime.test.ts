import { describe, expect, test } from "bun:test";
import { formatRelativeWindow } from "../src/ui/relativeTime.ts";

const ZH = {
  nextWindowReady: "窗口已就绪",
  nextWindowSoon: "不到 1 分钟",
  nextWindowMinutes: "{n} 分钟后",
  nextWindowHours: "{h} 小时 {m} 分钟后",
  nextWindowHoursOnly: "{h} 小时后",
};

const NOW = Date.parse("2026-12-15T12:00:00.000Z");
const inMs = (ms: number) => new Date(NOW + ms).toISOString();

describe("next REM window countdown", () => {
  test("missing or malformed deadlines stay blank", () => {
    expect(formatRelativeWindow(null, NOW, ZH)).toBe("");
    expect(formatRelativeWindow("not-a-date", NOW, ZH)).toBe("");
  });

  test("a passed deadline reads as ready, not a negative countdown", () => {
    expect(formatRelativeWindow(inMs(-5_000), NOW, ZH)).toBe("窗口已就绪");
    expect(formatRelativeWindow(inMs(0), NOW, ZH)).toBe("窗口已就绪");
  });

  test("anything under a minute is honest about being under a minute", () => {
    expect(formatRelativeWindow(inMs(1_000), NOW, ZH)).toBe("不到 1 分钟");
    expect(formatRelativeWindow(inMs(59_999), NOW, ZH)).toBe("不到 1 分钟");
  });

  test("minute values round up so the countdown never stalls on zero", () => {
    expect(formatRelativeWindow(inMs(60_000), NOW, ZH)).toBe("1 分钟后");
    expect(formatRelativeWindow(inMs(60_001), NOW, ZH)).toBe("2 分钟后");
    expect(formatRelativeWindow(inMs(9 * 60_000), NOW, ZH)).toBe("9 分钟后");
  });

  test("long waits collapse into hours without a trailing zero-minute tail", () => {
    expect(formatRelativeWindow(inMs(60 * 60_000), NOW, ZH)).toBe("1 小时后");
    expect(formatRelativeWindow(inMs(90 * 60_000), NOW, ZH)).toBe("1 小时 30 分钟后");
    expect(formatRelativeWindow(inMs(26 * 60 * 60_000), NOW, ZH)).toBe("26 小时后");
  });

  test("a hot-reloaded page with stale i18n still renders, never throws", () => {
    const stale = {} as typeof ZH; // old HTML blob has none of the new keys
    expect(formatRelativeWindow(inMs(-1_000), NOW, stale)).toBe("window ready");
    expect(formatRelativeWindow(inMs(10_000), NOW, stale)).toBe("in under 1 min");
    expect(formatRelativeWindow(inMs(5 * 60_000), NOW, stale)).toBe("in 5 min");
    expect(formatRelativeWindow(inMs(90 * 60_000), NOW, stale)).toBe("in 1h 30m");
    expect(formatRelativeWindow(inMs(2 * 60 * 60_000), NOW, stale)).toBe("in 2h");
  });
});
