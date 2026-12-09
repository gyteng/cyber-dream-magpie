import type { LocalDream, MemoryFragment, PluginConfig } from "../../../types.ts";
import { api } from "../api.ts";
import { $, formatLocalClock, formatLocalStamp, h, I18N, type StateResponse, type UploadResponse } from "../boot.ts";
import {
  applyDreaming,
  consumeDreamJustFinished,
  dreamInProgress,
  getDreamLock,
  isDreaming,
  setCachedConfig,
  setDreamLock,
} from "../dreamState.ts";
import { hideToast, showToast } from "../toast.ts";

let lastDreamSignature: string | null = null;
/** The background error already announced, so polling doesn't re-toast it. */
let shownStateError = "";

/** Ids + states only: everything else on a card is immutable once saved. */
function dreamSignature(dreams: LocalDream[] | undefined): string {
  return (dreams || [])
    .map((d) => [d.id, d.uploadState, d.uploadError || "", d.specimenUrl || ""].join("~"))
    .join("|");
}

function buildDreamCard(d: LocalDream): HTMLElement {
  const stateClass = d.uploadState || "local";
  const imgTag = h("img", {
    attrs: {
      src: "api/images/" + encodeURIComponent(d.id),
      alt: "Dream " + d.id,
      loading: "lazy",
    },
  });

  // Uploaded dreams open their public specimen page; local-only ones are not links.
  const media = d.specimenUrl
    ? h(
        "a",
        {
          className: "img-link",
          dataset: { external: d.specimenUrl },
          attrs: {
            href: d.specimenUrl,
            target: "_blank",
            rel: "noopener",
          },
        },
        imgTag,
      )
    : imgTag;

  const canUpload = !d.specimenUrl && (stateClass === "local" || stateClass === "failed");

  // "approved" is the resting state of nearly every dream that made it to
  // the archive, so a plate that says so on every card carries no signal at
  // all — it just puts a stamp on the picture. The corner badge is reserved
  // for states that ask for something: not uploaded yet, in flight, failed,
  // or curated. An approved dream shows nothing and lets the image breathe.
  const showBadge = stateClass !== "approved";

  return h(
    "article",
    { className: "card" },
    h(
      "div",
      { className: "img-wrap" },
      media,
      showBadge
        ? h(
            "div",
            { className: "badge-row" },
            h("span", {
              className: `badge ${stateClass}`,
              text: stateClass.toUpperCase(),
            }),
          )
        : null,
    ),
    h(
      "div",
      { className: "card-body" },
      h("p", { className: "monologue", text: `“${d.dreamMonologue}”` }),
      h("p", { className: "trigger", text: d.triggerFragment }),
      d.uploadError
        ? h("div", {
            className: "meta",
            style: { color: "var(--danger)" },
            text: d.uploadError,
          })
        : null,
      h(
        "div",
        { className: "meta card-date" },
        h("span", { text: formatLocalStamp(d.createdAt) }),
      ),
      canUpload
        ? h(
            "div",
            { className: "card-actions", style: { marginTop: "4px" } },
            h("button", {
              className: "btn",
              text: I18N.btnUpload,
              dataset: { upload: d.id },
            }),
          )
        : null,
    ),
  );
}

export function renderDreams(dreams: LocalDream[] | undefined): void {
  const grid = $("dreamGrid");
  const empty = $("dreamEmpty");
  if (!grid || !empty) return;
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
  const born = consumeDreamJustFinished();

  grid.replaceChildren(...list.map(buildDreamCard));
  if (list.length === 0) {
    if (pending) grid.prepend(pending);
    empty.hidden = Boolean(pending);
    return;
  }

  empty.hidden = true;
  if (born && grid.firstElementChild) {
    grid.firstElementChild.classList.add("born");
  }
  if (pending) grid.prepend(pending);
}

export function renderFragments(frags: MemoryFragment[] | undefined): void {
  const list = $("fragList");
  const empty = $("fragEmpty");
  if (!list || !empty) return;
  if (!frags || frags.length === 0) {
    list.replaceChildren();
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  const items = frags
    .slice()
    .reverse()
    .map((f) => {
      // One row per conversation; later turns folded in are shown as ×N.
      const folded = Number(f.samples) > 1 ? ` · ×${Number(f.samples)}` : "";
      const meta = `${formatLocalClock(f.timestamp)} · ${f.agent} · ${f.model}${f.cwdHint ? " · " + f.cwdHint : ""}${folded}`;
      return h(
        "li",
        { className: "frag-item" },
        h("span", { className: "frag-meta", text: meta }),
        h("span", { text: f.summary }),
      );
    });
  list.replaceChildren(...items);
}

export async function loadState(
  onConfigLoaded: (cfg: PluginConfig, magpieDefaults?: { imageModel?: string }) => void,
): Promise<void> {
  try {
    const data = await api<StateResponse>("api/state");
    const st = data.status;
    const cfg = data.config;
    setCachedConfig(cfg);
    onConfigLoaded(cfg, data.magpieDefaults);

    // One entry per conversation now, so the tile reports breadth
    // (conversations) and substance (folded-in samples) separately.
    const valFragments = $("valFragments");
    if (valFragments) valFragments.textContent = `${st.sessionCount} conv · ${st.sampleCount} traces`;
    const valToday = $("valToday");
    if (valToday) valToday.textContent = `${st.todayDreamCount} / ${cfg.maxDreamsPerDay}`;
    const valUploadMode = $("valUploadMode");
    if (valUploadMode) valUploadMode.textContent = cfg.autoUploadEnabled ? "AUTO UPLOAD" : "LOCAL FIRST";

    // The button label/disabled state and the DREAMING chip all live in
    // one place; a click that already locked the button is never undone
    // by a status snapshot taken before it.
    applyDreaming(Boolean(st.synthesizing) || getDreamLock());

    // A failed synthesis keeps every gate satisfied, so say out loud that
    // the automatic retry is backing off — one toast is not enough to
    // explain a panel that looks ready but never fires.
    const retryNote = st.failureStreak
      ? I18N.retryHint.replace("{n}", String(st.failureStreak))
      : "";
    const nextHintText =
      (st.nextEligibleAt ? I18N.nextHintPrefix + formatLocalStamp(st.nextEligibleAt) : "") +
      retryNote;
    for (const hintId of ["nextHint", "nextHintStrip"]) {
      const nextHint = $(hintId);
      if (nextHint) nextHint.textContent = nextHintText;
    }
    // The narrow strip mirrors only the two signals that change as events:
    // the REM state and today's quota. Trace counts and archive mode are
    // configuration, so they stay in the full telemetry panel instead.
    const stripState = $("stripState");
    if (stripState) stripState.textContent = $("valState")?.textContent || "STANDBY";
    const stripToday = $("stripToday");
    if (stripToday) stripToday.textContent = $("valToday")?.textContent || "0 / 1";

    // Status polls every 15s; announce a given error once, not every time.
    if (st.lastError) {
      if (st.lastError !== shownStateError) {
        shownStateError = st.lastError;
        showToast(st.lastError, "error");
      }
    } else if (shownStateError) {
      shownStateError = "";
      if ($("toast")?.classList.contains("error")) hideToast();
    }

    renderDreams(data.dreams);
    renderFragments(data.fragments);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    showToast(I18N.msgStateFail + message, "error");
  }
}

export function bindJournalEvents(reloadState: () => Promise<void>): void {
  // Trigger REM sleep now. The POST does not answer until the dream is
  // finished (10–30s), so everything the user sees during that window has
  // to be set up front — and locked, so a stale poll can't unlock it.
  const triggerDream = async () => {
    if (dreamInProgress()) return;
    setDreamLock(true);
    applyDreaming(true);
    showToast(I18N.msgDreaming, "");
    try {
      await api("api/dream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      setDreamLock(false);
      showToast(I18N.msgDreamDone, "ok");
      // loadState() turns the dreaming cues off and reveals the new plate.
      await reloadState();
    } catch (err) {
      setDreamLock(false);
      // Ask the server what actually happened before crying failure: the
      // ambient scheduler may have won the race (409), or the request may
      // have died while the dream kept rendering behind it.
      await reloadState();
      if (isDreaming()) {
        showToast(I18N.msgDreamRunning, "");
      } else {
        const message = err instanceof Error ? err.message : String(err);
        showToast(I18N.msgDreamFail + message, "error");
      }
    }
  };

  for (const btnId of ["btnDreamNow", "btnDreamNowStrip"]) {
    $(btnId)?.addEventListener("click", () => void triggerDream());
  }

  for (const btnId of ["btnRefresh", "btnRefreshStrip"]) {
    $(btnId)?.addEventListener("click", () => void reloadState());
  }

  $("btnClearFragments")?.addEventListener("click", async () => {
    await api("api/fragments", { method: "DELETE" });
    showToast(I18N.msgBufferCleared, "ok");
    await reloadState();
  });

  $("dreamGrid")?.addEventListener("click", async (ev) => {
    const target = ev.target;
    if (!(target instanceof Element)) return;
    const uploadBtn = target.closest<HTMLButtonElement>("[data-upload]");
    if (!uploadBtn) return;
    const id = uploadBtn.dataset.upload;
    if (!id) return;
    uploadBtn.disabled = true;
    showToast(I18N.msgUploading, "ok");
    try {
      const res = await api<UploadResponse>("api/dreams/" + encodeURIComponent(id) + "/upload", {
        method: "POST",
      });
      const code = res.dream && res.dream.specimenCode ? res.dream.specimenCode : id;
      showToast(I18N.msgUploadOk + code, "ok");
      await reloadState();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      showToast(I18N.msgUploadFail + message, "error");
      uploadBtn.disabled = false;
      await reloadState();
    }
  });
}
