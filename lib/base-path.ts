/** Veřejný base path (např. `/apps/konfigurator-stanku`). Bez trailing slash. */
export function appBasePath() {
  const raw = process.env.NEXT_PUBLIC_BASE_PATH || "";
  if (!raw || raw === "/") return "";
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function apiUrl(path: string) {
  const base = appBasePath();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${base}${normalized}`;
}
