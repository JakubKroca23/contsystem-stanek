import { appBasePath } from "@/lib/base-path";

/** Veřejný share origin (bez trailing slash). */
export function shareOrigin() {
  const raw = process.env.NEXT_PUBLIC_SHARE_ORIGIN || "https://share.propoj.app";
  return raw.replace(/\/$/, "");
}

/** Cesta pod share originem, např. `/stanek`. */
export function sharePathPrefix() {
  const raw = process.env.NEXT_PUBLIC_SHARE_PATH || "/stanek";
  const p = raw.startsWith("/") ? raw : `/${raw}`;
  return p.replace(/\/$/, "") || "/stanek";
}

/** View-only odkaz: https://share.propoj.app/stanek/<token> */
export function shareViewUrl(token: string) {
  return `${shareOrigin()}${sharePathPrefix()}/${encodeURIComponent(token)}`;
}

/** Editor URL na zakazkách (pro info). */
export function editorAppUrl() {
  if (typeof window !== "undefined") {
    return `${window.location.origin}${appBasePath() || ""}`;
  }
  return `${process.env.NEXT_PUBLIC_EDITOR_ORIGIN || "https://zakazky.contsystem.cz"}${appBasePath()}`;
}

/** Token z `?view=` nebo z cesty `/stanek/<token>`. */
export function readViewTokenFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const q = new URLSearchParams(window.location.search).get("view");
  if (q?.trim()) return q.trim();
  const prefix = sharePathPrefix();
  const path = window.location.pathname;
  const re = new RegExp(`(?:${prefix.replace(/\//g, "\\/")})\\/([^/]+)\\/?$`);
  const m = path.match(re);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}
