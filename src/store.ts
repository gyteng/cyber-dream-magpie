import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DEFAULT_CONFIG, mimeToExt, normalizeConfig } from "./config.ts";
import { similarity } from "./memory.ts";
import type {
  DreamKeyRecord,
  ImageBytes,
  LocalDream,
  MemoryFragment,
  PluginConfig,
  UploadState,
} from "./types.ts";

interface PersistedState {
  config: PluginConfig;
  fragments: MemoryFragment[];
  dreams: LocalDream[];
  dreamKey: DreamKeyRecord | null;
  lastActivityAt: string | null;
  lastDreamAt: string | null;
}

const MAX_FRAGMENTS = 64;
const MAX_DREAMS = 200;
const CLIENT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;
/** Later turns kept per conversation in `deltas`; the headline stays the first. */
const MAX_DELTAS = 3;
/** Above this Jaccard score a turn is a re-statement, not a new trace. */
const DELTA_DUPLICATE_SIMILARITY = 0.6;

/** One observed gateway response, ready to be folded into the buffer. */
export interface FragmentSample {
  agent: string;
  model: string;
  summary: string;
  cwdHint?: string;
  queryFingerprint: string;
  timestamp: string;
}

function loadOrCreateClientToken(dataDir: string): string {
  const tokenPath = path.join(dataDir, "client-token");
  try {
    const existing = fs.readFileSync(tokenPath, "utf8").trim();
    if (CLIENT_TOKEN_PATTERN.test(existing)) return existing;
  } catch {
    // Missing or unreadable; create below.
  }

  const token = randomUUID().replace(/-/g, "");
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    // Exclusive create avoids clobbering a token written concurrently by a sibling process.
    fs.writeFileSync(tokenPath, token, { encoding: "utf8", mode: 0o600, flag: "wx" });
    return token;
  } catch (err) {
    if (err && typeof err === "object" && (err as { code?: unknown }).code === "EEXIST") {
      try {
        const existing = fs.readFileSync(tokenPath, "utf8").trim();
        if (CLIENT_TOKEN_PATTERN.test(existing)) return existing;
      } catch {
        // Fall back to rewriting below if unreadable.
      }
      try {
        fs.writeFileSync(tokenPath, token, { encoding: "utf8", mode: 0o600 });
      } catch {
        // Fall back to in-memory token.
      }
    }
    return token;
  }
}

export class DreamStore {
  readonly dataDir: string;
  readonly imagesDir: string;
  private readonly statePath: string;
  private readonly clientToken: string;
  private state: PersistedState;

  constructor(dataDir: string, initialOverrides?: Partial<PluginConfig>) {
    this.dataDir = dataDir;
    this.imagesDir = path.join(dataDir, "images");
    this.statePath = path.join(dataDir, "state.json");
    fs.mkdirSync(this.imagesDir, { recursive: true });
    this.clientToken = loadOrCreateClientToken(this.dataDir);
    this.state = this.load(initialOverrides);
  }

  getClientToken(): string {
    return this.clientToken;
  }

  private load(initialOverrides?: Partial<PluginConfig>): PersistedState {
    const baseConfig = normalizeConfig(initialOverrides, DEFAULT_CONFIG);
    if (!fs.existsSync(this.statePath)) {
      return {
        config: baseConfig,
        fragments: [],
        dreams: [],
        dreamKey: null,
        lastActivityAt: null,
        lastDreamAt: null,
      };
    }

    try {
      const parsed = JSON.parse(fs.readFileSync(this.statePath, "utf8")) as Partial<PersistedState>;
      const mergedConfig = normalizeConfig(
        {
          ...parsed.config,
          // Keep host-assigned port when magpie explicitly passed one
          ...(initialOverrides?.port ? { port: initialOverrides.port } : {}),
        },
        baseConfig,
      );
      return {
        config: mergedConfig,
        fragments: Array.isArray(parsed.fragments) ? parsed.fragments.slice(-MAX_FRAGMENTS) : [],
        dreams: Array.isArray(parsed.dreams) ? parsed.dreams.slice(0, MAX_DREAMS) : [],
        dreamKey: parsed.dreamKey ?? null,
        lastActivityAt: typeof parsed.lastActivityAt === "string" ? parsed.lastActivityAt : null,
        lastDreamAt: typeof parsed.lastDreamAt === "string" ? parsed.lastDreamAt : null,
      };
    } catch {
      try {
        fs.copyFileSync(this.statePath, `${this.statePath}.corrupt.${Date.now()}`);
      } catch {
        // Ignore backup errors
      }
      return {
        config: baseConfig,
        fragments: [],
        dreams: [],
        dreamKey: null,
        lastActivityAt: null,
        lastDreamAt: null,
      };
    }
  }

  private save(): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.statePath}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), "utf8");
      fs.renameSync(tmp, this.statePath);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // Ignore cleanup errors
      }
      throw err;
    }
  }

  getConfig(): PluginConfig {
    return { ...this.state.config };
  }

  updateConfig(patch: Partial<Record<string, unknown>>): PluginConfig {
    const next = normalizeConfig(patch, this.state.config);
    if (JSON.stringify(next) === JSON.stringify(this.state.config)) {
      return this.getConfig();
    }
    this.state.config = next;
    this.save();
    return this.getConfig();
  }

  getFragments(): MemoryFragment[] {
    return [...this.state.fragments];
  }

  /**
   * Fold one gateway response into the buffer.
   *
   * One conversation produces one fragment: while the new sample's conversation
   * base and gap still match the last fragment, it bumps `samples` and (when the
   * turn really differs) appends a `delta` instead of allocating a new entry. An
   * agent tool loop re-sending the same query therefore costs one counter tick,
   * not four fragments. The headline `summary` is never overwritten — the first
   * trace of a conversation is what the conversation was about.
   *
   * Only the LAST fragment is considered, so this stays O(1) per response and
   * interleaved conversations naturally start a new fragment when they alternate.
   */
  recordFragment(sample: FragmentSample): MemoryFragment {
    const base = `${sample.agent}|${sample.model}|${sample.cwdHint ?? "-"}`;
    const last = this.state.fragments[this.state.fragments.length - 1];
    if (last && this.isSameConversation(last, base, sample)) {
      return this.foldSample(last, sample);
    }

    const fragment: MemoryFragment = {
      id: randomUUID(),
      timestamp: sample.timestamp,
      agent: sample.agent,
      model: sample.model,
      summary: sample.summary,
      ...(sample.cwdHint ? { cwdHint: sample.cwdHint } : {}),
      sessionKey: `${base}#${randomUUID().slice(0, 8)}`,
      sessionBase: base,
      samples: 1,
      deltas: [],
      lastSeenAt: sample.timestamp,
      ...(sample.queryFingerprint ? { lastQueryFp: sample.queryFingerprint } : {}),
    };

    this.state.fragments.push(fragment);
    if (this.state.fragments.length > MAX_FRAGMENTS) {
      this.state.fragments = this.state.fragments.slice(-MAX_FRAGMENTS);
    }
    this.state.lastActivityAt = sample.timestamp;
    this.save();
    return { ...fragment, deltas: [] };
  }

  /**
   * Same conversation = same base key, no longer than `sessionGapMinutes` apart,
   * and no older than `sessionMaxMinutes` from its first sample.
   */
  private isSameConversation(last: MemoryFragment, base: string, sample: FragmentSample): boolean {
    const separatedBy = Date.parse(sample.timestamp) - Date.parse(last.lastSeenAt ?? last.timestamp);
    if (!Number.isFinite(separatedBy)) return false;
    if (separatedBy > this.state.config.sessionGapMinutes * 60_000) return false;

    // A single client's traffic looks identical all day long (same agent, same
    // model, often no cwd), so "quiet for 30 minutes" is not the only thing that
    // ends a conversation — and a user who never goes quiet would otherwise stay
    // in session #1 forever, which makes the `minSessions` gate unreachable.
    // An episode therefore also ends once it has run longer than
    // `sessionMaxMinutes`, measured from its own first sample.
    const episodeAgeMs = Date.parse(sample.timestamp) - Date.parse(last.timestamp);
    if (!Number.isFinite(episodeAgeMs)) return false;
    if (episodeAgeMs > this.state.config.sessionMaxMinutes * 60_000) return false;

    if (last.sessionBase) return last.sessionBase === base;
    // Legacy fragment persisted before session bases existed: compare the three
    // fields the base key is derived from.
    return (
      last.agent === sample.agent &&
      last.model === sample.model &&
      (last.cwdHint ?? "-") === (sample.cwdHint ?? "-")
    );
  }

  private foldSample(last: MemoryFragment, sample: FragmentSample): MemoryFragment {
    last.samples = (last.samples ?? 1) + 1;
    last.lastSeenAt = sample.timestamp;

    // Deltas are gated on content, never on the query fingerprint: an agent tool
    // loop re-sends the same query but its later rounds are exactly where the
    // work gets described ("migrated X, deleted Y"), so keying on "the query
    // changed" would throw those away. A round that repeats itself is already
    // filtered by similarity — identical text scores 1.0.
    const roomLeft = (last.deltas?.length ?? 0) < MAX_DELTAS;
    if (roomLeft) {
      const known = [last.summary, ...(last.deltas ?? [])];
      const distinct = known.every(
        (previous) => similarity(sample.summary, previous) < DELTA_DUPLICATE_SIMILARITY,
      );
      if (distinct) last.deltas = [...(last.deltas ?? []), sample.summary];
    }

    if (sample.queryFingerprint) last.lastQueryFp = sample.queryFingerprint;

    this.state.lastActivityAt = sample.timestamp;
    this.save();
    return { ...last, deltas: [...(last.deltas ?? [])] };
  }

  clearFragments(): void {
    this.state.fragments = [];
    this.save();
  }

  getLastActivityAt(): string | null {
    return this.state.lastActivityAt;
  }

  getLastDreamAt(): string | null {
    return this.state.lastDreamAt;
  }

  getTodayDreamCount(now = new Date(), triggerFilter?: "auto" | "manual"): number {
    // "Today" means the host's local calendar day. Slicing the UTC date would
    // put the daily cap's reset at 08:00 for a UTC+8 user.
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const nextDayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    return this.state.dreams.filter((d) => {
      if (triggerFilter && (d.trigger ?? "auto") !== triggerFilter) return false;
      const at = Date.parse(d.createdAt);
      return Number.isFinite(at) && at >= dayStart && at < nextDayStart;
    }).length;
  }

  listDreams(): LocalDream[] {
    return [...this.state.dreams];
  }

  getDream(id: string): LocalDream | undefined {
    return this.state.dreams.find((d) => d.id === id);
  }

  saveDream(
    input: Omit<LocalDream, "id" | "createdAt" | "imageFile" | "uploadState">,
    imageBytes: ImageBytes,
  ): LocalDream {
    const id = randomUUID().slice(0, 12);
    const ext = mimeToExt(input.mimeType);
    const imageFile = `${id}.${ext}`;
    fs.mkdirSync(this.imagesDir, { recursive: true });
    fs.writeFileSync(path.join(this.imagesDir, imageFile), imageBytes);

    const createdAt = new Date().toISOString();
    const dream: LocalDream = {
      ...input,
      id,
      createdAt,
      imageFile,
      uploadState: "local",
    };

    this.state.dreams.unshift(dream);
    if (this.state.dreams.length > MAX_DREAMS) {
      const removed = this.state.dreams.splice(MAX_DREAMS);
      for (const old of removed) {
        this.deleteImageFile(old.imageFile);
      }
    }
    this.state.lastDreamAt = createdAt;
    this.save();
    return dream;
  }

  updateDreamUpload(
    id: string,
    patch: {
      uploadState: UploadState;
      specimenCode?: string;
      specimenUrl?: string;
      uploadedAt?: string;
      uploadError?: string;
      statusCheckedAt?: string;
    },
  ): LocalDream | undefined {
    const dream = this.state.dreams.find((d) => d.id === id);
    if (!dream) return undefined;
    dream.uploadState = patch.uploadState;
    if (patch.specimenCode !== undefined) dream.specimenCode = patch.specimenCode;
    if (patch.specimenUrl !== undefined) dream.specimenUrl = patch.specimenUrl;
    if (patch.uploadedAt !== undefined) dream.uploadedAt = patch.uploadedAt;
    if (patch.statusCheckedAt !== undefined) dream.statusCheckedAt = patch.statusCheckedAt;
    dream.uploadError = patch.uploadError;
    this.save();
    return { ...dream };
  }

  readDreamImage(dream: LocalDream): ImageBytes | null {
    const safeName = path.basename(dream.imageFile);
    const fullPath = path.join(this.imagesDir, safeName);
    if (!fs.existsSync(fullPath)) return null;
    return new Uint8Array(fs.readFileSync(fullPath));
  }

  private deleteImageFile(fileName: string): void {
    try {
      const safeName = path.basename(fileName);
      const fullPath = path.join(this.imagesDir, safeName);
      if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup failures
    }
  }

  getDreamKey(endpoint: string): DreamKeyRecord | null {
    if (!this.state.dreamKey) return null;
    if (this.state.dreamKey.endpoint !== endpoint) return null;
    return { ...this.state.dreamKey };
  }

  setDreamKey(record: DreamKeyRecord | null): void {
    this.state.dreamKey = record;
    this.save();
  }
}
