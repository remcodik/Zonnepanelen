// Inloggen: één wachtwoord (APP_PASSWORD), sessie blijft 180 dagen. Met een verborgen
// gebruikersnaam zodat iPhone het in de sleutelhanger bewaart en met Face ID invult.
import { wisLaatst } from "./laatst.js";
import { useEffect, useState } from "react";

export function useAuth() {
  const [auth, setAuth] = useState(null);
  const check = () =>
    fetch("/api/thuis/auth", { cache: "no-store" })
      .then((r) => r.json())
      .then(setAuth)
      .catch(() => setAuth({ required: false, ok: false, offline: true }));
  useEffect(() => {
    check();
    const out = () => setAuth((a) => ({ ...a, ok: false }));
    window.addEventListener("thuis:unauth", out);
    return () => window.removeEventListener("thuis:unauth", out);
  }, []);
  return { auth, setAuth, check };
}

export async function logout() {
  await fetch("/api/thuis/auth", { method: "DELETE" }).catch(() => {});
  wisLaatst();
  window.dispatchEvent(new Event("thuis:unauth"));
}

function greeting() {
  const h = new Date().getHours();
  return h < 6 ? "Goedenacht" : h < 12 ? "Goedemorgen" : h < 18 ? "Goedemiddag" : "Goedenavond";
}

export default function Login({ onOk }) {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  async function submit(e) {
    e.preventDefault();
    if (!pw) return;
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/thuis/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) }).catch(() => null);
    const body = await r?.json().catch(() => ({}));
    setBusy(false);
    if (r?.ok) return onOk();
    setErr(body?.error || "Geen verbinding");
    setShake((n) => n + 1);
    setPw("");
  }

  return (
    <div className="login">
      <div className="login-glow" aria-hidden="true" />
      <form className="login-card" onSubmit={submit} key={shake} data-shake={shake > 0}>
        <img src="/thuis/icon-192.png?v=3" alt="" width="84" height="84" className="login-icon" />
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
          <h1 style={{ margin: 0, fontSize: 30, fontWeight: 600, letterSpacing: "-.03em" }}>{greeting()}</h1>
          <span className="mute" style={{ fontSize: 15 }}>Log in om je huis te zien en te bedienen</span>
        </div>
        <input type="text" name="username" autoComplete="username" value="thuis" readOnly hidden />
        <input
          className="login-input"
          type="password"
          name="password"
          autoComplete="current-password"
          placeholder="Wachtwoord"
          aria-label="Wachtwoord"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoFocus
        />
        <button className="login-btn" disabled={busy || !pw}>{busy ? "Even geduld…" : "Inloggen"}</button>
        <span style={{ minHeight: 18, fontSize: 13, color: "var(--bad)" }}>{err}</span>
        <span className="mute" style={{ fontSize: 11, textAlign: "center", lineHeight: 1.5 }}>Je blijft 180 dagen ingelogd op dit toestel.<br />Wachtwoord wijzigen in Vercel logt overal uit.</span>
      </form>
    </div>
  );
}
