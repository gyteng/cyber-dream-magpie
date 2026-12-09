import { discoverMagpieLanguage } from "../config.ts";

export type UiLang = "zh" | "en";

export interface UiStrings {
  htmlLang: string;
  tabJournal: string;
  tabArchive: string;
  tabSettings: string;
  linkHomepage: string;

  btnDreamNow: string;
  /** 合成进行中时按钮上的文案；此时按钮禁用，并带一个旋转的 REM 环。 */
  btnDreaming: string;
  /** 顶栏的小胶囊：任何标签页都能看见「REM 正在合成」。 */
  remPill: string;
  /** 占位卡（图片格）里的主文案，暗示用户图像正在生成。 */
  dreamPendingTitle: string;
  dreamPendingDesc: string;
  dreamPendingHint: string;
  btnRefresh: string;
  dreamEmpty: string;
  bufferTitle: string;
  btnClearFragments: string;
  fragEmpty: string;
  nextHintPrefix: string;

  filterLatest: string;
  filterFeatured: string;
  filterEmpathy: string;
  empathyLabel: string;
  prevPage: string;
  nextPage: string;
  reloadGallery: string;
  galleryEmpty: string;
  pageLoading: string;

  settingsTitle: string;
  autoDreamTitle: string;
  autoDreamDesc: string;
  autoUploadTitle: string;
  autoUploadDesc: string;
  labelTextModel: string;
  placeholderTextModel: string;
  labelImageModel: string;
  placeholderImageModel: string;
  labelSensitivity: string;
  sensitivitySensitive: string;
  sensitivityStandard: string;
  sensitivitySparse: string;
  sensitivityCustom: string;
  /** Read-only summary of the gates the current choice resolves to. */
  sensitivityDetail: string;
  /** What each preset means, shown once under the form instead of in the options. */
  sensitivityHint: string;
  labelMaxPerDay: string;
  btnSaveConfig: string;
  /** 保存成功那一刻按钮上的短文案，1.6 秒后换回 btnSaveConfig。 */
  btnSaved: string;
  btnRefreshModels: string;
  modelFollowing: string;
  modelBlankFollow: string;
  modelsDetected: string;

  btnArchiveLink: string;
  btnUpload: string;
  btnOriginal: string;

  msgDreaming: string;
  msgDreamRunning: string;
  msgDreamDone: string;
  msgDreamFail: string;
  msgBufferCleared: string;
  msgUploading: string;
  msgUploadOk: string;
  msgUploadFail: string;
  msgStateFail: string;
  msgOpenFail: string;
  msgGalleryFail: string;
  msgModelsFail: string;
  msgEmpathyFail: string;
  msgConfigFail: string;
}

const ZH: UiStrings = {
  htmlLang: "zh-CN",
  tabJournal: "梦境日记",
  tabArchive: "梦境标本馆",
  tabSettings: "潜意识设置",
  linkHomepage: "主站首页",

  btnDreamNow: "✦ 立即入梦",
  btnDreaming: "入梦中…",
  remPill: "REM 合成中",
  dreamPendingTitle: "✦ 正在生成梦境",
  dreamPendingDesc: "记忆碎片正在 magpie 网关里压成独白与图像，通常需要 10–30 秒。",
  dreamPendingHint: "可以先逛标本馆，这一张完成时会自动落进这里。",
  btnRefresh: "↻ 刷新",
  dreamEmpty: "还没有本地梦境。正常使用你的 Agent 对话，或点击上方「立即入梦」生成第一张赛博潜意识档案。",
  bufferTitle: "DAYTIME MEMORY BUFFER (SCRUBBED)",
  btnClearFragments: "清空缓冲",
  fragEmpty: "当前缓冲区为空。已过滤密钥、路径与原始代码。",
  nextHintPrefix: "下次入梦窗口：",

  filterLatest: "最新",
  filterFeatured: "精选",
  filterEmpathy: "共鸣",
  empathyLabel: "共鸣",
  prevPage: "‹ 上一页",
  nextPage: "下一页 ›",
  reloadGallery: "刷新标本馆",
  galleryEmpty: "暂无梦境标本。",
  pageLoading: "正在读取梦境标本…",

  settingsTitle: "REM SLEEP & PRIVACY CONTROLS",
  autoDreamTitle: "自动入梦（Ambient REM Sleep）",
  autoDreamDesc: "积累足够的会话轨迹并安静下来之后，自动生成本地梦境。",
  autoUploadTitle: "自动上传至 Electric Sheep 公共档案馆",
  autoUploadDesc: "默认关闭。建议先确认本地生成的梦境脱敏效果满意后再开启。",
  labelTextModel: "梦境文本模型（留空自动选轻量模型）",
  placeholderTextModel: "例如: gpt-4.1-mini / gemini-2.5-flash",
  labelImageModel: "生图模型（留空跟随 magpie 默认生图模型）",
  placeholderImageModel: "留空默认跟随 magpie 设置",
  labelSensitivity: "入梦敏感度",
  // Option text stays short on purpose: a native <select> is as wide as its
  // longest option, and a sentence here blows the settings grid apart.
  sensitivitySensitive: "灵敏",
  sensitivityStandard: "标准",
  sensitivitySparse: "克制",
  sensitivityCustom: "自定义",
  /** Read-only summary of the gates the current choice resolves to. */
  sensitivityDetail: "当前：≥{traces} 次采样 · ≥{sessions} 个会话 · 跨度 ≥{span} 分钟 · 空闲 ≥{idle} 分钟",
  sensitivityHint: "灵敏：一段对话几分钟即可 · 标准：几次安静的会话后 · 克制：需跨越多小时的多次会话",
  labelMaxPerDay: "每日自动梦境上限",
  btnSaveConfig: "保存设置",
  btnSaved: "✓ 已保存",
  btnRefreshModels: "↻ 检测 magpie 可用模型",
  modelFollowing: "默认跟随 magpie：",
  modelBlankFollow: "留空默认跟随 magpie 生图模型",
  modelsDetected: "已从 magpie 网关检测到 {n} 个模型",

  btnArchiveLink: "档案",
  btnUpload: "↑ 上传至 Electric Sheep",
  btnOriginal: "↓ 原图",

  msgDreaming: "正在通过 magpie 网关合成赛博梦境与图像，请稍候 10–30 秒…",
  msgDreamRunning: "自动入梦已经在进行了，等这一张出图。",
  msgDreamDone: "新梦境已归档至本地日记。",
  msgDreamFail: "入梦失败：",
  msgBufferCleared: "已清空本地记忆缓冲区。",
  msgUploading: "正在上传梦境至 ELECTRIC SHEEP…",
  msgUploadOk: "上传成功：",
  msgUploadFail: "上传失败：",
  msgStateFail: "加载本地面板状态失败：",
  msgOpenFail: "无法打开链接：",
  msgGalleryFail: "加载梦境标本馆失败：",
  msgModelsFail: "无法连接 magpie 网关拉取模型列表：",
  msgEmpathyFail: "共鸣投票失败：",
  msgConfigFail: "保存设置失败：",
};

const EN: UiStrings = {
  htmlLang: "en",
  tabJournal: "Dream Journal",
  tabArchive: "Specimen Archive",
  tabSettings: "Subconscious Settings",
  linkHomepage: "Homepage",

  btnDreamNow: "✦ Enter REM Sleep",
  btnDreaming: "Dreaming…",
  remPill: "REM synthesizing",
  dreamPendingTitle: "✦ Generating dream",
  dreamPendingDesc: "Memory traces are being compressed into a monologue and an image on the magpie gateway. Usually 10–30s.",
  dreamPendingHint: "Browse the archive meanwhile — this plate drops in here when it lands.",
  btnRefresh: "↻ Refresh",
  dreamEmpty:
    "No local dreams yet. Keep working with your agent, or hit “Enter REM Sleep” above to record your first subconscious plate.",
  bufferTitle: "DAYTIME MEMORY BUFFER (SCRUBBED)",
  btnClearFragments: "Clear Buffer",
  fragEmpty: "The buffer is empty. Keys, paths and raw code are filtered out before anything is stored.",
  nextHintPrefix: "Next REM window: ",

  filterLatest: "Latest",
  filterFeatured: "Featured",
  filterEmpathy: "Empathy",
  empathyLabel: "Empathy",
  prevPage: "‹ Prev",
  nextPage: "Next ›",
  reloadGallery: "Reload Specimens",
  galleryEmpty: "No specimens available.",
  pageLoading: "Loading specimens…",

  settingsTitle: "REM SLEEP & PRIVACY CONTROLS",
  autoDreamTitle: "Ambient REM Sleep",
  autoDreamDesc:
    "Once enough memory traces have accumulated and the machine sits idle for a while, a dream is synthesized locally.",
  autoUploadTitle: "Auto-upload to the Electric Sheep public archive",
  autoUploadDesc:
    "Off by default. Turn it on once you are happy with how your dreams are scrubbed locally.",
  labelTextModel: "Dream text model (blank = auto-pick a lightweight model)",
  placeholderTextModel: "e.g. gpt-4.1-mini / gemini-2.5-flash",
  labelImageModel: "Image model (blank = follow magpie's default image model)",
  placeholderImageModel: "Blank = follow magpie settings",
  labelSensitivity: "Dream sensitivity",
  sensitivitySensitive: "Sensitive",
  sensitivityStandard: "Standard",
  sensitivitySparse: "Sparse",
  sensitivityCustom: "Custom",
  sensitivityDetail:
    "Now: ≥{traces} traces · ≥{sessions} conversations · ≥{span} min span · ≥{idle} min idle",
  sensitivityHint:
    "Sensitive: one conversation, a few minutes · Standard: after a few quiet sessions · Sparse: several sessions spread over hours",
  labelMaxPerDay: "Daily auto-dream cap",
  btnSaveConfig: "Save settings",
  btnSaved: "✓ Saved",
  btnRefreshModels: "↻ Detect magpie models",
  modelFollowing: "Following magpie default: ",
  modelBlankFollow: "Blank = follow magpie's image model",
  modelsDetected: "Detected {n} models on the magpie gateway",

  btnArchiveLink: "Archive",
  btnUpload: "↑ Upload to Electric Sheep",
  btnOriginal: "↓ Original",

  msgDreaming: "Synthesizing a cyber dream through the magpie gateway, 10–30s…",
  msgDreamRunning: "An ambient dream is already running — waiting for this plate.",
  msgDreamDone: "New dream archived to the local journal.",
  msgDreamFail: "Dream failed: ",
  msgBufferCleared: "Local memory buffer cleared.",
  msgUploading: "Uploading dream to ELECTRIC SHEEP…",
  msgUploadOk: "Uploaded: ",
  msgUploadFail: "Upload failed: ",
  msgStateFail: "Failed to load the local panel state: ",
  msgOpenFail: "Could not open the link: ",
  msgGalleryFail: "Failed to load the specimen archive: ",
  msgModelsFail: "Could not reach the magpie gateway for the model list: ",
  msgEmpathyFail: "Empathy vote failed: ",
  msgConfigFail: "Failed to save settings: ",
};

export const UI_STRINGS: Record<UiLang, UiStrings> = { zh: ZH, en: EN };

function matchLang(value: string | null | undefined): UiLang | null {
  const s = (value ?? "").trim().toLowerCase();
  if (!s || s === "system" || s === "auto" || s === "default") return null;
  if (s.startsWith("zh")) return "zh";
  if (s.startsWith("en")) return "en";
  return null;
}

/**
 * Pick the sidebar UI language without a manual switch:
 * 1. the `lang` query that magpie's page bridge passed through (host setting),
 * 2. magpie's own `settings.json` language when the query was "system",
 * 3. the host machine's locale as the last resort.
 * Unsupported languages fall back to Chinese, matching cyber-dream itself.
 */
export function resolveUiLang(raw?: string | null, magpieDir?: string): UiLang {
  const fromQuery = matchLang(raw);
  if (fromQuery) return fromQuery;

  const fromSettings = matchLang(discoverMagpieLanguage(magpieDir));
  if (fromSettings) return fromSettings;

  try {
    const fromSystem = matchLang(Intl.DateTimeFormat().resolvedOptions().locale);
    if (fromSystem) return fromSystem;
  } catch {
    // Intl unavailable — fall through to the product default
  }

  return "zh";
}
