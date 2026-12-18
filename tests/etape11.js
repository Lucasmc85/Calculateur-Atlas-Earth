// Tests de l'étape 11 : PWA (manifeste, icônes, balises meta), liste du cache, nom du cache lié à VERSION, comportement du service worker.
const fs = require("fs"), path = require("path"), vm = require("vm"), os = require("os"), cp = require("child_process");
module.exports = function (h) {
  const { g, test, egal, profond, charger, run, lire } = h;
  const racine = path.join(__dirname, "..");
  const VERSION = run("VERSION");
  const liste = (texte) => { const m = texte.match(/\/\/ LISTE-DEBUT[^\n]*\n([\s\S]*?)\/\/ LISTE-FIN/); if (!m) throw new Error("marqueurs de liste introuvables"); return (m[1].match(/"([^"]+)"/g) || []).map(x => x.slice(1, -1)); };
  const fichiersDuSite = (dossier) => {
    const ls = (d, ext) => fs.existsSync(path.join(dossier, d)) ? fs.readdirSync(path.join(dossier, d)).filter(n => ext.test(n)).map(n => d + "/" + n) : [];
    return fs.readdirSync(dossier).filter(n => n.endsWith(".html")).concat(["manifest.webmanifest"], ls("css", /\.css$/), ls("js", /\.js$/), ls("icons", /\.(png|svg)$/)).sort();
  };
  const SW = lire("service-worker.js");
  const pagesHtml = fs.readdirSync(racine).filter(n => n.endsWith(".html")).sort();
  const pngTaille = f => { const b = fs.readFileSync(path.join(racine, f)); if (b.slice(1, 4).toString() !== "PNG") throw new Error("pas un PNG : " + f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

  // --- Service worker simulé : on exécute le vrai fichier dans un contexte isolé avec de faux caches et un faux réseau ---
  function creerSw({ version, reseau, caches: init, delaiImmediat, scope } = {}) {
    const ecouteurs = {}, stock = {}, supprimes = [];
    for (const [nom, contenu] of Object.entries(init || {})) stock[nom] = new Map(Object.entries(contenu));
    const cle = r => typeof r === "string" ? r : r.url;
    const ouvre = nom => ({
      match: async (r, o) => { const c = stock[nom]; if (!c) return undefined; const k = cle(r); if (c.has(k)) return c.get(k); if (o && o.ignoreSearch) { const sans = u => u.split("?")[0]; for (const [kk, v] of c) if (sans(kk) === sans(k)) return v; } return undefined; },
      put: async (r, rep) => { (stock[nom] = stock[nom] || new Map()).set(cle(r), rep); }
    });
    const faux = {
      addEventListener: (t, f) => { ecouteurs[t] = f; }, skipWaiting: () => { faux.__skip = true; return Promise.resolve(); },
      clients: { claim: () => { faux.__claim = true; return Promise.resolve(); } },
      registration: { scope: scope || "https://lucasmc85.github.io/Calculateur-Atlas-Earth/" }
    };
    const ctx = vm.createContext({
      self: faux, URL, Response, Request: class { constructor(u) { this.url = u; } }, Promise, console,
      fetch: reseau || (async () => { throw new Error("hors ligne"); }),
      caches: { open: async nom => { stock[nom] = stock[nom] || new Map(); return ouvre(nom); }, keys: async () => Object.keys(stock), delete: async nom => { supprimes.push(nom); delete stock[nom]; return true; } },
      setTimeout: delaiImmediat ? (f) => { f(); return 0; } : (f, ms) => { const t = setTimeout(f, ms); if (t.unref) t.unref(); return t; }
    });
    vm.runInContext(version ? SW.replace(/const VERSION = "[^"]*";/, 'const VERSION = "' + version + '";') : SW, ctx, { filename: "service-worker.js" });
    const evenement = (req) => { const e = { request: req, attendre: [], waitUntil(p) { this.attendre.push(p); }, respondWith(p) { this.reponse = p; } }; return e; };
    return { ecouteurs, stock, supprimes, faux, ctx, evenement, nomCache: () => vm.runInContext("CACHE", ctx) };
  }
  const req = (url, extra) => Object.assign({ method: "GET", url: "https://lucasmc85.github.io/Calculateur-Atlas-Earth/" + url, mode: "no-cors" }, extra);
  const ok = (texte) => new Response(texte, { status: 200 });

  g("PWA : liste de fichiers du cache", () => {
    test("la liste du service worker correspond exactement aux fichiers du site (HTML, manifeste, css, js, icônes) + la racine « ./ »", () => {
      const l = liste(SW); egal(l[0], "./"); profond(l.slice(1).slice().sort(), fichiersDuSite(racine));
    });
    test("chaque fichier listé existe", () => { for (const f of liste(SW).slice(1)) if (!fs.existsSync(path.join(racine, f))) throw new Error("fichier absent : " + f); });
    test("aucun doublon ; chemins relatifs (pas de « / » au début, pas d'adresse complète)", () => { const l = liste(SW); egal(new Set(l).size, l.length); for (const f of l) if (f.startsWith("/") || /^[a-z]+:/i.test(f)) throw new Error("chemin non relatif : " + f); });
    test("toutes les pages du menu sont dans le cache (y compris celles ajoutées aux étapes précédentes : achat, faq, euros…)", () => { const l = liste(SW); for (const p of run("LIENS_TOUS")) if (!l.includes(p[1])) throw new Error("page absente du cache : " + p[1]); });
    test("tous les scripts de js/ sont dans le cache (calcul.js, faq.js, bord.js, partage.js…)", () => { const l = liste(SW); for (const f of fs.readdirSync(path.join(racine, "js"))) if (!l.includes("js/" + f)) throw new Error("script absent du cache : " + f); });
    test("tout fichier local chargé par une page HTML (css, js, manifeste, icône) est dans le cache", () => {
      const l = liste(SW);
      for (const p of pagesHtml) { const html = lire(p); for (const m of html.matchAll(/(?:src|href)="((?:css|js|icons)\/[^"?]+|manifest\.webmanifest)(?:\?[^"]*)?"/g)) if (!l.includes(m[1])) throw new Error(p + " charge " + m[1] + " qui n'est pas dans le cache"); }
    });
    test("ni les tests, ni les outils, ni le service worker lui-même ne sont mis en cache", () => { for (const f of liste(SW)) if (/^(tests|tools)\/|service-worker|package\.json|README/.test(f)) throw new Error("ne doit pas être en cache : " + f); });
  });

  g("PWA : nom du cache et versions", () => {
    test("VERSION du service worker = VERSION de data.js", () => egal(SW.match(/const VERSION = "([^"]*)";/)[1], VERSION));
    test("le nom du cache contient la version, et change avec elle", () => {
      const a = creerSw().nomCache(), b = creerSw({ version: "9.9" }).nomCache();
      egal(a, "calculateur-atlas-earth-" + VERSION); egal(b, "calculateur-atlas-earth-9.9"); egal(a === b, false);
    });
    test("tools/version.js met à jour le service worker : version, nom du cache et liste des fichiers (essai sur une copie)", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ae-site-"));
      fs.cpSync(racine, tmp, { recursive: true, filter: s => !/node_modules/.test(s) });
      fs.writeFileSync(path.join(tmp, "js", "nouveau-fichier.js"), "// essai\n");
      cp.execFileSync(process.execPath, [path.join(tmp, "tools", "version.js"), "9.9"], { cwd: tmp });
      const sw = fs.readFileSync(path.join(tmp, "service-worker.js"), "utf8");
      egal(sw.match(/const VERSION = "([^"]*)";/)[1], "9.9"); egal(fs.readFileSync(path.join(tmp, "js", "data.js"), "utf8").includes('const VERSION = "9.9";'), true);
      egal(liste(sw).includes("js/nouveau-fichier.js"), true, "le nouveau fichier est ajouté à la liste");
      profond(liste(sw).slice(1).slice().sort(), fichiersDuSite(tmp));
      egal(/\?v=9\.9"/.test(fs.readFileSync(path.join(tmp, "index.html"), "utf8")), true);
      fs.rmSync(tmp, { recursive: true, force: true });
    });
    test("tools/version.js est rejouable : même résultat la deuxième fois", () => {
      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ae-site-")); fs.cpSync(racine, tmp, { recursive: true, filter: s => !/node_modules/.test(s) });
      const lancer = () => cp.execFileSync(process.execPath, [path.join(tmp, "tools", "version.js"), "9.9"], { cwd: tmp });
      lancer(); const a = fs.readFileSync(path.join(tmp, "service-worker.js"), "utf8"); lancer(); egal(fs.readFileSync(path.join(tmp, "service-worker.js"), "utf8"), a);
      fs.rmSync(tmp, { recursive: true, force: true });
    });
  });

  g("PWA : comportement du service worker (réseau d'abord, repli sur le cache)", () => {
    test("installation : préchargement de tous les fichiers listés dans le cache de la version, puis skipWaiting", async () => {
      const vus = [], sw = creerSw({ reseau: async u => { vus.push(u); return ok("x"); } });
      const e = sw.evenement(); sw.ecouteurs.install(e); await Promise.all(e.attendre);
      egal(sw.faux.__skip, true); egal(vus.length, liste(SW).length); egal(sw.stock[sw.nomCache()].size, liste(SW).length);
      for (const u of vus) if (!u.startsWith("https://lucasmc85.github.io/Calculateur-Atlas-Earth/")) throw new Error("adresse hors du dossier du site : " + u);
    });
    test("installation : un fichier qui échoue n'empêche pas l'installation", async () => {
      const sw = creerSw({ reseau: async u => { if (u.endsWith("faq.html")) throw new Error("x"); return ok("x"); } });
      const e = sw.evenement(); sw.ecouteurs.install(e); await Promise.all(e.attendre); egal(sw.faux.__skip, true); egal(sw.stock[sw.nomCache()].size, liste(SW).length - 1);
    });
    test("activation : supprime les anciens caches de CE site, jamais ceux des autres projets du même domaine, puis clients.claim", async () => {
      const sw = creerSw({ caches: { ["calculateur-atlas-earth-5.0"]: {}, ["calculateur-atlas-earth-5.6"]: {}, ["calculateur-atlas-earth-" + VERSION]: {}, "autre-projet-v1": {}, "workbox-precache": {}, "": {} } });
      const e = sw.evenement(); sw.ecouteurs.activate(e); await Promise.all(e.attendre);
      profond(sw.supprimes.sort(), ["calculateur-atlas-earth-5.0", "calculateur-atlas-earth-5.6"]);
      profond(Object.keys(sw.stock).sort(), ["", "autre-projet-v1", "calculateur-atlas-earth-" + VERSION, "workbox-precache"].sort()); egal(sw.faux.__claim, true);
    });
    test("ne touche pas aux requêtes POST, à l'API de taux de change, ni aux autres projets du même domaine", () => {
      const sw = creerSw();
      for (const r of [req("index.html", { method: "POST" }), { method: "GET", url: "https://api.frankfurter.dev/v1/latest?from=EUR&to=USD", mode: "cors" }, { method: "GET", url: "https://lucasmc85.github.io/Autre-Projet/index.html", mode: "navigate" },
        { method: "GET", url: "https://lucasmc85.github.io/Calculateur-Atlas-Earth-2/index.html", mode: "navigate" }, { method: "GET", url: "https://lucasmc85.github.io/index.html", mode: "navigate" }]) {
        const e = sw.evenement(r); sw.ecouteurs.fetch(e); egal(e.reponse, undefined, r.url);
      }
    });
    test("intercepte les requêtes GET du dossier du site (et seulement elles)", () => { const sw = creerSw({ reseau: async () => ok("x") }); const e = sw.evenement(req("js/app.js?v=" + VERSION)); sw.ecouteurs.fetch(e); egal(!!e.reponse, true); });
    test("réseau d'abord : en ligne, on sert la version du réseau (même si une copie plus ancienne est en cache) et on met le cache à jour", async () => {
      const cacheNom = "calculateur-atlas-earth-" + VERSION, u = req("js/app.js").url;
      const sw = creerSw({ reseau: async () => ok("NOUVEAU"), caches: { [cacheNom]: { [u]: ok("ANCIEN") } } });
      const e = sw.evenement(req("js/app.js")); sw.ecouteurs.fetch(e); const rep = await e.reponse; await Promise.all(e.attendre);
      egal(await rep.text(), "NOUVEAU"); egal(await sw.stock[cacheNom].get(u).text(), "NOUVEAU");
    });
    test("le réseau est interrogé sans passer par le cache HTTP (cache: no-cache), pour ne jamais rester sur une version périmée de GitHub Pages", async () => {
      let option; const sw = creerSw({ reseau: async (r, o) => { option = o; return ok("x"); } });
      const e = sw.evenement(req("index.html")); sw.ecouteurs.fetch(e); await e.reponse; egal(option && option.cache, "no-cache");
    });
    test("hors ligne : on sert la copie du cache, même avec un autre « ?v= »", async () => {
      const cacheNom = "calculateur-atlas-earth-" + VERSION, sw = creerSw({ caches: { [cacheNom]: { [req("css/style.css?v=OLD").url]: ok("COPIE") } } });
      const e = sw.evenement(req("css/style.css?v=" + VERSION)); sw.ecouteurs.fetch(e); egal(await (await e.reponse).text(), "COPIE");
    });
    test("hors ligne : la racine du dossier (« …/Calculateur-Atlas-Earth/ ») est servie, avec repli sur index.html", async () => {
      const cacheNom = "calculateur-atlas-earth-" + VERSION, racineUrl = req("").url;
      let sw = creerSw({ caches: { [cacheNom]: { [racineUrl]: ok("RACINE") } } }); let e = sw.evenement(req("", { mode: "navigate" })); sw.ecouteurs.fetch(e); egal(await (await e.reponse).text(), "RACINE");
      sw = creerSw({ caches: { [cacheNom]: { [req("index.html").url]: ok("INDEX") } } }); e = sw.evenement(req("", { mode: "navigate" })); sw.ecouteurs.fetch(e); egal(await (await e.reponse).text(), "INDEX");
    });
    test("hors ligne et page jamais mise en cache : message clair (503), pas une page d'erreur du navigateur ni une autre page", async () => {
      const sw = creerSw({ caches: { ["calculateur-atlas-earth-" + VERSION]: {} } }); const e = sw.evenement(req("page-inconnue.html", { mode: "navigate" })); sw.ecouteurs.fetch(e);
      const rep = await e.reponse; egal(rep.status, 503); egal((await rep.text()).startsWith("Hors ligne"), true);
    });
    test("réseau qui ne répond pas (délai dépassé) : copie du cache servie ; sans copie on attend le réseau", async () => {
      const cacheNom = "calculateur-atlas-earth-" + VERSION, jamais = () => new Promise(() => {});
      let sw = creerSw({ reseau: jamais, delaiImmediat: true, caches: { [cacheNom]: { [req("index.html").url]: ok("COPIE") } } }); let e = sw.evenement(req("index.html")); sw.ecouteurs.fetch(e); egal(await (await e.reponse).text(), "COPIE");
      sw = creerSw({ reseau: async () => ok("RESEAU"), delaiImmediat: true }); e = sw.evenement(req("index.html")); sw.ecouteurs.fetch(e); egal(await (await e.reponse).text(), "RESEAU");
    });
    test("une réponse d'erreur du réseau (404) n'est pas mise en cache et n'écrase pas la copie", async () => {
      const cacheNom = "calculateur-atlas-earth-" + VERSION, u = req("faq.html").url;
      const sw = creerSw({ reseau: async () => new Response("non", { status: 404 }), caches: { [cacheNom]: { [u]: ok("COPIE") } } });
      const e = sw.evenement(req("faq.html")); sw.ecouteurs.fetch(e); const rep = await e.reponse; await Promise.all(e.attendre);
      egal(rep.status, 404); egal(await sw.stock[cacheNom].get(u).text(), "COPIE");
    });
    test("le code du service worker n'utilise que des chemins relatifs (aucun « /dossier » ni adresse github.io en dur)", () => {
      const code = SW.replace(/\/\/.*$/gm, "");
      if (/https?:\/\//.test(code)) throw new Error("adresse absolue dans le service worker");
      if (/["'`]\/[A-Za-z]/.test(code)) throw new Error("chemin absolu dans le service worker");
    });
  });

  g("PWA : manifeste et icônes", () => {
    const M = JSON.parse(lire("manifest.webmanifest"));
    test("nom, nom court, mode standalone, couleurs, langue", () => { egal(!!M.name && !!M.short_name, true); egal(M.display, "standalone"); egal(/^#[0-9a-f]{6}$/i.test(M.theme_color), true); egal(/^#[0-9a-f]{6}$/i.test(M.background_color), true); egal(M.lang, "fr"); });
    test("start_url et scope relatifs (sous-dossier de GitHub Pages) ; pas d'id commun à tout le domaine", () => {
      for (const v of [M.start_url, M.scope]) if (!v || v.startsWith("/") || /^[a-z]+:/i.test(v)) throw new Error("non relatif : " + v);
      egal(M.scope, "./"); egal(fs.existsSync(path.join(racine, M.start_url)), true); egal(M.id, undefined);
    });
    test("icônes : fichiers existants, tailles annoncées = tailles réelles, chemins relatifs", () => {
      for (const i of M.icons) { if (i.src.startsWith("/") || /^[a-z]+:/i.test(i.src)) throw new Error("icône non relative : " + i.src); if (!fs.existsSync(path.join(racine, i.src))) throw new Error("icône absente : " + i.src);
        if (i.type === "image/png") { const [w, hh] = pngTaille(i.src); egal(i.sizes, w + "x" + hh, i.src); } }
    });
    test("icônes 192 et 512 (any) et une icône « maskable » 512 sont présentes", () => {
      const a = (s, p) => M.icons.some(i => i.sizes === s && i.purpose === p && i.type === "image/png"); egal(a("192x192", "any"), true); egal(a("512x512", "any"), true); egal(a("512x512", "maskable"), true);
    });
    test("apple-touch-icon 180 × 180", () => profond(pngTaille("icons/apple-touch-icon.png"), [180, 180]));
    test("la couleur du manifeste est celle de la balise theme-color (thème clair)", () => egal(lire("index.html").includes('content="' + M.theme_color + '" media="(prefers-color-scheme: light)"'), true));
  });

  g("PWA : balises meta de toutes les pages", () => {
    test("chaque page (les 12, nouvelles comprises) a meta description, theme-color, manifeste et apple-touch-icon", () => {
      egal(pagesHtml.length, run("LIENS_TOUS.length"));
      for (const p of pagesHtml) { const html = lire(p);
        if (!/<meta name="description" content="[^"]{20,200}">/.test(html)) throw new Error(p + " : meta description absente ou hors limites");
        if (!/<meta name="theme-color" content="#[0-9a-f]{6}"/i.test(html)) throw new Error(p + " : theme-color");
        if (!html.includes('<link rel="manifest" href="manifest.webmanifest">')) throw new Error(p + " : manifeste");
        if (!html.includes('<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">')) throw new Error(p + " : apple-touch-icon"); }
    });
    test("chaque meta description est unique", () => { const d = pagesHtml.map(p => lire(p).match(/<meta name="description" content="([^"]*)">/)[1]); egal(new Set(d).size, d.length); });
    test("les balises sont dans le <head>", () => { for (const p of pagesHtml) { const html = lire(p); const i = html.indexOf("</head>"); for (const k of ['name="description"', 'rel="manifest"']) if (!(html.indexOf(k) > 0 && html.indexOf(k) < i)) throw new Error(p + " : " + k + " hors du head"); } });
    test("meta description traduite en anglais pour toutes les pages sauf Euros (page française seulement)", () => {
      const EN = charger(JSON.stringify({ lang: "en" }));
      for (const p of pagesHtml) { if (p === "euros.html") continue; const d = lire(p).match(/<meta name="description" content="([^"]*)">/)[1]; if (EN.run("tr(" + JSON.stringify(d) + ")") === d) throw new Error("pas de traduction : " + p); }
    });
    test("les textes du bandeau de mise à jour sont traduits", () => { const EN = charger(JSON.stringify({ lang: "en" })); for (const k of ["Nouvelle version disponible.", "Recharger"]) if (EN.run("tr(" + JSON.stringify(k) + ")") === k) throw new Error(k); });
  });

  g("PWA : enregistrement dans app.js", () => {
    const a = lire("js/app.js");
    test("enregistrement relatif avec périmètre « ./ » et updateViaCache none ; réservé à https / localhost", () => {
      egal(a.includes('register("service-worker.js", { scope: "./", updateViaCache: "none" })'), true);
      egal(/location\.protocol === "https:" \|\| location\.hostname === "localhost"/.test(a), true);
    });
    test("le bandeau « nouvelle version » n'apparaît que s'il y avait déjà un service worker (pas à la toute première installation)", () => {
      egal(a.includes("const avaitUnControleur = !!navigator.serviceWorker.controller;"), true); egal(a.includes('if (avaitUnControleur) afficherBandeauMaj();'), true);
    });
    test("le bouton recharge la page", () => egal(a.includes('$("#maj-recharger").addEventListener("click", () => location.reload());'), true));
    test("l'enregistrement est appelé au démarrage", () => egal(a.includes("enregistrerServiceWorker();"), true));
  });
};
