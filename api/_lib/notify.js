// Pushmelding via ntfy.sh (gratis, app voor iPhone). Het topic is de enige
// "sleutel": alleen als Vercel env var NTFY_TOPIC, nooit in code of chat.
export async function notify(title, message, { priority = 'high', tags = 'warning', click = 'https://zonnepanelen-liard.vercel.app/thuis/', actions } = {}) {
  const topic = process.env.NTFY_TOPIC;
  if (!topic) return { sent: false, reason: 'NTFY_TOPIC niet ingesteld' };
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: 'POST',
    headers: {
      Title: title,
      Priority: priority,
      Tags: tags,
      Click: click,
      ...(actions ? { Actions: actions } : {}),
    },
    body: message,
    // Een trage meldingsdienst mag de wektijd voor de iPhone niet ophouden.
    signal: AbortSignal.timeout(5000),
  });
  return { sent: res.ok, status: res.status };
}
