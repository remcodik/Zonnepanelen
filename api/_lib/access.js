// Optionele afscherming met APP_ACCESS_KEY (header x-app-key of ?key=).
export function checkAccess(req, res) {
  const required = process.env.APP_ACCESS_KEY;
  if (!required) return true;
  const given = req.headers['x-app-key'] || req.query?.key;
  if (given === required) return true;
  res.status(401).json({ error: 'Geen toegang' });
  return false;
}
