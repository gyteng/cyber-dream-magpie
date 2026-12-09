import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DEFAULT_CONFIG, mimeToExt, normalizeConfig } from "./config.ts";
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

  addFragment(input: Omit<MemoryFragment, "id" | "timestamp"> & { timestamp?: string }): MemoryFragment {
    const now = input.timestamp ?? new Date().toISOString();
    const fragment: MemoryFragment = {
      id: randomUUID(),
      timestamp: now,
      agent: input.agent,
      model: input.model,
      summary: input.summary,
      ...(input.cwdHint ? { cwdHint: input.cwdHint } : {}),
    };
    this.state.fragments.push(fragment);
    if (this.state.fragments.length > MAX_FRAGMENTS) {
      this.state.fragments = this.state.fragments.slice(-MAX_FRAGMENTS);
    }
    this.state.lastActivityAt = now;
    this.save();
    return fragment;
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
