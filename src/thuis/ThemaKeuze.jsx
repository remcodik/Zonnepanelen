// Schakelaar Automatisch; staat hij uit, dan kies je zelf licht of donker. In Instellingen en bij de widgets.
import { useThema, zetThema } from "./thema.js";

export default function ThemaKeuze() {
  const { auto, dark } = useThema();
  return (
    <div className="thema">
      <div className="thema-rij">
        <span><b>Automatisch</b><small>{auto ? `Volgt je toestel, nu ${dark ? "donker" : "licht"}` : "Uit: je kiest zelf"}</small></span>
        <button className="switch" aria-label="Automatisch licht of donker" aria-pressed={auto} onClick={() => zetThema(auto ? (dark ? "dark" : "light") : null)}><span /></button>
      </div>
      {!auto && (
        <div className="seg" role="group" aria-label="Licht of donker" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <button aria-pressed={!dark} onClick={() => zetThema("light")}>☀ Licht</button>
          <button aria-pressed={dark} onClick={() => zetThema("dark")}>☾ Donker</button>
        </div>
      )}
    </div>
  );
}
