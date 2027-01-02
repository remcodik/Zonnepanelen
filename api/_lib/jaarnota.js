// Jaarafrekening: controle van de invoer en wat eruit volgt. Puur rekenwerk, gedeeld door server en app.
// De cijfers zelf staan niet in de code: die vult de bewoner in en ze staan achter de inlog (Redis thuis:jaarnota).

// Leeg = niet ingevuld. "1.234,56" en "1234.56" mogen allebei.
export function leesKwh(v) {
  if (v === '' || v == null) return { ok: true, v: null };
  const s = String(v).trim(), n = Number(/,|^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s);
  if (!Number.isFinite(n) || n < 0 || n > 50000) return { ok: false, fout: 'Vul een getal in van 0 tot 50000' };
  return { ok: true, v: Math.round(n) };
}

// Welk deel van de zon direct in huis of auto ging: alles wat niet is teruggeleverd. null = niet te bepalen.
export function eigenDeel(nota, zonKwh) {
  if (nota?.terug == null || !(zonKwh > 0) || nota.terug > zonKwh) return null;
  return 1 - nota.terug / zonKwh;
}
