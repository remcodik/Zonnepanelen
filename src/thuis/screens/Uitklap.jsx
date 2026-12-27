// Ingeklapt blok onderaan een tab: kop met ▾, tik = open. Zelfde vorm op elk scherm.
import { useEffect, useRef, useState } from "react";

export default function Uitklap({ titel, sub, open: open0 = false, stil = false, id, children }) {
  const [open, setOpen] = useState(open0);
  const el = useRef();
  // Van buitenaf openen (bijv. een link die hierheen springt).
  useEffect(() => {
    if (!open0) return;
    setOpen(true);
    if (stil) return;
    const t = setTimeout(() => el.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    return () => clearTimeout(t);
  }, [open0]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="uk" id={id} ref={el}>
      <button className="uk-kop" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><b>{titel}</b>{sub && <small>{sub}</small>}</span>
        <i aria-hidden="true">{open ? "▴" : "▾"}</i>
      </button>
      {open && <div className="uk-in">{children}</div>}
    </section>
  );
}
