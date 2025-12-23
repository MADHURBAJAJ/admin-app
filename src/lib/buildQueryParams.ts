export function buildQueryParams(params: Record<string, string | null | undefined>) {
  const safe = (v: string | null | undefined) =>
    v && v !== "undefined" && v !== "null" ? v : null;

  const pairs: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    const s = safe(v);
    if (s) pairs.push(`${encodeURIComponent(k)}=${encodeURIComponent(s)}`);
  }

  return pairs.join("&");
}

export function buildHref(path: string, params: Record<string, string | null | undefined>) {
  const q = buildQueryParams(params);
  return q ? `${path}?${q}` : path;
}
