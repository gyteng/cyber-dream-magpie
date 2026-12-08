import { discoverMagpieImageModel, fetchWithTimeout } from "./config.ts";
import { listGatewayModels } from "./dreamer.ts";
import { renderAppHtml } from "./ui/appHtml.ts";
import { resolveUiLang } from "./ui/i18n.ts";
import { castEmpathyVote, fetchPublicGallery } from "./uploader.ts";
import { openExternalUrl } from "./shell.ts";
import type { DreamRuntime } from "./scheduler.ts";

export interface ServiceOptions {
  port: number;
  hostname?: string;
  fetchFn?: typeof fetch;
}

const FRAME_CSP =
  "default-src 'self' 'unsafe-inline' data: blob:; img-src 'self' data: blob:; connect-src 'self' http://127.0.0.1:* http://localhost:*; frame-ancestors * wails:";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "600",
};

const MASKED_KEY_SENTINEL = "••••••••";

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin || origin === "null") return true;
  if (origin.startsWith("wails:")) return true;
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "::1";
  } catch {
    return false;
  }
}

function corsHeadersFor(origin: string | null): Record<string, string> {
  if (!origin) return CORS_HEADERS;
  if (!isAllowedOrigin(origin)) return {};
  return {
    ...CORS_HEADERS,
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
  };
}

function jsonResponse(data: unknown, status = 200, origin: string | null = null): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": FRAME_CSP,
      ...corsHeadersFor(origin),
    },
  });
}

function isAllowedGalleryImageUrl(rawUrl: string, cyberDreamUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    const allowed = new URL(cyberDreamUrl);
    return parsed.origin === allowed.origin && (parsed.protocol === "https:" || parsed.protocol === "http:");
  } catch {
    return false;
  }
}

export function createServiceHandler(
  runtime: DreamRuntime,
  fetchFn: typeof fetch = fetch,
  openUrl: (url: string) => boolean = openExternalUrl,
) {
  return async function handleRequest(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const pathname = url.pathname;
    const method = req.method.toUpperCase();
    const origin = req.headers.get("origin");

    if (origin && !isAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ error: "Forbidden origin" }), {
        status: 403,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }

    // Handle CORS preflight from magpie's sandboxed iframe (Origin: null)
    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeadersFor(origin),
          "Cache-Control": "no-store",
        },
      });
    }

    // Root HTML UI. The language comes from magpie's page bridge (`?lang=`),
    // which forwards the host's own language setting — there is no in-page switch.
    if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      const lang = resolveUiLang(url.searchParams.get("lang"));
      return new Response(renderAppHtml(lang, runtime.store.getConfig().cyberDreamUrl), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Security-Policy": FRAME_CSP,
        },
      });
    }

    // Health check
    if (method === "GET" && pathname === "/api/health") {
      return jsonResponse({ ok: true, status: runtime.getStatus() });
    }

    // Combined state for UI
    if (method === "GET" && pathname === "/api/state") {
      const cfg = runtime.store.getConfig();
      // Specimens waiting on moderation change on the archive's side; the page
      // polls this endpoint, so nudge a status pass here (throttled inside) and
      // let the *next* poll render the settled badge rather than blocking now.
      if (runtime.store.listDreams().some((d) => d.specimenCode && d.uploadState === "pending")) {
        void runtime.reconcileUploadStates().catch(() => {});
      }
      return jsonResponse(
        {
          status: runtime.getStatus(),
          config: {
            ...cfg,
            gatewayApiKey: cfg.gatewayApiKey ? MASKED_KEY_SENTINEL : "",
          },
          hasGatewayApiKey: Boolean(cfg.gatewayApiKey),
          magpieDefaults: {
            imageModel: discoverMagpieImageModel(),
          },
          dreams: runtime.store.listDreams(),
          fragments: runtime.store.getFragments(),
        },
        200,
        origin,
      );
    }

    // Update settings
    if (method === "POST" && pathname === "/api/config") {
      try {
        const body = (await req.json()) as Record<string, unknown>;
        // Never allow changing the listening port or fixed archive endpoint via UI
        delete body.port;
        delete body.cyberDreamUrl;
        if (body.gatewayApiKey === MASKED_KEY_SENTINEL) {
          delete body.gatewayApiKey;
        }
        const config = runtime.store.updateConfig(body);
        return jsonResponse(
          {
            ok: true,
            config: {
              ...config,
              gatewayApiKey: config.gatewayApiKey ? MASKED_KEY_SENTINEL : "",
            },
          },
          200,
          origin,
        );
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : "Invalid JSON" }, 400, origin);
      }
    }

    // Clear buffered memory fragments
    if (method === "DELETE" && pathname === "/api/fragments") {
      runtime.store.clearFragments();
      return jsonResponse({ ok: true });
    }

    // List available models from magpie gateway
    if (method === "GET" && pathname === "/api/models") {
      try {
        const models = await listGatewayModels(runtime.store.getConfig(), fetchFn);
        return jsonResponse({ models });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    }

    // Trigger REM dream immediately
    if (method === "POST" && pathname === "/api/dream") {
      try {
        const body = (await req.json().catch(() => ({}))) as { autoUpload?: boolean };
        const dream = await runtime.triggerDream({ autoUpload: body.autoUpload, trigger: "manual" });
        return jsonResponse({ ok: true, dream }, 201, origin);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const status = msg.includes("already in progress") ? 409 : 500;
        return jsonResponse({ error: msg }, status, origin);
      }
    }

    // Serve local dream image
    const imgMatch = pathname.match(/^\/api\/images\/([A-Za-z0-9_-]+)$/);
    if (method === "GET" && imgMatch) {
      const dream = runtime.store.getDream(imgMatch[1]);
      if (!dream) return jsonResponse({ error: "Not found" }, 404);
      const bytes = runtime.store.readDreamImage(dream);
      if (!bytes) return jsonResponse({ error: "Image file missing" }, 404);
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": dream.mimeType,
          "Cache-Control": "private, max-age=3600",
          "Content-Security-Policy": FRAME_CSP,
          ...CORS_HEADERS,
        },
      });
    }

    // Upload a local dream to ELECTRIC SHEEP
    const uploadMatch = pathname.match(/^\/api\/dreams\/([A-Za-z0-9_-]+)\/upload$/);
    if (method === "POST" && uploadMatch) {
      try {
        const dream = await runtime.uploadDreamById(uploadMatch[1]);
        return jsonResponse({ ok: true, dream });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const status = msg.includes("not found") ? 404 : 502;
        return jsonResponse({ error: msg }, status);
      }
    }

    // Delete a local dream
    const deleteMatch = pathname.match(/^\/api\/dreams\/([A-Za-z0-9_-]+)$/);
    if (method === "DELETE" && deleteMatch) {
      const ok = runtime.store.deleteDream(deleteMatch[1]);
      return jsonResponse({ ok }, ok ? 200 : 404);
    }

    // Public gallery feed proxy
    if (method === "GET" && pathname === "/api/gallery") {
      try {
        const rawFilter = url.searchParams.get("filter");
        const filter: "latest" | "featured" | "empathy" =
          rawFilter === "featured" || rawFilter === "empathy" ? rawFilter : "latest";
        const limit = Number(url.searchParams.get("limit") ?? "12");
        const rawPage = Number(url.searchParams.get("page") ?? "1");
        const page = Number.isFinite(rawPage) ? Math.max(1, Math.round(rawPage)) : 1;
        const gallery = await fetchPublicGallery(
          runtime.store.getConfig().cyberDreamUrl,
          filter,
          Number.isFinite(limit) ? limit : 12,
          page,
          fetchFn,
        );
        return jsonResponse(gallery);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    }

    // Public gallery empathy vote proxy
    const empathyMatch = pathname.match(/^\/api\/gallery\/([A-Za-z0-9-]+)\/empathy$/);
    if (method === "POST" && empathyMatch) {
      try {
        const result = await castEmpathyVote(
          runtime.store.getConfig().cyberDreamUrl,
          empathyMatch[1],
          fetchFn,
        );
        return jsonResponse(result);
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : String(err) }, 502);
      }
    }

    // Same-origin image proxy for public gallery thumbnails (restricted to configured cyberDreamUrl origin)
    if (method === "GET" && pathname === "/api/gallery-image") {
      const targetUrl = url.searchParams.get("url") ?? "";
      const cyberDreamUrl = runtime.store.getConfig().cyberDreamUrl;
      if (!isAllowedGalleryImageUrl(targetUrl, cyberDreamUrl)) {
        return jsonResponse({ error: "Disallowed image origin" }, 400);
      }
      try {
        const upstream = await fetchWithTimeout(fetchFn, targetUrl, undefined, 15_000);
        if (!upstream.ok) return jsonResponse({ error: "Upstream image error" }, 502, origin);
        const ct = upstream.headers.get("content-type") || "image/jpeg";
        return new Response(await upstream.arrayBuffer(), {
          status: 200,
          headers: {
            "Content-Type": ct,
            "Cache-Control": "public, max-age=300",
            ...corsHeadersFor(origin),
          },
        });
      } catch {
        return jsonResponse({ error: "Failed to proxy gallery image" }, 502, origin);
      }
    }

    // The sidebar runs in a sandboxed iframe without `allow-popups`, so
    // `target="_blank"` is blocked. Open archive pages in the OS browser
    // instead, restricted to this deployment's own archive origin: its home
    // page (the sidebar's "leave for ELECTRIC SHEEP" entrance) and specimen
    // pages. Everything else is refused, so the sandbox can never turn into a
    // generic "open any URL" gadget.
    if (method === "POST" && pathname === "/api/open-external") {
      try {
        const body = (await req.json().catch(() => ({}))) as { url?: unknown };
        const raw = typeof body.url === "string" ? body.url.trim() : "";
        const target = new URL(raw);
        const archive = new URL(runtime.store.getConfig().cyberDreamUrl);
        const path = target.pathname.replace(/\/+$/, "");
        const archiveRootPath = archive.pathname.replace(/\/+$/, "");
        const isArchiveHome = path === archiveRootPath;
        const isSpecimenPage = /^\/specimen\/[A-Za-z0-9-]+$/.test(path);
        if (target.origin !== archive.origin || !(isArchiveHome || isSpecimenPage)) {
          return jsonResponse({ error: "Disallowed link" }, 400);
        }
        openUrl(target.toString());
        return jsonResponse({ ok: true, url: target.toString() });
      } catch (err) {
        return jsonResponse({ error: err instanceof Error ? err.message : "Invalid URL" }, 400);
      }
    }

    return jsonResponse({ error: "Not found" }, 404);
  };
}

export function startLocalService(runtime: DreamRuntime, opts: ServiceOptions) {
  const handler = createServiceHandler(runtime, opts.fetchFn);
  const server = Bun.serve({
    hostname: opts.hostname ?? "127.0.0.1",
    port: opts.port,
    fetch: handler,
  });
  return server;
}
