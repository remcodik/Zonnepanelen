// Huis > Recepten: bewaren uit Instagram, tags, opmerkingen en boodschappen.
//   #recepten · #recepten/<id> · #recepten/wijzig-<id> · #recepten/nieuw(-<id van de iPhone>) · #recepten/instellen
import { useEffect, useRef, useState } from "react";
import { BOODSCHAPPEN } from "../../../api/_lib/thuis-config.js";
import { useRecepten, naarBoodschappen, haalRecept, haalFoto, maakKlein, fotoUrl } from "../recepten.js";
import { TAGS, LINK, isInsta, leesRecept, herlees, zonderScherm, schoonOp, leesIngredient, toonIngredient, vanPagina } from "../recept.js";
import { Steps } from "./Wekker.jsx";
import paginaLezer from "../pagina-lezer.js?raw";

const om = (l, x) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
const alleTags = (recepten) => [...new Set([...TAGS, ...(recepten || []).flatMap((r) => r.tags)])];

function Chips({ tags, aan, tik, label }) {
  return (
    <div className="rc-chips" role="group" aria-label={label}>
      {tags.map((t) => <button key={t} aria-pressed={aan.includes(t)} onClick={() => tik(t)}>{t}</button>)}
    </div>
  );
}

// Tekstvak met knop ernaast (ingrediënt, tag, stap). Enter voegt ook toe.
function VoegToe({ label, hint, voeg }) {
  const [v, setV] = useState("");
  const doe = (e) => { e.preventDefault(); if (v.trim()) { voeg(v.trim()); setV(""); } };
  return (
    <form className="rc-voeg" onSubmit={doe}>
      <input value={v} onChange={(e) => setV(e.target.value)} aria-label={label} placeholder={hint} enterKeyHint="done" />
      <button className="pill">Voeg toe</button>
    </form>
  );
}

// Naar de post of pagina zelf. Een Instagram-link opent op de iPhone de Instagram-app, als die erop staat.
function NaarBron({ link }) {
  if (!/^https?:\/\//i.test(link || "")) return null;
  return <a className="pill rc-bron" href={link} target="_blank" rel="noreferrer">{isInsta(link) ? "Open in Instagram ›" : "Open het origineel ›"}</a>;
}

// Bord in kleur van de tags: voor recepten zonder foto (Instagram geeft de foto niet mee).
const BORD = [["Vis", "#F07F5A"], ["Kip", "#E0A860"], ["Vlees", "#A9503A"], ["Nagerecht", "#A9744F"], ["Vega", "#4C9A57"]];
function Bord({ tags }) {
  const kl = BORD.filter(([t]) => tags.includes(t)).map(([, c]) => c);
  const a = kl[0] || "#D9A441", b = kl[1] || "#F3E3C3";
  return <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="#E9E5DA" /><circle cx="32" cy="32" r="22" fill={a} /><circle cx="25" cy="27" r="8" fill={b} /><circle cx="40" cy="31" r="6" fill="#F7C27A" /><circle cx="30" cy="42" r="5" fill={b} /></svg>;
}

// Wijzigingen die nog niet bewaard zijn, blijven op dit apparaat staan als je het scherm verlaat.
const CONCEPT = "thuis:receptconcept:";
const leesConcept = (id) => { try { return JSON.parse(localStorage.getItem(CONCEPT + id)); } catch { return null; } };
const zetConcept = (id, c) => { try { if (c) localStorage.setItem(CONCEPT + id, JSON.stringify(c)); else localStorage.removeItem(CONCEPT + id); } catch { /* opslag vol: dan alleen in beeld */ } };
const telIng = (l) => l.filter((i) => !i.kop).length;

function Lijst({ rc, go }) {
  const [zoek, setZoek] = useState("");
  const [filter, setFilter] = useState(() => { const t = sessionStorage.getItem("thuis:recepttag"); sessionStorage.removeItem("thuis:recepttag"); return t ? [t] : []; });
  const all = rc.recepten;
  if (!all) return <p className="note">{rc.fout ? `Recepten laden lukt niet: ${rc.fout}` : "Recepten laden…"}</p>;
  const z = zoek.trim().toLowerCase();
  const list = all.filter((r) => filter.every((t) => r.tags.includes(t)) && (!z || [r.naam, r.notitie, ...r.tags, ...r.ing.map((i) => i.n)].join(" ").toLowerCase().includes(z)));
  return (
    <div className="rc">
      <button className="rc-groot" onClick={() => go("recepten", "nieuw")}>+ Nieuw recept</button>
      {rc.nieuw.map((n) => (
        <button key={n.id} className="rc-klaar" onClick={() => go("recepten", `nieuw-${n.id}`)}>
          <span><b>{(n.tekst && leesRecept(n.tekst).naam) || "Nieuw van je iPhone"}</b><small>{n.tekst ? "Kijk na en bewaar" : isInsta(n.link) ? "Alleen de link. De tekst ontbreekt nog." : "Tik om het recept op te halen"}</small></span>
          <i aria-hidden="true">›</i>
        </button>
      ))}
      {all.length > 0 && <>
        <input type="search" value={zoek} onChange={(e) => setZoek(e.target.value)} aria-label="Zoek in recepten" placeholder="Zoek op naam of ingrediënt" />
        <Chips label="Filter op tag" tags={alleTags(all)} aan={filter} tik={(t) => setFilter(om(filter, t))} />
        <div className="rc-tel"><span>{list.length === 1 ? "1 recept" : `${list.length} recepten`}</span>{(filter.length > 0 || z) && <button className="act-link" onClick={() => { setFilter([]); setZoek(""); }}>Wis filters</button>}</div>
      </>}
      {list.map((r) => (
        <button key={r.id} className="rc-rij" onClick={() => go("recepten", r.id)}>
          {r.foto ? <img className="rc-mini" src={fotoUrl(r)} alt="" loading="lazy" width="52" height="52" /> : <Bord tags={r.tags} />}
          <span><b>{r.naam}</b><small>{r.tags.join(" · ") || "Nog geen tags"}</small></span>
        </button>
      ))}
      {!all.length && !rc.nieuw.length && <p className="note">Nog geen recepten. Plak een tekst via Nieuw recept, of deel straks rechtstreeks vanuit Instagram.</p>}
      {all.length > 0 && !list.length && <p className="note">Geen recept gevonden. Zet een tag uit of wis de filters.</p>}
      <button className="act-link rc-onder" onClick={() => go("recepten", "instellen")}>Delen vanaf je iPhone instellen ›</button>
    </div>
  );
}

function Recept({ d, r, rc, go }) {
  const [pers, setPers] = useState(r.pers);
  const [uit, setUit] = useState([]);
  const [notitie, setNotitie] = useState(r.notitie);
  const [weg, setWeg] = useState(false);
  const [bezig, setBezig] = useState(false);
  const k = pers / r.pers;
  const nodig = r.ing.filter((x, i) => !x.kop && !uit.includes(i)).map((i) => toonIngredient(i, k));
  const st = d.live ? d.states?.[BOODSCHAPPEN] : null;
  const gekoppeld = Boolean(st) && st.state !== "unavailable";
  const probeer = async (f, ok) => {
    setBezig(true);
    try { const x = await f(); if (ok) d.say(typeof ok === "function" ? ok(x) : ok); return true; } catch (e) { d.say(e.message); return false; } finally { setBezig(false); }
  };
  const boodschap = () => gekoppeld
    ? probeer(() => naarBoodschappen(nodig), (x) => (x.toegevoegd ? `${x.toegevoegd} op je boodschappenlijst${x.alOpLijst ? `, ${x.alOpLijst} stond er al op` : ""}` : "Alles stond al op je lijst"))
    : probeer(() => navigator.clipboard.writeText(nodig.join("\n")), "Gekopieerd. Plak ze in Herinneringen.");
  return (
    <div className="rc">
      {r.foto > 0 && <img className="rc-foto" src={fotoUrl(r)} alt={`Foto van ${r.naam}`} />}
      <h2 className="rc-naam">{r.naam}</h2>
      <NaarBron link={r.link} />
      {r.tags.length > 0 && <Chips label="Tags, tik om te filteren" tags={r.tags} aan={[]} tik={(t) => { sessionStorage.setItem("thuis:recepttag", t); go("recepten"); }} />}
      <section>
        <div className="rc-kop"><h3>Ingrediënten</h3>
          <span className="rc-pers"><button onClick={() => setPers(Math.max(1, pers - 1))} aria-label="Minder personen">−</button><span aria-live="polite">{pers} pers.</span><button onClick={() => setPers(Math.min(50, pers + 1))} aria-label="Meer personen">+</button></span>
        </div>
        {r.ing.length > 0 && <p className="note">Tik weg wat je al in huis hebt.</p>}
        {r.ing.map((i, n) => i.kop ? <h4 key={n} className="rc-groep">{i.n}</h4> : (
          <button key={n} className="rc-ing" role="checkbox" aria-checked={!uit.includes(n)} onClick={() => setUit(om(uit, n))}><i aria-hidden="true">✓</i><span>{toonIngredient(i, k)}</span></button>
        ))}
        <VoegToe label="Ingrediënt toevoegen" hint="Bijv. 2 el sojasaus" voeg={(v) => { const i = leesIngredient(v); probeer(() => rc.bewaar({ ...r, ing: [...r.ing, { ...i, q: i.q && i.q / k, q2: i.q2 && i.q2 / k }] })); }} />
        {r.ing.length > 0 && <button className="rc-groot" disabled={!nodig.length || bezig} onClick={boodschap}>{gekoppeld ? `Zet ${nodig.length} op de boodschappenlijst` : `Kopieer ${nodig.length} voor je boodschappenlijst`}</button>}
        {!gekoppeld && r.ing.length > 0 && <button className="act-link" onClick={() => go("recepten", "instellen")}>Koppel je boodschappenlijst ›</button>}
      </section>
      <section>
        <label className="rc-kop" htmlFor="rc-not"><h3>Mijn opmerkingen</h3></label>
        <textarea id="rc-not" rows="3" value={notitie} onChange={(e) => setNotitie(e.target.value)} placeholder="Wat doe je de volgende keer anders?" />
        {notitie !== r.notitie && <button className="rc-groot" disabled={bezig} onClick={() => probeer(() => rc.bewaar({ ...r, notitie }).then((b) => setNotitie(b.notitie)), "Opmerking bewaard")}>Bewaar opmerking</button>}
      </section>
      <section>
        <h3>Bereiding</h3>
        {r.stap.length ? <ol className="rc-stap">{r.stap.map((s, i) => <li key={i}>{s}</li>)}</ol> : <p className="note">Nog geen stappen. Voeg ze toe via Wijzig recept{r.link ? ", of kijk in de video" : ""}.</p>}
      </section>
      <section className="rc-knoppen">
        {schoonOp(r) && <p className="note">In dit recept staan nog regels van je scherm of dubbele regels. Je haalt ze in één keer weg via Wijzig recept.</p>}
        <button className="pill" onClick={() => go("recepten", `wijzig-${r.id}`)}>Wijzig recept</button>
        {!weg ? <button className="act-link" onClick={() => setWeg(true)}>Verwijder recept</button>
          : <span className="rc-weg"><button className="pill" onClick={() => setWeg(false)}>Toch houden</button><button className="pill fout" disabled={bezig} onClick={() => probeer(() => rc.verwijder(r.id), "Recept verwijderd").then((ok) => ok && location.replace("#recepten"))}>Ja, verwijder</button></span>}
      </section>
    </div>
  );
}

// Eén formulier voor nakijken na het inlezen én voor later wijzigen.
function Formulier({ d, r0, rc, nieuwId, onKlaar, onTekst, onWeg }) {
  const sleutel = r0.id || nieuwId;
  const [c0, setC0] = useState(() => (sleutel ? leesConcept(sleutel) : null));
  const [r, setR] = useState(c0 ? { ...r0, ...c0.r } : r0);
  const [stap, setStap] = useState(c0 ? c0.stap : r0.stap.join("\n"));
  const [rest, setRest] = useState(c0 ? c0.rest : r0.rest || []);
  const [tekst, setTekst] = useState(c0 ? c0.tekst : r0.tekst || "");
  const eerste = useRef(true);
  useEffect(() => {
    if (eerste.current) { eerste.current = false; return; }
    if (sleutel) zetConcept(sleutel, { at: Date.now(), r: { naam: r.naam, pers: r.pers, ing: r.ing, tags: r.tags, notitie: r.notitie, link: r.link }, stap, rest, tekst });
  }, [sleutel, r, stap, rest, tekst]);
  const opnieuw = () => {
    eerste.current = true;
    zetConcept(sleutel, null);
    setR(r0); setStap(r0.stap.join("\n")); setRest(r0.rest || []); setTekst(r0.tekst || ""); setC0(null);
  };
  const stappen = stap.split("\n").map((s) => s.trim()).filter(Boolean);
  const net = schoonOp({ ing: r.ing, stap: stappen });
  // Tekst gewijzigd: alleen het verschil gaat naar het recept, wat je zelf aanpaste blijft staan.
  const pasTekst = (t) => {
    const n = herlees({ ...r, rest, stap: stappen }, tekst, t);
    setR((c) => ({ ...c, naam: n.naam, pers: n.pers, ing: n.ing, tags: n.tags }));
    setStap(n.stap.join("\n"));
    setRest(n.rest);
    setTekst(t);
    onTekst?.(t);
  };
  const [bezig, setBezig] = useState(false);
  const [foto, setFoto] = useState(); // undefined = laten zoals het is, null = weg, tekst = nieuwe foto
  const [fotoMeld, setFotoMeld] = useState("");
  const zelf = useRef(false); // zelf gekozen gaat voor de foto van de site
  const adres = r0.fotoAdres;
  useEffect(() => {
    if (!adres) return;
    let weg = false;
    setFotoMeld("Foto ophalen…");
    haalFoto(adres).then((f) => { if (!weg && !zelf.current) { setFoto(f); setFotoMeld(""); } }, () => { if (!weg && !zelf.current) setFotoMeld("De foto ophalen lukt niet. Kies er zelf een."); });
    return () => { weg = true; };
  }, [adres]);
  const kies = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    zelf.current = true;
    try { setFoto(await maakKlein(f)); setFotoMeld(""); } catch (x) { setFotoMeld(x.message); }
  };
  const beeld = foto === undefined ? fotoUrl(r0) : foto;
  const zet = (x) => setR((c) => ({ ...c, ...x }));
  const plusStap = (t) => setStap((s) => [s.trim(), t].filter(Boolean).join("\n"));
  const bewaar = async () => {
    setBezig(true);
    await rc.vergeetTekst();
    try {
      const { rest: _, fotoAdres: _f, ...kaal } = r;
      const b = await rc.bewaar({ ...kaal, tekst, stap: stappen }, nieuwId, foto && foto.slice(foto.indexOf(",") + 1));
      if (sleutel) zetConcept(sleutel, null);
      d.say("Recept bewaard");
      onKlaar(b);
    } catch (e) { d.say(e.message); setBezig(false); }
  };
  return (
    <div className="rc">
      {!r0.id && <p className="rc-zin">{telIng(r.ing)} {telIng(r.ing) === 1 ? "ingrediënt" : "ingrediënten"} en {stappen.length} {stappen.length === 1 ? "stap" : "stappen"} gevonden. Pas aan wat niet klopt.</p>}
      {c0 && <div className="rc-let"><p>Je vorige wijzigingen staan hier nog, maar zijn nog niet bewaard.</p>{r0.id && <button className="pill" onClick={opnieuw}>Toch niet wijzigen</button>}</div>}
      {net && <div className="rc-let"><p>Er staan regels van je scherm of dubbele regels in. Opschonen maakt van {r.ing.length} regels ingrediënten er {net.ing.length} en van {stappen.length} stappen {net.stap.length}.</p><button className="pill" onClick={() => { zet({ ing: net.ing }); setStap(net.stap.join("\n")); }}>Schoon op</button></div>}
      <label>Naam<input value={r.naam} onChange={(e) => zet({ naam: e.target.value })} placeholder="Naam van het recept" /></label>
      <section>
        <h3>Foto</h3>
        {beeld && <img className="rc-foto" src={beeld} alt="Foto bij dit recept" />}
        {fotoMeld && <p className="note" role="status">{fotoMeld}</p>}
        <div className="rc-fotoknop">
          <label className="pill">{beeld ? "Andere foto" : "Kies foto of schermafdruk"}<input type="file" accept="image/*" onChange={kies} /></label>
          {beeld && <button className="pill" onClick={() => { zelf.current = true; setFoto(null); setFotoMeld(""); }}>Foto weg</button>}
        </div>
      </section>
      <section>
        <h3>Tags</h3>
        <Chips label="Tags kiezen" tags={alleTags([...(rc.recepten || []), r])} aan={r.tags} tik={(t) => zet({ tags: om(r.tags, t) })} />
        <VoegToe label="Eigen tag" hint="Eigen tag, bijv. Kerst" voeg={(v) => { const t = alleTags(rc.recepten).find((x) => x.toLowerCase() === v.toLowerCase()) || v.slice(0, 24); if (!r.tags.includes(t)) zet({ tags: [...r.tags, t] }); }} />
      </section>
      <section>
        <div className="rc-kop"><h3>Ingrediënten</h3>
          <span className="rc-pers"><button onClick={() => zet({ pers: Math.max(1, r.pers - 1) })} aria-label="Minder personen">−</button><span aria-live="polite">{r.pers} pers.</span><button onClick={() => zet({ pers: Math.min(50, r.pers + 1) })} aria-label="Meer personen">+</button></span>
        </div>
        <p className="note">Voor hoeveel personen is dit recept geschreven?</p>
        {r.ing.map((i, n) => (
          <div key={n} className={i.kop ? "rc-ing rc-groep" : "rc-ing"}><span>{toonIngredient(i)}</span><button onClick={() => zet({ ing: r.ing.filter((_, m) => m !== n) })} aria-label={`Verwijder ${i.n}`}>×</button></div>
        ))}
        <VoegToe label="Ingrediënt toevoegen" hint="Bijv. 2 el sojasaus" voeg={(v) => zet({ ing: [...r.ing, leesIngredient(v)] })} />
      </section>
      {rest.length > 0 && <section>
        <h3>Niet herkend</h3>
        <p className="note">Deze regels gaan niet mee, tenzij je ze toevoegt.</p>
        {rest.map((t, n) => {
          const klaar = (f) => () => { f(t); setRest(rest.filter((_, m) => m !== n)); };
          return <div key={n} className="rc-rest"><p>{t}</p><button className="pill" onClick={klaar((x) => zet({ ing: [...r.ing, leesIngredient(x)] }))}>+ Ingrediënt</button><button className="pill" onClick={klaar(plusStap)}>+ Stap</button></div>;
        })}
      </section>}
      <label>Bereiding, één stap per regel<textarea rows="6" value={stap} onChange={(e) => setStap(e.target.value)} /></label>
      <details className="rc-tekst">
        <summary>{tekst ? "Tekst waar dit uit komt" : "Tekst plakken"}</summary>
        <p className="note">Pas je hier iets aan, dan verandert het recept hierboven mee. Wat je zelf al had gewijzigd, blijft staan.</p>
        <textarea rows="9" value={tekst} aria-label="Tekst van het recept" onChange={(e) => pasTekst(e.target.value)} />
      </details>
      <label>Mijn opmerkingen<textarea rows="3" value={r.notitie} onChange={(e) => zet({ notitie: e.target.value })} placeholder="Bijv. minder zout, kinderen vonden dit lekker" /></label>
      <label>Link<input inputMode="url" autoCapitalize="none" value={r.link} onChange={(e) => zet({ link: e.target.value })} placeholder="https://www.instagram.com/…" /></label>
      <NaarBron link={r.link} />
      <button className="rc-groot" disabled={bezig} onClick={bewaar}>{bezig ? "Bewaren…" : "Bewaar recept"}</button>
      {onWeg && <button className="act-link" onClick={() => { zetConcept(sleutel, null); onWeg(); }}>Gooi dit weg</button>}
    </div>
  );
}

const DRAFT = "thuis:receptconcept"; // getypte tekst overleeft het sluiten van de app
function Nieuw({ d, rc, id, go }) {
  const stuk = id ? rc.nieuw.find((n) => n.id === id) : null;
  const [tekst, setTekst] = useState(() => (id ? zonderScherm(stuk?.tekst) : localStorage.getItem(DRAFT) || ""));
  const [link, setLink] = useState(stuk?.link || "");
  // Was je dit al aan het nakijken, dan ga je daar verder. Kwam er daarna nog tekst bij, dan begint het nakijken opnieuw.
  const [r, setR] = useState(() => {
    const c = id && leesConcept(id);
    if (!c) return null;
    if (!stuk || c.at < stuk.at) { zetConcept(id, null); return null; }
    return { ...c.r, stap: c.stap.split("\n").filter(Boolean), rest: c.rest, tekst: c.tekst, fotoAdres: stuk.foto ? fotoUrl(stuk) : stuk.fotoLink || "" };
  });
  // De schermafdruk kan binnenkomen terwijl dit scherm al open staat.
  const binnen = stuk?.tekst;
  useEffect(() => { if (binnen) setTekst((t) => t || zonderScherm(binnen)); }, [binnen]);
  // Je wijzigingen in een binnengekomen tekst blijven bewaard, ook als je het scherm verlaat.
  const onthoud = (t) => { setTekst(t); if (id) rc.bewaarTekst(id, t); };
  useEffect(() => { if (!id) localStorage.setItem(DRAFT, tekst); }, [id, tekst]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const geplakt = useRef(false);
  // Een link mag in beide vakken geplakt zijn. Staat er verder geen tekst, dan haalt de server de pagina op.
  const ontleed = (t, l) => ({ adres: (l.match(LINK) || t.match(LINK) || [""])[0], kaal: t.replace(new RegExp(LINK, "gi"), "").trim() });
  const { adres, kaal } = ontleed(tekst, link);
  const gelezen = kaal ? leesRecept(kaal) : null;
  const vanTelefoon = stuk?.foto ? fotoUrl(stuk) : stuk?.fotoLink || "";
  const lees = async (t, l) => {
    const { adres: a, kaal: k } = ontleed(t, l);
    setFout("");
    if (k) setR({ ...leesRecept(k), tekst: k, link: a, fotoAdres: vanTelefoon });
    else {
      setBezig(true);
      try { const p = vanPagina(await haalRecept(a), a); setR({ ...p, fotoAdres: p.fotoAdres || vanTelefoon }); } catch (e) { setLink(a); setTekst(""); setFout(e.message); return; } finally { setBezig(false); }
    }
    window.scrollTo(0, 0);
  };
  // Na plakken gaat het vanzelf: een link ophalen, of een tekst waar ingrediënten én stappen in staan.
  const wijzig = (t, l) => {
    if (t !== tekst) onthoud(t);
    setLink(l); setFout("");
    if (!geplakt.current || bezig) return;
    geplakt.current = false;
    const { adres: a, kaal: k } = ontleed(t, l);
    const g = k && leesRecept(k);
    if (g ? g.ing.length > 1 && g.stap.length : a) lees(t, l);
  };
  const plak = () => { geplakt.current = true; setTimeout(() => { geplakt.current = false; }, 300); };
  const gooi = () => rc.vergeetTekst().then(() => rc.gooiWeg(id)).then(() => location.replace("#recepten")).catch((e) => d.say(e.message));
  if (r) return <Formulier d={d} rc={rc} r0={r} nieuwId={id} onTekst={onthoud} onWeg={stuk && gooi} onKlaar={(b) => { localStorage.removeItem(DRAFT); location.replace(`#recepten/${b.id}`); window.scrollTo(0, 0); }} />;
  return (
    <div className="rc">
      <p className="rc-zin">{id && !tekst && isInsta(link) ? "De link is binnen, de tekst nog niet. Maak schermafdrukken van de tekst en deel de post nog eens, of plak de tekst hieronder." : "Plak de link van een receptensite, of de tekst onder een Instagram-post. De app haalt er de ingrediënten en stappen uit."}</p>
      <label>Link<input inputMode="url" autoCapitalize="none" value={link} onPaste={plak} onChange={(e) => wijzig(tekst, e.target.value)} placeholder="https://…" /></label>
      <NaarBron link={adres} />
      {fout && <p className="rc-fout" role="alert">{fout}</p>}
      <label>Tekst van het recept<textarea rows="11" value={tekst} onPaste={plak} onChange={(e) => wijzig(e.target.value, link)} placeholder={"Naam van het gerecht\n200 g pasta\n1 ui\n1. Kook de pasta"} /></label>
      {gelezen && !bezig && <p className="note" role="status">Tot nu toe gevonden: {telIng(gelezen.ing)} {telIng(gelezen.ing) === 1 ? "ingrediënt" : "ingrediënten"} en {gelezen.stap.length} {gelezen.stap.length === 1 ? "stap" : "stappen"}. Ontbreekt er iets, plak het er dan onder.</p>}
      <button className="rc-groot" disabled={bezig || (!kaal && !adres)} onClick={() => lees(tekst, link)}>{bezig ? "Recept ophalen…" : kaal || !adres ? "Haal het recept eruit" : "Haal het recept op"}</button>
      <button className="act-link" onClick={() => { setR({ naam: "", pers: 2, ing: [], stap: [], tags: [], notitie: "", link: adres, fotoAdres: vanTelefoon }); window.scrollTo(0, 0); }}>Zonder tekst, zelf invullen ›</button>
      {id && stuk && <button className="act-link" onClick={gooi}>Gooi dit weg</button>}
      {!id && <button className="act-link" onClick={() => go("recepten", "instellen")}>Delen vanaf je iPhone instellen ›</button>}
    </div>
  );
}

const promptDeel = (url) => `Maak een opdracht met de naam Bewaar recept.
1. Zet "Toon in deelpaneel" aan. De opdracht ontvangt alleen URL's en tekst uit het deelpaneel. Als er geen invoer is: gebruik het klembord.
2. Zoek in Foto's alle schermafdrukken die in de laatste 10 minuten zijn gemaakt, oudste eerst.
3. Haal de tekst uit al die afbeeldingen en voeg alles samen tot één tekst, met een nieuwe regel ertussen.
4. Neem de eerste schermafdruk, wijzig de breedte naar 800 pixels, zet hem om naar JPEG en codeer hem met base64.
5. Haal de inhoud op van deze URL met methode POST en een JSON-verzoek met drie tekstvelden: "link" met de opdrachtinvoer, "tekst" met de samengevoegde tekst van stap 3 en "foto" met de base64 van stap 4:
${url}
6. Haal uit het antwoord de waarde van "melding" en toon die als melding.
Zijn er geen schermafdrukken, stuur dan alleen de link.`;

const DELEN = [
  ["Verwijder je oude opdrachten", "Bewaar recept en Recept tekst zijn niet meer nodig. Er komt één nieuwe voor in de plaats."],
  ["Kopieer de prompt en open Opdrachten", "Maak een nieuwe opdracht en plak de prompt bij Beschrijf een opdracht."],
  ["Kijk of hij in het deelmenu staat", "Staat er bovenaan \"uit Nergens\"? Tik daarop en zet Toon in deelpaneel (of deelblad) aan."],
  ["Kijk de verzending na", "Tik op het pijltje bij Haal inhoud van. De methode is POST en de hoofdtekst JSON, met de velden link, tekst en foto."],
];
const GEBRUIK = [
  ["Maak schermafdrukken", "Eerst van het gerecht: die wordt de foto. Dan van de tekst, helemaal opengeklapt. Lange tekst? Maak er meer, van boven naar beneden, en laat ze een paar regels overlappen. Bewaar ze in Foto's."],
  ["Deel de post", "Binnen 10 minuten: tik op Deel en kies Bewaar recept. Vraagt je iPhone om toegang tot Foto's, sta dat dan toe."],
  ["Kijk het na", "Open Recepten. Link, tekst en foto staan bij elkaar. Pas aan wat niet klopt en bewaar."],
];
const LEES = [
  ["Sta scripts toe", "Open Instellingen, zoek Opdrachten, kies Geavanceerd en zet Sta uitvoeren van scripts toe aan."],
  ["Maak een opdracht met de naam Lees recept", "Voeg de actie Voer JavaScript uit op webpagina toe, haal de voorbeeldtekst weg en plak het script."],
  ["Voeg Haal inhoud van URL op toe", "Plak het adres. Kies methode POST en hoofdtekst JSON. Voeg één tekstveld toe met de naam tekst en als waarde het resultaat van het script."],
  ["Voeg Toon resultaat toe", "Dan zie je of het gelukt is. Zet bij de informatie van de opdracht Toon in deelpaneel aan, met alleen Safari-webpagina's."],
];
const BOODSCHAP = [
  ["Maak een takenlijst in Home Assistant", "Tik op de knop hieronder en noem de lijst precies Boodschappen."],
  ["Koppel hem in de Home Assistant-app", "Instellingen > Companion-app > Reminders Sync > voeg een lijst toe. Kies links je boodschappenlijst uit Herinneringen, rechts Boodschappen, en richting twee kanten op."],
];

function Instellen({ d, rc }) {
  const kopieer = (t, wat) => navigator.clipboard?.writeText(t).then(() => d.say(`${wat} gekopieerd`), () => d.say("Kopiëren lukt niet"));
  return (
    <div className="rc">
      <section>
        <h3>Delen vanuit Instagram of AH</h3>
        <p className="note">Instagram geeft alleen de link van een post door, niet de tekst. Daarom maak je eerst schermafdrukken. De opdracht stuurt ze daarna in één keer mee met de link.</p>
        <Steps steps={GEBRUIK} />
        <h3>Eén keer instellen</h3>
        <Steps steps={DELEN} />
        {rc.deelUrl ? <>
          <button className="pill" onClick={() => kopieer(promptDeel(rc.deelUrl), "Prompt")}>Kopieer de prompt</button>
        </> : <p className="note">{rc.fout || "Laden…"}</p>}
        {rc.recepten && <p className={rc.laatst && !rc.laatst.ok ? "rc-fout" : "note"}>{rc.laatst ? `Laatst van je iPhone, ${new Date(rc.laatst.at).toLocaleString("nl-NL", { weekday: "short", hour: "2-digit", minute: "2-digit" })}: ${rc.laatst.melding}` : "Er is nog niets van je iPhone binnengekomen."}</p>}
        <p className="note">In de prompt staat je eigen sleutel. Die kan alleen iets toevoegen, niet je recepten lezen. Deel de prompt met niemand.</p>
      </section>
      <section>
        <h3>AH en andere sites, zonder schermafdrukken</h3>
        <p className="note">Open het recept in Safari, tik op Deel en kies Lees recept. Je iPhone leest dan de pagina die jij open hebt. Voor Instagram werkt dit niet: gebruik daar schermafdrukken. Lukt het op een andere site niet, selecteer dan eerst de tekst van het recept.</p>
        <Steps steps={LEES} />
        {rc.deelUrl && <div className="rc-fotoknop"><button className="pill" onClick={() => kopieer(paginaLezer, "Script")}>Kopieer het script</button><button className="pill" onClick={() => kopieer(rc.deelUrl, "Adres")}>Kopieer het adres</button></div>}
      </section>
      <section>
        <h3>Boodschappenlijst in Herinneringen</h3>
        <p className="note">{d.states?.[BOODSCHAPPEN] ? "Gekoppeld." : "Nog niet gekoppeld. Tot dan kopieert de knop bij een recept de ingrediënten, zodat je ze zelf kunt plakken."}</p>
        <Steps steps={BOODSCHAP} />
        <a className="pill" href="https://my.home-assistant.io/redirect/config_flow_start/?domain=local_todo" target="_blank" rel="noreferrer">Maak takenlijst in Home Assistant</a>
      </section>
    </div>
  );
}

// Rij op Huis.
export function ReceptenRij({ go }) {
  const { recepten, nieuw } = useRecepten();
  const n = recepten?.length;
  return (
    <button className="rc-rij rc-huis" onClick={() => go("recepten")}>
      <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true"><rect width="44" height="44" rx="14" fill="var(--sunf)" /><path d="M14 21h16v5a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5zM11 21h22M19 17v-4M25 17v-4" stroke="#0F1430" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span><b>Recepten</b><small>{nieuw.length ? `${nieuw.length} nieuw van je iPhone` : n ? `${n} bewaard` : "Bewaar recepten uit Instagram"}</small></span>
      <em>Open ›</em>
    </button>
  );
}

export default function Recepten({ d, go, sub }) {
  const rc = useRecepten();
  if (sub === "instellen") return <Instellen d={d} rc={rc} />;
  if (sub === "nieuw") return <Nieuw key="nieuw" d={d} rc={rc} go={go} />;
  if (!sub || sub === "zon") return <Lijst rc={rc} go={go} />;
  if (!rc.recepten) return <p className="note">{rc.fout || "Laden…"}</p>;
  if (sub.startsWith("nieuw-")) return <Nieuw key={sub} d={d} rc={rc} id={sub.slice(6)} go={go} />;
  const wijzig = sub.startsWith("wijzig-");
  const r = rc.recepten.find((x) => x.id === (wijzig ? sub.slice(7) : sub));
  if (!r) return <div className="rc"><p className="note">Dit recept bestaat niet meer.</p><button className="pill" onClick={() => go("recepten")}>Alle recepten</button></div>;
  if (wijzig) return <Formulier key={sub} d={d} rc={rc} r0={r} onKlaar={() => history.back()} />;
  return <Recept key={r.id} d={d} r={r} rc={rc} go={go} />;
}
