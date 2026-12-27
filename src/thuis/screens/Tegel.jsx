// Eén knop als tegel. Scènes tonen hun kleurbolletje.
import { Icon } from "../icons.jsx";

export default function Tegel({ a }) {
  return (
    <button className={`act-tile${a.on ? " on" : ""}`} onClick={a.run} style={{ "--ac": a.c }} aria-pressed={a.on ? true : undefined}>
      <span className="act-ic">{a.dot ? <i className="sc-dot groot" style={{ background: a.dot, boxShadow: `0 0 10px ${a.dot}` }} /> : <Icon d={a.icon} size={18} />}</span>
      <span>{a.k || a.t}</span>
    </button>
  );
}
