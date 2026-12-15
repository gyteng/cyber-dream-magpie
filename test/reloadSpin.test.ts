import { beforeEach, describe, expect, test } from "bun:test";

// boot.ts reads #boot-config at import time and touches document/window inside
// withReloadSpin. Stand up just enough DOM before the dynamic import so the
// spinner logic can be exercised without a full browser.
class FakeClassList {
  private names = new Set<string>();
  add(name: string) { this.names.add(name); }
  remove(name: string) { this.names.delete(name); }
  contains(name: string) { return this.names.has(name); }
}

class FakeButton {
  classList = new FakeClassList();
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k); }
}

const buttons = new Map<string, FakeButton>();
const fakeDocument = {
  getElementById(id: string) {
    if (id === "boot-config") {
      return { textContent: JSON.stringify({ i18n: {}, sensitivityPresets: {} }) };
    }
    return buttons.get(id) ?? null;
  },
  createElement() { throw new Error("not used by spin tests"); },
  createTextNode() { throw new Error("not used by spin tests"); },
};
(globalThis as any).document = fakeDocument;
(globalThis as any).window = {
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
};

const { withReloadSpin } = await import("../src/ui/client/boot.ts");

function makeButton(id: string): FakeButton {
  const btn = new FakeButton();
  buttons.set(id, btn);
  return btn;
}

const resolved = async () => undefined;

describe("reload icon spin", () => {
  beforeEach(() => buttons.clear());

  test("spins for a full revolution even when the request is instant", async () => {
    const btn = makeButton("btnA");
    await withReloadSpin("btnA", resolved);
    // Still spinning right after a 0ms task: the minimum hold is in force.
    expect(btn.classList.contains("is-loading")).toBe(true);
    expect(btn.getAttribute("aria-busy")).toBe("true");
  });

  test("stops after the minimum window has elapsed", async () => {
    const btn = makeButton("btnB");
    await withReloadSpin("btnB", resolved);
    await new Promise((r) => setTimeout(r, 1000));
    expect(btn.classList.contains("is-loading")).toBe(false);
    expect(btn.getAttribute("aria-busy")).toBe("false");
  });

  test("a slow task is not held any longer than it runs", async () => {
    const btn = makeButton("btnC");
    await withReloadSpin("btnC", async () => {
      await new Promise((r) => setTimeout(r, 1000));
    });
    // Task already exceeded the 900ms minimum; stopTimer must be clear.
    expect(btn.classList.contains("is-loading")).toBe(false);
  });

  test("a task that throws still releases the spinner", async () => {
    const btn = makeButton("btnD");
    await expect(
      withReloadSpin("btnD", async () => { throw new Error("boom"); }),
    ).rejects.toThrow("boom");
    await new Promise((r) => setTimeout(r, 1000));
    expect(btn.classList.contains("is-loading")).toBe(false);
  });

  test("concurrent refreshes share one spin measured from the first click", async () => {
    const btn = makeButton("btnE");
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const first = withReloadSpin("btnE", () => gate);
    await Promise.resolve();
    const second = withReloadSpin("btnE", resolved);
    release();
    await Promise.all([first, second]);
    // Minimum is anchored to the first click, so it must be down by ~1s,
    // not stretched by a second click that started later.
    await new Promise((r) => setTimeout(r, 1000));
    expect(btn.classList.contains("is-loading")).toBe(false);
  });
});
