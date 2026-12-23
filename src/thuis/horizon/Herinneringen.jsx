// Eén regel op Dag met wat er openstaat. Tik = de hele lijst klapt uit over het scherm, want Dag scrolt niet.
// Niets open of nog niet gekoppeld: geen regel.
import { useEffect, useRef, useState } from "react";
import { useHerinneringen, wanneer } from "../herinneringen.js";

export default function Herinneringen({ d, now }) {
  const [open, setOpen] = useState(false);
  const h = useHerinneringen(d, open);
  const el = useRef();
  useEffect(() => {
    if (!open) return;
    const buiten = (e) => !el.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", buiten);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", buiten); document.removeEventListener("keydown", esc); };
  }, [open]);

  const n = h.openstaand.length;
  if (!h.er || (!open && !n && !(h.fout && !h.geladen))) return null;
  const eerste = h.openstaand[0];
  const w = eerste && wanneer(eerste.due, now);
  return (
    <div className="hz-her" ref={el}>
      {open && (
        <div className="dag-meer her-paneel" role="dialog" aria-label="Herinneringen">
          <ul>
            {h.alles.map((x) => {
              const af = Boolean(h.klaar[x.uid]), wx = wanneer(x.due, now);
              return (
                <li key={x.uid}>
                  <button role="checkbox" aria-checked={af} onClick={() => h.zet(x, !af)}>
                    <i aria-hidden="true">{af ? "✓" : ""}</i>
                    <span><b>{x.titel}</b>{x.notitie && <small>{x.notitie}</small>}</span>
                    {wx.tekst && <em className={wx.rang === 0 && !af ? "laat" : ""}>{wx.tekst}</em>}
                  </button>
                </li>
              );
            })}
          </ul>
          {h.fout && <p>{h.fout}</p>}
          {!h.fout && !n && <p>Alles gedaan.</p>}
        </div>
      )}
      <button className="her-regel" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Herinneringen{n > 0 && <sup>{n}</sup>}</span>
        <b>{eerste ? eerste.titel : h.fout ? "niet geladen" : "alles gedaan"}</b>
        {w?.tekst && <em className={w.rang === 0 ? "laat" : ""}>{w.tekst}</em>}
        <i aria-hidden="true">{open ? "▾" : "▴"}</i>
      </button>
    </div>
  );
}
