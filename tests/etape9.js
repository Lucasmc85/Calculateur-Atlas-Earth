// Tests de l'étape 9 : FAQ (aucun chiffre qui ne vienne pas de data.js), date des données, détecteur de changement de données.
const fs = require("fs"), path = require("path");
module.exports = function (h) {
  const { g, test, egal, profond, charger, calc, run, lire } = h;
  const sansMarqueurs = t => t.replace(/\{[A-Za-z_0-9]+\}/g, "");
  const FR = charger(JSON.stringify({ lang: "fr" })), EN = charger(JSON.stringify({ lang: "en" }));

  // Valeurs autorisées dans la FAQ : uniquement celles qui se déduisent de data.js (calculées ici de façon indépendante)
  const autorisees = () => {
    const v = [], r6 = x => Math.round(x * 1e6) / 1e6;
    for (const n of ["AB_PAR_USD", "AB_USD_BAS", "AB_USD_HAUT", "COUT_BADGE", "COUT_LEGENDAIRE"]) v.push(run(n));
    const TAUX = run("TAUX"); for (const k of Object.keys(TAUX)) v.push(TAUX[k], r6(TAUX[k] * 86400));
    for (const p of run("PALIERS_BADGES")) v.push(p[0], Math.round(p[1] * 100));
    const T = run("TABLES_BOOST"); for (const k of Object.keys(T)) for (const p of T[k]) for (const x of [p[0], p[1], p[2]]) if (x !== null) v.push(x);
    return v;
  };
  const nombres = (texte, lang) => (texte.match(/\d+(?:[\u00a0\u202f ,.]\d+)*/g) || []).map(t => Number(lang === "fr" ? t.replace(/[\u00a0\u202f ]/g, "").replace(",", ".") : t.replace(/,/g, "")));
  const textesFaq = s => { const e = s.run("faqEntrees()"); return e.map(f => [f.titre, f.texte, f.suite].concat(f.liste).join("\n")).join("\n"); };

  g("FAQ : aucun chiffre écrit en dur", () => {
    const gabarits = run("FAQ_GABARITS");
    test("les gabarits français ne contiennent aucun chiffre (hors marqueurs)", () => { for (const t of gabarits) if (/\d/.test(sansMarqueurs(t))) throw new Error("chiffre en dur : " + t.slice(0, 70)); });
    test("les gabarits anglais non plus", () => { for (const t of gabarits) { const en = EN.run("tr(" + JSON.stringify(t) + ")"); if (en === t && !EN.run("Object.prototype.hasOwnProperty.call(EN, " + JSON.stringify(t) + ")")) throw new Error("pas de traduction : " + t.slice(0, 70)); if (/\d/.test(sansMarqueurs(en))) throw new Error("chiffre en dur (EN) : " + en.slice(0, 70)); } });
    test("chaque marqueur nommé existe dans FAQ_VALEURS", () => { const noms = Object.keys(run("FAQ_VALEURS")); for (const t of gabarits) for (const m of t.match(/\{[A-Z_]+\}/g) || []) if (!noms.includes(m.slice(1, -1))) throw new Error("marqueur inconnu " + m); });
    test("les marqueurs nommés donnent les valeurs de data.js", () => {
      const V = run("FAQ_VALEURS"), n = x => Number(String(x).replace(/[\u00a0\u202f ]/g, "").replace(",", "."));
      egal(n(V.AB_PAR_USD()), run("AB_PAR_USD")); egal(n(V.COUT_BADGE()), run("COUT_BADGE")); egal(n(V.COUT_LEGENDAIRE()), run("COUT_LEGENDAIRE")); egal(n(V.AB_USD_BAS()), run("AB_USD_BAS")); egal(n(V.AB_USD_HAUT()), run("AB_USD_HAUT"));
    });
    for (const [nom, s] of [["fr", FR], ["en", EN]]) {
      test("FAQ rendue en " + nom + " : tous les nombres viennent de data.js", () => {
        const v = autorisees(), nb = nombres(textesFaq(s), nom);
        if (nb.length < 20) throw new Error("trop peu de nombres trouvés : " + nb.length);
        for (const x of nb) if (!v.some(a => Math.abs(a - x) <= 1e-12 * Math.max(1, Math.abs(a)))) throw new Error("nombre qui ne vient pas de data.js : " + x);
      });
      test("FAQ rendue en " + nom + " : aucun marqueur resté tel quel, 7 entrées", () => { const t = textesFaq(s); if (/\{[A-Za-z_0-9]+\}/.test(t)) throw new Error("marqueur non remplacé"); egal(s.run("faqEntrees().length"), 7); });
    }
    test("la FAQ anglaise ne parle ni d'euros ni de €", () => { if (/€|euro/i.test(textesFaq(EN))) throw new Error("euro en anglais"); });
    test("les 7 définitions demandées sont là (AB, parcelle, badges, boost, SRB, loyer, retrait)", () => profond(FR.run("faqEntrees().map(f => f.id)"), ["ab", "parcelle", "badges", "boost", "srb", "loyer", "retrait"]));
    test("la liste des raretés a 4 lignes, celle des badges autant de lignes que de paliers, celle du boost une ligne par groupe de pays", () => {
      const e = FR.run("faqEntrees()"), id = k => e.find(f => f.id === k).liste.length;
      egal(id("parcelle"), 4); egal(id("badges"), run("PALIERS_BADGES.length")); egal(id("boost"), Object.keys(run("TABLES_BOOST")).length);
    });
    test("faq.html ne contient aucun chiffre dans son texte visible", () => {
      const html = lire("faq.html").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]*>/g, " ");
      if (/\d/.test(html)) throw new Error("chiffre dans faq.html : " + html.match(/.{0,20}\d.{0,20}/)[0]);
    });
  });

  g("pages : FAQ dans le menu, date de vérification", () => {
    test("la FAQ est dans le menu en français et en anglais, avant Infos", () => { for (const s of [FR, EN]) { const l = s.run("LIENS.map(l => l[0])"); if (!l.includes("faq")) throw new Error("faq absente"); if (!(l.indexOf("faq") < l.indexOf("infos"))) throw new Error("ordre"); } });
    test("chaque page du menu existe sur le disque", () => { for (const l of run("LIENS_TOUS")) if (!fs.existsSync(path.join(__dirname, "..", l[1]))) throw new Error("page absente : " + l[1]); });
    test("faq.html charge faq.js avant app.js et a data-page=faq", () => { const h_ = lire("faq.html"); egal(/data-page="faq"/.test(h_), true); egal(h_.indexOf("js/faq.js") > 0 && h_.indexOf("js/faq.js") < h_.indexOf("js/app.js"), true); });
    test("app.js : emoji de Noël et table d'init pour la FAQ", () => { const a = lire("js/app.js"); egal(/NOEL_EMOJIS = \{[^}]*faq:/.test(a), true); egal(/faq: initFaq/.test(a), true); });
    test("DATE_DONNEES : date valide ; VERSION_DONNEES commence par cette date ; BOOST_VERIFIE_LE la reprend", () => {
      const d = run("DATE_DONNEES"); egal(Number.isFinite(Date.parse(d)), true); egal(run("VERSION_DONNEES").startsWith(d.slice(0, 10)), true); egal(run("BOOST_VERIFIE_LE"), d);
    });
    test("infos.html : date dynamique (plus de date écrite en dur) et lien d'aide = URL_AIDE", () => {
      const i = lire("infos.html"); egal(/id="date-donnees"/.test(i), true); egal(/2 décembre 2026/.test(i), false); egal(i.includes('href="' + run("URL_AIDE") + '"'), true);
    });
    test("la date du pied de page et de la page Infos viennent de DATE_DONNEES (app.js)", () => { const a = lire("js/app.js"); egal((a.match(/dateFr\(DATE_DONNEES\)/g) || []).length >= 3, true); });
    test("textes anglais : date des données, infobulles, bandeau", () => {
      for (const k of ["Données vérifiées le {0} dans le centre d’aide officiel d’Atlas Earth (taux par rareté, badges, boosts).", "Taux vérifiés le {0}", "D’où vient ce chiffre ?", "Les taux ou paliers ont été mis à jour ({0}). Tes résultats ont pu changer.", "Voir la page Infos", "FAQ – Calculateur Atlas Earth"])
        if (EN.run("tr(" + JSON.stringify(k) + ")") === k) throw new Error("pas de traduction : " + k);
    });
  });

  g("détecteur de changement de données", () => {
    const V = run("VERSION_DONNEES");
    test("aucune version mémorisée : « premiere » (on mémorise sans afficher)", () => { egal(calc.donneesChangees({ versionDonnees: "" }, V), "premiere"); egal(calc.donneesChangees({}, V), "premiere"); egal(calc.donneesChangees({ versionDonnees: 5 }, V), "premiere"); });
    test("même version : rien", () => egal(calc.donneesChangees({ versionDonnees: V }, V), false));
    test("version différente : « changee »", () => { egal(calc.donneesChangees({ versionDonnees: "2025-01-01" }, V), "changee"); egal(calc.donneesChangees({ versionDonnees: V }, "2027-01-01"), "changee"); });
    test("la fonction ne modifie pas l'état", () => { const e = { versionDonnees: "x" }; calc.donneesChangees(e, V); profond(e, { versionDonnees: "x" }); });
    const importe = (d, rapport) => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(Object.assign({ n: { commune: 5 } }, d))), { lang: "fr", menu: null }, rapport || { rejets: 0 });
    test("valeur par défaut vide ; validateur : texte court sûr seulement", () => {
      const D = run("DEFAUTS"), Val = run("VALIDATEURS"); egal(D.versionDonnees, "");
      egal(Val.versionDonnees("2026-12-02"), "2026-12-02"); for (const x of ["<b>x</b>", "x".repeat(41), 5, null, "a b"]) egal(Val.versionDonnees(x), undefined, String(x));
    });
    test("sauvegarde d'avant (schéma 4, avec données, sans version) : migrée à la version courante, donc aucun bandeau à la mise à jour du site", () => {
      const e = importe({ schema: 4, badges: 3 }); egal(e.versionDonnees, V); egal(e.schema, 6); egal(calc.donneesChangees(e, V), false);
    });
    test("nouveau visiteur (aucune donnée) : version vide → « premiere »", () => { const s = charger(); egal(s.run("etat.versionDonnees"), ""); egal(s.calc.donneesChangees(s.run("etat"), V), "premiere"); });
    test("stockage d'avant avec données : migré au chargement", () => { const s = charger(JSON.stringify({ n: { commune: 8 }, schema: 4 })); egal(s.run("etat.versionDonnees"), V); egal(s.run("etat.schema"), 6); });
    test("une version plus ancienne déjà mémorisée n'est pas écrasée par la migration : le bandeau s'affichera", () => {
      const s = charger(JSON.stringify({ n: { commune: 8 }, schema: 4, versionDonnees: "2025-01-01" })); egal(s.run("etat.versionDonnees"), "2025-01-01"); egal(s.calc.donneesChangees(s.run("etat"), V), "changee");
    });
    test("import : valeur piégée refusée et comptée", () => { const r = { rejets: 0 }; importe({ versionDonnees: "<img src=x>" }, r); egal(r.rejets, 1); });
    test("migrer deux fois donne le même état", () => { const e = importe({ schema: 4 }), c = JSON.stringify(e); run("migrer")(e); egal(JSON.stringify(e), c); });
  });
};
