// Draait op de iPhone in de opdracht "Lees recept", op de pagina die in Safari open staat.
// Geeft terug wat daar te lezen is: je selectie, anders de receptgegevens van de pagina, anders het onderschrift.
(function () {
  function lijst(v) { return Array.isArray(v) ? v : v == null ? [] : [v]; }
  function plat(v) {
    var d = new DOMParser().parseFromString(String(v == null ? "" : v), "text/html");
    return (d.body.textContent || "").replace(/\s+/g, " ").trim();
  }
  function zoek(o, diep) {
    if (!o || typeof o !== "object" || diep > 8) return null;
    if (lijst(o["@type"]).indexOf("Recipe") >= 0 && (o.recipeIngredient || o.recipeInstructions)) return o;
    for (var k in o) { var r = zoek(o[k], diep + 1); if (r) return r; }
    return null;
  }
  function stappen(v) {
    return lijst(v).reduce(function (uit, s) {
      if (typeof s === "string") return uit.concat(s.split(/\n|<br\s*\/?>|<\/p>|<\/li>/i).map(plat));
      if (s && s.itemListElement && !s.text) return uit.concat(stappen(s.itemListElement));
      return uit.concat(plat(s && (s.text || s.name)));
    }, []).filter(function (s) { return s && !/^stap \d+:?$/i.test(s); });
  }
  function meta(n) { var m = document.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]'); return m ? m.content : ""; }

  var recept = null, foto = "", tekst = String(window.getSelection() || "").trim();
  if (tekst.length < 40) {
    tekst = "";
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
      try { recept = recept || zoek(JSON.parse(s.textContent), 0); } catch { /* onleesbaar blok: volgende */ }
    });
  }
  if (recept) {
    var pers = String(lijst(recept.recipeYield)[0] || "").match(/\d+/);
    tekst = [plat(recept.name), "Ingrediënten" + (pers ? " (" + pers[0] + " personen)" : "")]
      .concat(lijst(recept.recipeIngredient).map(plat), "Bereiding", stappen(recept.recipeInstructions).map(function (s, i) { return i + 1 + ". " + s; })).join("\n");
    var beeld = lijst(recept.image)[0];
    foto = String((beeld && beeld.url) || beeld || "");
  } else if (!tekst) {
    var kop = document.querySelector("h1");
    tekst = (kop ? kop.innerText : "").trim();
    // Een lange kop is bij Instagram het onderschrift. Anders de omschrijving, zonder "12 likes, 3 comments - naam op datum:".
    if (tekst.length < 80) tekst = [meta("og:description"), meta("description")].map(function (m) { return m.replace(/^[^"“]*:\s*["“]([\s\S]*)["”]\.?\s*$/, "$1").trim(); }).sort(function (a, b) { return b.length - a.length; })[0];
  }
  var link = document.querySelector('link[rel="canonical"]');
  completion(JSON.stringify({ thuis: 1, link: (link && link.href) || location.href, tekst: tekst.slice(0, 19000), fotoLink: foto || meta("og:image") }));
})();
