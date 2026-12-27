// Bovenaan Inzicht > Prijzen: wat het einde van salderen per jaar kost.
import { saldeerKosten } from "../dynamisch.js";
import { euro, nf, nlDate } from "../format.js";
import { SALDERING_END } from "../../calc.js";

const kwh = (v) => nf(Math.round(v / 100) * 100);

export default function Salderen({ data }) {
  if (!data?.saldeer) return null; // laden of fout: dat meldt de kaart eronder al
  const k = saldeerKosten(data);
  if (!k) return <div className="card va"><p className="note">Vul bij Instellingen je tarieven vanaf 1 januari 2027 in, dan zie je hier wat het einde van salderen je kost.</p></div>;
  const bedrag = k.laag === k.hoog ? `ongeveer ${euro(k.hoog, 0)}` : `${euro(k.laag, 0)} tot ${euro(k.hoog, 0)}`;
  return (
    <div className="card va" style={{ gap: 4 }}>
      <h2 className="hz-groot">Zonder salderen betaal je {bedrag} per jaar meer</h2>
      <p className="note">{nlDate() < SALDERING_END ? "Vanaf 1 januari 2027. " : ""}{k.heel ? "Gemeten over de afgelopen 12 maanden." : `Schatting: ${k.gemeten} van de ${k.dagen} dagen gemeten.`}</p>
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">
        Nu streep je teruggeleverde stroom weg tegen wat je afneemt. Straks krijg je daar alleen de vergoeding voor, {euro(k.perKwh, 3)} per kWh minder.
        {" "}Dat geldt voor {k.laag === k.hoog ? kwh(data.saldeer.hoog) : `${kwh(data.saldeer.laag)} tot ${kwh(data.saldeer.hoog)}`} kWh per jaar.
        {!k.heel && " Je zonopbrengst is echt. Wat het huis en de auto vragen, is geschat voor de dagen zonder meting. Hoe meer dagen gemeten, hoe kleiner het verschil tussen de twee bedragen."}
      </p></details>
    </div>
  );
}
