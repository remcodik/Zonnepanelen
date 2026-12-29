// Inzicht > Prijzen: loont een thuisbatterij, en wat leveren de alternatieven op?
import { useMemo } from "react";
import { batterijKeuze, LEVENSDUUR } from "../batterij.js";
import { euro, nf } from "../format.js";
import Uitklap from "./Uitklap.jsx";

const bereik = ([a, b]) => (a === b ? euro(a, 0) : `${euro(a, 0)} tot ${nf(b, 0)}`);
const jaar = ([a, b]) => {
  if (!Number.isFinite(b) || b > 40) return "nooit terug";
  const x = Math.round(a), y = Math.round(b);
  return x === y ? `${x} jaar` : `${x} tot ${y} jaar`;
};
const teken = ([a, b]) => (b <= 0 ? <b className="num" style={{ color: "var(--bad)" }}>kost {bereik([-b, -a])}</b> : <b className="num" style={{ color: "var(--good)" }}>{bereik([a, b])}</b>);

export default function Batterij({ data }) {
  const k = useMemo(() => batterijKeuze(data), [data]);
  if (!data) return null; // laden of fout: dat meldt de kaart erboven al
  if (!k) return <Uitklap titel="Thuisbatterij" sub="Tarief vanaf 2027 ontbreekt"><p className="note">Vul bij Instellingen je tarieven vanaf 1 januari 2027 in. Dan rekent de app uit of een batterij loont.</p></Uitklap>;
  const { beste, anders } = k;
  const loont = beste.jaren[1] < LEVENSDUUR;
  const heel = k.gemeten >= k.dagen - 5;
  const dyn = anders.dynamisch;
  return (
    <Uitklap titel="Thuisbatterij" sub={`${loont ? `${beste.naam}: ${jaar(beste.jaren)} om terug te verdienen` : "Verdient zich niet op tijd terug"}${heel ? "" : " · schatting"}`}>
      <div>
        {k.maten.map((m) => (
          <div className="ob-som" key={m.id}>
            <span>{m.naam}<small className="mute" style={{ display: "block", fontSize: 13 }}>kost ongeveer {euro(m.prijs, 0)}, terug in {jaar(m.jaren)}</small></span>
            <b className="num">{bereik(m.eur)}</b>
          </div>
        ))}
      </div>
      <p className="note">Besparing per jaar vanaf 2027, met jouw tarieven. Groter dan 5 kWh levert per euro minder op: 's nachts krijg je hem niet leeg en in de winter niet vol.</p>

      <h3 style={{ margin: "6px 0 0", fontSize: 16 }}>Zonder batterij</h3>
      <div>
        <div className="ob-som"><span>Auto in het weekend op zon laden</span>{teken(anders.auto)}</div>
        {dyn != null && <div className="ob-som"><span>Dynamisch contract</span>{teken([dyn, dyn])}</div>}
        <div className="ob-som"><span>Helft van de panelen uit</span>{teken(anders.half)}</div>
        <div className="ob-som"><span>Alle panelen uit</span>{teken(anders.uit)}</div>
      </div>
      <p className="note">Per jaar. {k.terug >= 0
        ? <>Terugleveren levert na kosten nog {euro(k.terug, 3)} per kWh op. Uitzetten kost je dus geld.</>
        : <>Terugleveren kost je {euro(-k.terug, 3)} per kWh. Uitzetten loont dan alleen op uren dat het huis en de auto niets vragen.</>}</p>

      <details className="va-uitleg"><summary>Hoe is dit berekend?</summary><p className="note">
        Per uur over de afgelopen {k.dagen} dagen: wat er anders het net op ging, gaat eerst in de batterij, en die levert zodra je stroom van het net nodig hebt.
        {" "}{heel ? "Alles is gemeten." : `${k.gemeten} van de ${k.dagen} dagen zijn gemeten. Voor de rest is je zonopbrengst echt en zijn het huis en de auto geschat. Elke gemeten dag maakt dit nauwkeuriger.`}
        {" "}Een stekkerbatterij laadt en levert hooguit 800 watt en geeft 75 tot 78% van de stroom terug, een vaste 85%. Terugverdienen rekent met 2% slijtage per jaar.
        {" "}Prijzen zijn van december 2026, met € 250 per stekkerbatterij voor een eigen groep. De auto laadt in het weekend op 4,2 kW als het dak minstens 2 kW overhoudt. De bedragen mag je niet optellen: de auto en de batterij willen dezelfde zon.
      </p></details>
    </Uitklap>
  );
}
