// De bereikmetingen voor de accubalk en voor Bereik en temperatuur: één keer ophalen, beide rekenen ermee.
// undefined = nog aan het laden.
import { useEffect, useState } from "react";
import { getJson } from "./api.js";

const VERS = 10 * 60000;
let vraag = null, op = 0, laatste;

export function useBereik() {
  const [data, setData] = useState(laatste);
  useEffect(() => {
    let weg = false;
    if (!vraag || Date.now() - op > VERS) {
      op = Date.now();
      vraag = getJson("/api/thuis/bereik").then((r) => (laatste = r)).catch(() => { vraag = null; return laatste ?? { ritten: [], temp: null }; });
    }
    vraag.then((r) => !weg && setData(r));
    return () => { weg = true; };
  }, []);
  return data;
}
