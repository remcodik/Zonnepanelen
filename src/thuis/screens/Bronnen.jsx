// Bronnen en status: per bron wanneer er het laatst iets binnenkwam, en of er een storing is.
// Plus uitleg van de labels (gemeten/berekend/geschat/voorbeeld) en de energiebalans.
import { useEffect, useState } from "react";
import { Q, Q_UITLEG } from "../viz.jsx";
import { nf, time } from "../format.js";

const KLEUR = { ok: "var(--good)", oud: "var(--sun)", storing: "var(--bad)", ontbreekt: "var(--bad)", demo: "var(--bar)" };
const NL = { ok: "Actueel", oud: "Oud", storing: "Storing", ontbreekt: "Geen data", demo: "Nog niet gekoppeld" };

export function leeftijd(at, now = Date.now()) {
  if (!at) return "nog nooit";
  const m = Math.round((now - at) / 60000);
  if (m < 1) return "net nu";
  if (m < 60) return `${m} min geleden`;
  if (m < 48 * 60) return `${Math.round(m / 60)} uur geleden (${time(at)})`;
  return `${Math.round(m / 1440)} dagen geleden`;
}

// Live status: een bron die "ok" was, kan intussen oud zijn geworden.
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  return now;
}
const statusNu = (s, now) => (s.status === "ok" && s.at && (now - s.at) / 60000 > s.maxMin ? "oud" : s.status);

// Eén regel onder de energiestroom: alles goed, of wat er mis is. Tik = details.
export function BronRegel({ d, go, style }) {
  const now = useNow();
  const list = (d.sources || []).map((s) => ({ ...s, st: statusNu(s, now) }));
  const bad = list.filter((s) => s.st === "storing" || s.st === "oud" || s.st === "ontbreekt");
  const demo = list.some((s) => s.st === "demo");
  const col = bad.some((s) => s.st !== "oud") ? "var(--bad)" : bad.length ? "var(--sun)" : demo ? "var(--bar)" : "var(--good)";
  const naam = (s) => s.label.split(" · ").pop();
  const txt = bad.length
    ? bad.map((s) => `${naam(s)}: ${s.st === "oud" ? leeftijd(s.at, now).replace(" geleden", " oud").replace(/ \(.*\)/, "") : NL[s.st].toLowerCase()}`).join(" · ")
    : demo ? "Bronnen actueel · Home Assistant nog niet gekoppeld" : "Alle bronnen actueel";
  return (
    <button onClick={() => go("instellingen", "bronnen")} style={{ display: "flex", alignItems: "center", gap: 8, width: "calc(100% - 36px)", padding: "8px 12px", borderRadius: 12, border: 0, background: "var(--chip)", color: "var(--ink)", font: "inherit", fontSize: 12, textAlign: "left", cursor: "pointer", ...style }}>
      <span className="src-dot" style={{ background: col }} />
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{txt}</span>
      <span className="mute">›</span>
    </button>
  );
}

export default function Bronnen({ d }) {
  const now = useNow();
  const e = d.energy;
  const b = e.balans;
  const list = (d.sources || []).map((s) => ({ ...s, st: statusNu(s, now) }));
  return (
    <>
      <div className="card" style={{ padding: "4px 0" }}>
        {list.map((s) => (
          <div key={s.key} style={{ display: "flex", gap: 12, padding: "12px 18px", borderTop: s === list[0] ? 0 : "1px solid var(--line)" }}>
            <span className="src-dot" style={{ background: KLEUR[s.st], marginTop: 5 }} />
            <span style={{ flex: 1, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <b style={{ fontSize: 14, fontWeight: 600 }}>{s.label}</b>
                <span style={{ fontSize: 12, fontWeight: 600, color: KLEUR[s.st] === "var(--bar)" ? "var(--mute)" : KLEUR[s.st], flex: "none" }}>{NL[s.st]}</span>
              </span>
              <span className="mute" style={{ fontSize: 12 }}>
                {s.st === "demo" ? "" : s.at ? `Laatst bijgewerkt: ${leeftijd(s.at, now)}` : s.st === "ok" ? "Bijgewerkt (tijd onbekend)" : "Laatst bijgewerkt: nog nooit"}{s.st !== "demo" && s.maxMin ? ` · verwacht elke ${s.maxMin >= 120 ? `${Math.round(s.maxMin / 60)} uur` : `${s.maxMin} min`}` : ""}
              </span>
              {s.err && <span style={{ fontSize: 12, color: "var(--bad)" }}>{s.err}</span>}
              {s.note && <span className="mute" style={{ fontSize: 11 }}>{s.note}</span>}
            </span>
          </div>
        ))}
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 className="h2">Energiebalans nu</h2>
        <p className="note">De laadpaal zit achter je slimme meter. De P1 ziet woning en auto dus samen. Daarom: <b>woning = zon + net − auto</b>. Zo telt de auto niet dubbel.</p>
        <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: "6px 10px", alignItems: "center", fontSize: 14 }}>
          <span>Zon</span><Q q={e.q?.zon} style={{ justifySelf: "start" }} /><span className="num">{nf(e.zon ?? 0)} W</span>
          <span>+ Net</span><Q q={e.q?.net} style={{ justifySelf: "start" }} /><span className="num">{nf(e.net ?? 0)} W</span>
          <span>− Auto</span><Q q={e.q?.auto} style={{ justifySelf: "start" }} /><span className="num">{nf(e.auto ?? 0)} W</span>
          <b style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>= Woning</b><span style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}><Q q={e.q?.huis} /></span><b className="num" style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>{nf(e.huis ?? 0)} W</b>
        </div>
        {b ? (
          <span style={{ fontSize: 13, color: b.msg ? "var(--sun)" : "var(--good)" }}>{b.msg || "Balans klopt: niets dubbel geteld, niets negatief."}</span>
        ) : (
          <span className="mute" style={{ fontSize: 12 }}>De balanscontrole draait zodra Home Assistant echte net- en laadcijfers geeft. Nu zijn net, auto en woning een voorbeeld.</span>
        )}
        <span className="mute" style={{ fontSize: 11 }}>{["zon", "net", "auto"].map((k) => e.q?.[k]?.src && `${k}: ${e.q[k].src}`).filter(Boolean).join(" · ")}</span>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 className="h2">Wat betekenen de labels?</h2>
        {Object.entries(Q_UITLEG).map(([k, t]) => (
          <div key={k} style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
            <span style={{ width: 78, flex: "none" }}><Q q={k} /></span>
            <span className="mute" style={{ fontSize: 13, lineHeight: 1.4 }}>{t}</span>
          </div>
        ))}
      </div>
    </>
  );
}
