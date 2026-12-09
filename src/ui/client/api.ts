import { BOOT } from "./boot.ts";

// The service only answers JSON calls that prove they came from this page.
// The token rides in the URL — deliberately NOT in a header: this document
// may be cross-origin to the service (the host can frame it from its own
// origin), and a custom header would then force a preflight the service
// refuses, killing the request before the token is ever read. A query
// parameter needs no preflight and survives any proxy.
export function withToken(path: string): string {
  const sep = path.indexOf("?") === -1 ? "?" : "&";
  return path + sep + BOOT.clientTokenParam + "=" + encodeURIComponent(BOOT.clientToken);
}

export async function api<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(withToken(path), init || {});
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    if (res.status === 403 && data && data.error === "Missing client credentials") {
      try {
        const key = "cyber_dream_reloaded_at";
        const now = Date.now();
        const prev = Number(sessionStorage.getItem(key) || "0");
        if (!Number.isFinite(prev) || now - prev > 10000) {
          sessionStorage.setItem(key, String(now));
          location.reload();
        }
      } catch {
        // Ignore storage failures
      }
    }
    throw new Error(data.error || "HTTP " + res.status);
  }
  return data as T;
}
