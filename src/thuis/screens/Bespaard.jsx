// Inzicht > Stroom: wat je wijzigingen tot nu toe schelen, en welke hoeveel. Het rekenwerk staat in bespaard.js.
import { useMemo } from "react";
import { euro, nf } from "../format.js";
import { gasActies, optellen, stroomActies } from "../bespaard.js";
import { useGasPeriodes } from "../gasperiodes.js";
import { useDoelen } from "../doelen.js";
import { useStekker } from "../stekker.js";
import { warmDeel } from "../../../api/_lib/doelen.js";
import { NA_MIN } from "../../../api/_lib/voorna.js";
import Uitklap from "./Uitklap.jsx";

const datum = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "short" }).replace(".", "");
const bedrag = (v) => `±${v < 0 ? "−" : ""}${euro(Math.abs(v), 0)}`;
const namen = (l) => l.map((n) => n.tekst).join(" + ");

function Rij({ a, notities, w, jaar, sub, wacht, toeval }) {
  const meer = a.soort === "stroom" ? w < 0 : a.pct > 0;
  const hoeveel = wacht ? null : a.soort === "stroom" ? `±${nf(Math.abs(w))} W ${meer ? "meer" : "minder"}` : `±${nf(Math.abs(a.pct))}% ${meer ? "meer" : "minder"}`;
  return (
    <div className={a.soort === "gas" ? "g-gas" : "g-stroom"}>
      <i style={{ background: "var(--a)" }} />
      <span>{namen(notities)}<small>{[a.soort, datum(a.van), sub].filter(Boolean).join(" · ")}</small></span>
      <b className="num">{wacht ? "–" : toeval || jaar == null ? hoeveel : `${bedrag(jaar)}/jr`}{!wacht && <small>{toeval ? "kan toeval zijn" : jaar == null ? "" : hoeveel}</small>}</b>
    </div>
  );
}

export default function Bespaard({ v, d, tariffs, nt }) {
  const gp = useGasPeriodes(), { doel } = useDoelen(), st = useStekker(d);
  const gemeten = useMemo(() => (st.demo ? [] : [st.app, ...st.klaar].filter(Boolean)), [st.demo, st.app, st.klaar]);
  const acties = useMemo(() => {
    if (!nt.lijst) return [];
    const gd = v.gas?.dagen || [];
    return [...stroomActies(v.dagen, nt.lijst, tariffs, gemeten), ...(gp.fout || !gp.lijst ? [] : gasActies(gd, gp.lijst, nt.lijst, warmDeel(gd, doel?.warm), tariffs))];
  }, [v, nt.lijst, tariffs, gemeten, gp.lijst, gp.fout, doel?.warm]);
  const t = optellen(acties), gasOpen = acties.some((a) => a.soort === "gas") && !t?.soorten.includes("gas");
  const sub = nt.fout ? "Nu niet te laden" : !nt.lijst ? "Laden…" : t ? `${t.soorten.join(" en ")} samen, sinds ${datum(t.sinds)}`.replace(/^(stroom|gas) samen/, "alleen $1") : acties.length ? "Nog te kort gemeten" : "Nog geen wijziging genoteerd";
  const meet = acties.find((a) => a.meet)?.meet;
  return (
    <Uitklap titel="Wat je bespaart" open stil sub={sub.charAt(0).toUpperCase() + sub.slice(1)}>
      {t && <div className="va-cijfers">
        <div><span>Tot nu toe</span><b className="num">{bedrag(t.totNu)}</b></div>
        <div><span>Per jaar, als dit zo blijft</span><b className="num">{bedrag(t.jaar)}</b></div>
      </div>}
      {nt.lijst && !acties.length && <p className="note">Zet bij Wat je hebt veranderd wat je aanpast, met de dag erbij. Dan zie je hier wat het scheelt.</p>}
      {acties.length > 0 && <div className="wz">
        {acties.flatMap((a) => (a.delen || [a]).map((x, i) => (
          <Rij key={`${a.soort}${a.van}${i}`} a={a} notities={x.notities} w={x.w} jaar={x.jaar} wacht={a.wacht} toeval={!a.wacht && !a.zeker} sub={a.wacht || (!a.delen && a.notities.length > 1 ? "samen gemeten" : null)} />
        )))}
      </div>}
      {meet && <p className="note">Apart zien? Zet {meet.toLowerCase()} één dag aan, aan de meetstekker. Dan splitst de app dit.</p>}
      {gp.fout && <p className="note">Gas is nu niet te berekenen: {gp.fout}</p>}
      {acties.length > 0 && <details className="va-uitleg"><summary>Uitleg</summary>
        <p className="note">Stroom: wat er altijd aan staat, gemeten in de nachten voor en na je wijziging, keer 24 uur. Minder koken of wassen telt dus niet mee. Draait een pomp overdag vaker dan &apos;s nachts, dan is het echt iets minder. Alles tegen je stroomtarief; met eigen zon scheelt het minder.</p>
        <p className="note">Gas: omgerekend naar hetzelfde weer, pas na {NA_MIN} hele dagen.{gasOpen ? " Tot die tijd zit gas niet in het bedrag." : ""} Wat je op dezelfde dag veranderde, ziet de meter alleen samen. &quot;Kan toeval zijn&quot; telt niet mee in het totaal.</p>
      </details>}
    </Uitklap>
  );
}
