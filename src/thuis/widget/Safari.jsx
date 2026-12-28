// Een widget los op het beginscherm zetten kan alleen vanuit Safari. In de Thuis-app op het beginscherm is
// geen adresbalk of Delen; daar opent x-safari-https:// de echte Safari. Werkt dat niet, dan is er de kopieerknop.
import { useState } from "react";

export const OP_BEGINSCHERM = navigator.standalone === true; // bestaat alleen op iPhone en iPad
const adres = (id) => `${location.origin}/thuis/w.html#${id}`;
const Kompas = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg>;

export const NaarSafari = ({ id, titel, children = "Safari" }) => (
  <a className="wg-safari" href={adres(id).replace(/^https/, "x-safari-https")} aria-label={`${titel} openen in Safari`}><Kompas />{children}</a>
);

export function Kopieer({ id }) {
  const [tekst, setTekst] = useState("Kopieer link");
  const kopieer = () => (navigator.clipboard ? navigator.clipboard.writeText(adres(id)) : Promise.reject()).then(() => setTekst("Gekopieerd"), () => setTekst("Kopiëren lukt niet"));
  return <button className="wg-safari" onClick={kopieer}>{tekst}</button>;
}
