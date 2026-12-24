// Kleine fetch-hulpen. De toegangssleutel (APP_ACCESS_KEY) wordt eenmalig via
// ?key=... meegegeven en daarna onthouden.
export function appKey() {
  const fromUrl = new URLSearchParams(location.search).get("key");
  if (fromUrl) {
    localStorage.setItem("appKey", fromUrl);
    history.replaceState(null, "", location.pathname + location.hash);
  }
  return localStorage.getItem("appKey") || "";
}

function unauth(res, body) {
  if (res.status === 401 && body.login) window.dispatchEvent(new Event("thuis:unauth"));
}

export async function getJson(path) {
  const res = await fetch(path, { headers: { "x-app-key": appKey() } });
  const body = await res.json().catch(() => ({}));
  unauth(res, body);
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
  unauth(res, body);
  if (!res.ok) throw new Error(body.error || `Fout ${res.status}`);
  return body;
}

export const haService = (domain, service, entity_id, data) => postJson("/api/thuis/service", { domain, service, entity_id, data });

export async function delJson(path) {
  const res = await fetch(path, { method: "DELETE", headers: { "x-app-key": appKey() } });
  const body = await res.json().catch(() => ({}));
  unauth(res, body);
  if (!res.ok) throw new Error(body.error || `Fout ${res.status}`);
  return body;
}
