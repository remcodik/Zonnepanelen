import { useEffect, useState } from "react";

const emptyRow = () => ({ from: new Date().toISOString().slice(0, 10), stroom: "", terug: "", laad: "", gas: "" });
const show = (v) => (v == null ? "" : String(v).replace(".", ","));

export default function Settings({ headers, onSaved }) {
  const [place, setPlace] = useState("");
  const [rows, setRows] = useState([]);
  const [pin, setPin] = useState("");
  const [pinSet, setPinSet] = useState(true);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [home, setHome] = useState("");
  const [route, setRoute] = useState({});

  useEffect(() => {
    fetch("/api/settings", { headers })
      .then((r) => r.json())
      .then((s) => {
        setPlace(s.place?.name || "");
        setRows((s.tariffs || []).map((t) => ({ from: t.from, stroom: show(t.stroom), terug: show(t.terug), laad: show(t.laad), gas: show(t.gas) })));
        setPinSet(s.pin_set);
        setRoute(s.route || {});
      })
      .catch(() => setMsg({ err: true, text: "Instellingen laden mislukt" }));
  }, []);

  const set = (i, k, v) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ pin, place, tariffs: rows, home }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ err: true, text: body.error || `Fout ${res.status}` });
    setPlace(body.place?.name || "");
    setRoute(body.route || {});
    setHome("");
    setMsg({ err: false, text: `Opgeslagen${body.place ? ` (${body.place.name}, ${body.place.admin})` : ""}` });
    onSaved?.();
  }

  const field = { className: "input-base", inputMode: "decimal", placeholder: "0,00", style: { padding: "8px 10px" } };

  return (
    <div>
      <div className="card" style={{ padding: 14 }}>
        <div className="section-title">Woonplaats</div>
        <div style={{ fontSize: 12, color: "var(--txt-4)", margin: "2px 0 8px" }}>Voor de zonverwachting (weerdata per plaats).</div>
        <input className="input-base" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="bijv. Utrecht" />
      </div>

      <div className="card" style={{ padding: 14, marginTop: 12 }}>
        <div className="section-title">Thuisadres (reistijd)</div>
        <div style={{ fontSize: 12, color: "var(--txt-4)", margin: "2px 0 8px", lineHeight: 1.5 }}>
          Startpunt voor de rijtijd met verwacht verkeer (Google). De bestemming kies je per dag in de Thuis-app. Het adres blijft op de server en wordt nergens getoond. Leeg laten = ongewijzigd, "-" = wissen.
          {route.google === false && " Google-sleutel (GOOGLE_MAPS_API_KEY) staat nog niet in Vercel."}
        </div>
        <label style={{ fontSize: 11, color: "var(--txt-4)" }}>
          Thuisadres {route.home ? "· ingesteld ✓" : ""}
          <input className="input-base" value={home} onChange={(e) => setHome(e.target.value)} placeholder={route.home ? "ingesteld (typ om te wijzigen)" : "straat + nr, plaats"} autoComplete="off" />
        </label>
      </div>

      <div className="card" style={{ padding: 14, marginTop: 12 }}>
        <div className="section-title">Tarieven</div>
        <div style={{ fontSize: 12, color: "var(--txt-4)", margin: "2px 0 10px", lineHeight: 1.5 }}>
          Stroom per kWh, gas per m³, inclusief belastingen en btw. Home Assistant leest deze tarieven ook uit. Bij een nieuw tarief: voeg een regel toe met de ingangsdatum.
          Oude dagen blijven dan met het oude tarief rekenen. Leeg laten mag.
        </div>
        {rows.map((r, i) => (
          <div key={i} style={{ borderTop: "1px solid var(--border)", padding: "10px 0" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
              <label style={{ fontSize: 13, color: "var(--txt-3)", width: 92 }}>Geldig vanaf</label>
              <input type="date" className="input-base" style={{ padding: "8px 10px" }} value={r.from} onChange={(e) => set(i, "from", e.target.value)} />
              <button className="btn-ghost" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Verwijder">✕</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {[
                ["stroom", "Stroom (UC)"],
                ["terug", "Teruglevering"],
                ["laad", "Laadvergoeding"],
                ["gas", "Gas per m³ (UC)"],
              ].map(([k, label]) => (
                <label key={k} style={{ fontSize: 11, color: "var(--txt-4)" }}>
                  {label} €
                  <input {...field} value={r[k]} onChange={(e) => set(i, k, e.target.value)} />
                </label>
              ))}
            </div>
          </div>
        ))}
        <button className="btn-ghost" onClick={() => setRows([...rows, emptyRow()])} style={{ marginTop: 6 }}>
          + Tarief toevoegen
        </button>
      </div>

      <div className="card" style={{ padding: 14, marginTop: 12 }}>
        <div className="section-title" style={{ marginBottom: 8 }}>Opslaan</div>
        {!pinSet && (
          <div style={{ fontSize: 13, color: "var(--warn)", marginBottom: 8 }}>
            Eerst in Vercel de env var SETTINGS_PIN instellen (en opnieuw deployen).
          </div>
        )}
        <div style={{ display: "flex", gap: 8 }}>
          <input className="input-base" type="password" inputMode="numeric" autoComplete="off" placeholder="Pincode" value={pin} onChange={(e) => setPin(e.target.value)} />
          <button className="btn-primary" onClick={save} disabled={busy}>
            {busy ? "Bezig…" : "Opslaan"}
          </button>
        </div>
        {msg && <div style={{ marginTop: 8, fontSize: 13, color: msg.err ? "var(--err)" : "var(--ok)" }}>{msg.text}</div>}
      </div>
    </div>
  );
}
