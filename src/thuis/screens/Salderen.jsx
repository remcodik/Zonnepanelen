// Bovenaan Inzicht > Prijzen: wat het einde van salderen per jaar kost.
import { saldeerKosten } from "../dynamisch.js";
import { useNota } from "../jaarnota.js";
import { euro, nf, nlDate } from "../format.js";
import { SALDERING_END } from "../../calc.js";

const kwh = (v) => nf(Math.round(v / 100) * 100);

export default function Salderen({ data }) {
  const nota = useNota();
  if (!data?.saldeer) return null; // laden of fout: dat meldt de kaart eronder al
  const k = saldeerKosten(data, nota);
  if (!k) return <div className="card va"><p className="note">Vul bij Instellingen je tarieven vanaf 1 januari 2027 in, dan zie je hier wat het einde van salderen je kost.</p></div>;
  const bedrag = k.laag === k.hoog ? `ongeveer ${euro(k.hoog, 0)}` : `${euro(k.laag, 0)} tot ${euro(k.hoog, 0)}`;
  return (
    <div className="card va" style={{ gap: 4 }}>
      <h2 className="hz-groot">Zonder salderen betaal je {bedrag} per jaar meer</h2>
      <p className="note">{nlDate() < SALDERING_END ? "Vanaf 1 januari 2027. " : ""}{k.nota ? "Volgens je jaarafrekening over 2026." : k.heel ? "Gemeten over de afgelopen 12 maanden." : `Schatting: ${k.gemeten} van de ${k.dagen} dagen gemeten.`}</p>
      <details className="va-uitleg"><summary>Uitleg</summary><p className="note">
        Tot en met 2026 streepte je teruggeleverde stroom weg tegen wat je afnam. Vanaf 2027 krijg je daar alleen de vergoeding voor, {euro(k.perKwh, 3)} per kWh minder.
        {" "}Dat geldt voor {k.nota || k.laag === k.hoog ? kwh(k.kwhHoog) : `${kwh(k.kwhLaag)} tot ${kwh(k.kwhHoog)}`} kWh per jaar.
        {!k.heel && !k.nota && " Je zonopbrengst is echt. Wat het huis en de auto vragen, is geschat voor de dagen zonder meting. Hoe meer dagen gemeten, hoe kleiner het verschil tussen de twee bedragen."}
      </p></details>
    </div>
  );
}
