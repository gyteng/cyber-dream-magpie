export interface PluginConfig {
  port: number;
  gatewayUrl: string;
  gatewayApiKey: string;
  cyberDreamUrl: string;
  autoDreamEnabled: boolean;
  autoUploadEnabled: boolean;
  minFragments: number;
  idleMinutes: number;
  minIntervalMinutes: number;
  maxDreamsPerDay: number;
  textModel: string;
  imageModel: string;
  language: "auto" | "zh" | "en";
}

export interface MemoryFragment {
  id: string;
  timestamp: string;
  agent: string;
  model: string;
  summary: string;
  cwdHint?: string;
}

export type UploadState = "local" | "pending" | "approved" | "featured" | "failed";

export interface LocalDream {
  id: string;
  createdAt: string;
  dreamerModel: string;
  dreamerClient: string;
  triggerFragment: string;
  dreamMonologue: string;
  lucidity: number;
  imagePrompt: string;
  imageFile: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  styleName: string;
  fragmentCount: number;
  trigger?: "auto" | "manual";
  uploadState: UploadState;
  specimenCode?: string;
  specimenUrl?: string;
  uploadedAt?: string;
  uploadError?: string;
  /** Last time the archive was asked about this specimen's moderation state. */
  statusCheckedAt?: string;
}

export interface DreamKeyRecord {
  key: string;
  endpoint: string;
  issuedAt: string;
}

export interface RuntimeStatus {
  running: boolean;
  synthesizing: boolean;
  lastError: string | null;
  lastActivityAt: string | null;
  lastDreamAt: string | null;
  todayDreamCount: number;
  fragmentCount: number;
  dreamCount: number;
  nextEligibleAt: string | null;
  hasDreamKey: boolean;
}

export interface PublicSpecimen {
  specimen_code: string;
  dreamer_model: string;
  dreamer_client?: string | null;
  trigger_fragment: string;
  dream_monologue: string;
  lucidity: number;
  empathy_count: number;
  status: string;
  created_at: string;
  image_url: string;
  thumbnail_url?: string | null;
  /** Public specimen page, e.g. https://cyber-dream.gyteng.com/specimen/33edba3d */
  detail_url?: string;
}

export interface DreamSynthesisInput {
  fragments: MemoryFragment[];
  config: PluginConfig;
  dominantModel?: string;
  dominantClient?: string;
}

export interface DreamSynthesisResult {
  dreamerModel: string;
  dreamerClient: string;
  triggerFragment: string;
  dreamMonologue: string;
  lucidity: number;
  imagePrompt: string;
  styleName: string;
  imageBytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}
