// Eén regel op Dag met een slimme regel die vandaag nog een sein geeft. Het rondje vinkt hem af: dan komt er
// vandaag geen sein, en brandt het al, dan stopt het. Morgen geldt de regel weer gewoon.
import { useEffect, useState } from "react";
import { seinen } from "../seinen.js";

const TERUG = 8000; // zo lang blijft een afgevinkt sein staan om hem terug te zetten

export default function Sein({ d, now, go }) {
  const [net, setNet] = useState(null);
  useEffect(() => {
    if (!net) return;
    const x = setTimeout(() => setNet(null), TERUG);
    return () => clearTimeout(x);
  }, [net]);
  const x = net || seinen(d, now)[0];
  if (!x) return null;
  const vink = async () => {
    const af = !net;
    setNet(af ? x : null);
    if (!(await d.slaOver(x.id, af))) setNet(af ? null : x);
  };
  return (
    <div className="her-rij">
      <button className="her-vink" role="checkbox" aria-checked={Boolean(net)} aria-label={`${x.titel}: vandaag geen sein`} onClick={vink}><i aria-hidden="true">{net ? "✓" : ""}</i></button>
      <button className="her-regel" aria-label={`${x.titel}, ${x.sub}. Naar Slimme regels`} onClick={() => go("instellingen", "regels")}>
        <b>{x.titel}</b><em>{net ? "vandaag geen sein" : x.sub}</em>
      </button>
    </div>
  );
}
