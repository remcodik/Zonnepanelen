// Kleine fetch-hulpen. De toegangssleutel (APP_ACCESS_KEY) wordt eenmalig via
// ?key=... meegegeven en daarna onthouden, net als op het oude dashboard.
export function appKey() {
  const fromUrl = new URLSearchParams(location.search).get("key");
  if (fromUrl) {
    localStorage.setItem("appKey", fromUrl);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  return localStorage.getItem("appKey") || "";
}

export async function getJson(path) {
  const res = await fetch(path, { headers: { "x-app-key": appKey() } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Fout ${res.status}`);
  return body;
}

export async function postJson(path, data) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "x-app-key": appKey(), "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Fout ${res.status}`);
  return body;
}

export const haService = (domain, service, entity_id, data) => postJson("/api/ha/service", { domain, service, entity_id, data });
