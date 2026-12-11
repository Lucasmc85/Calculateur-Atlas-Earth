// Tests de l'étape 7 : CSV, rappel de sauvegarde, taux du jour, lignes du bilan partagé, migration de la nouvelle clé.
module.exports = function (h) {
  const { g, test, egal, proche, profond, charger, compte, calc, run } = h;
  const J = 86400000, now = Date.parse("2026-12-10T12:00:00Z"), il = j => new Date(now - j * J).toISOString();
  const pts = [{ d: "2026-10-01T08:00:00.000Z", n: 100, m: 20.5 }, { d: "2026-11-01T08:00:00.000Z", n: 156, m: 33.123456 }];

  g("export CSV de l'historique", () => {
    const fr = calc.csvHistorique(pts, "fr"), en = calc.csvHistorique(pts, "en");
    test("commence par le BOM UTF-8", () => { egal(fr.charCodeAt(0), 0xFEFF); egal(en.charCodeAt(0), 0xFEFF); egal(Buffer.from(fr, "utf8").slice(0, 3).toString("hex"), "efbbbf"); });
    test("séparateur « ; » en français, « , » en anglais", () => {
      const lf = fr.slice(1).split("\r\n"), le = en.slice(1).split("\r\n");
      egal(lf[0].split(";").length, 3); egal(le[0].split(",").length, 3);
      egal(lf[1].split(";").length, 3); egal(le[1].split(",").length, 3);
      egal(lf[0], "date;parcelles;revenu_mensuel_sans_boost_usd"); egal(le[0], "date,parcels,monthly_income_without_boost_usd");
    });
    test("nombre de lignes : en-tête + une par point, avec saut de ligne final", () => { egal(fr.slice(1).split("\r\n").length, pts.length + 2); egal(fr.endsWith("\r\n"), true); });
    test("date ISO conservée, décimale « , » en français et « . » en anglais", () => {
      egal(fr.slice(1).split("\r\n")[1], "2026-10-01T08:00:00.000Z;100;20,500000");
      egal(en.slice(1).split("\r\n")[2], "2026-11-01T08:00:00.000Z,156,33.123456");
    });
    test("historique vide : seulement l'en-tête", () => egal(calc.csvHistorique([], "fr").slice(1).split("\r\n").filter(Boolean).length, 1));
    test("valeurs absurdes : pas de texte injecté dans les nombres", () => egal(calc.csvHistorique([{ d: "x", n: "abc", m: NaN }], "fr").split("\r\n")[1], "x;0;0,000000"));
  });

  g("rappel de sauvegarde", () => {
    const avecDonnees = (extra) => Object.assign(compte({ commune: 10 }, { historique: [], jours: [], derniereSauvegarde: null, rappelFerme: null }), extra);
    test("sauvegarde il y a 29 jours : pas de rappel", () => egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(29) }), now), false));
    test("sauvegarde il y a 31 jours : rappel", () => egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(31) }), now), true));
    test("exactement 30 jours : pas encore", () => egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(30) }), now), false));
    test("sans données : jamais de rappel", () => egal(calc.rappelSauvegardeDu(compte({}, { historique: [], jours: ["2026-01-01"], derniereSauvegarde: il(400) }), now), false));
    test("jamais sauvegardé : le délai part du premier point de l'historique", () => {
      egal(calc.rappelSauvegardeDu(avecDonnees({ historique: [{ d: il(40), n: 10, m: 1 }] }), now), true);
      egal(calc.rappelSauvegardeDu(avecDonnees({ historique: [{ d: il(5), n: 10, m: 1 }] }), now), false);
    });
    test("jamais sauvegardé et aucune date connue : pas de rappel", () => egal(calc.rappelSauvegardeDu(avecDonnees({}), now), false));
    test("rappel fermé il y a 10 jours : masqué ; fermé il y a 31 jours : de retour", () => {
      egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(60), rappelFerme: il(10) }), now), false);
      egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(60), rappelFerme: il(31) }), now), true);
    });
    test("une nouvelle sauvegarde réarme le rappel", () => egal(calc.rappelSauvegardeDu(avecDonnees({ derniereSauvegarde: il(1), rappelFerme: null }), now), false));
    test("des badges seuls comptent comme des données", () => egal(calc.rappelSauvegardeDu(compte({}, { badges: 3, historique: [], derniereSauvegarde: il(45) }), now), true));
  });

  g("taux EUR/USD du jour", () => {
    test("réponse « v1 » valide", () => profond(calc.lireTauxFrankfurter({ amount: 1, base: "EUR", date: "2026-12-10", rates: { USD: 1.0543 } }), { taux: 1.0543, date: "2026-12-10" }));
    test("réponse « v2 » valide", () => profond(calc.lireTauxFrankfurter({ date: "2026-12-10", base: "EUR", quote: "USD", rate: 1.1 }), { taux: 1.1, date: "2026-12-10" }));
    test("réponses invalides refusées", () => {
      for (const j of [null, "x", {}, { rates: {}, date: "2026-12-10" }, { rates: { USD: "1,1" }, date: "2026-12-10" }, { rates: { USD: 0 }, date: "2026-12-10" }, { rates: { USD: 5000 }, date: "2026-12-10" }, { rates: { USD: 1.1 } }, { rates: { USD: 1.1 }, date: "<b>x</b>" }, { rates: { USD: NaN }, date: "2026-12-10" }])
        egal(calc.lireTauxFrankfurter(j), null, JSON.stringify(j));
    });
  });

  g("lignes du bilan partagé", () => {
    const e = compte({ commune: 40, rare: 5 }, { badges: 12, heures: 6, eur: 1.1, investi: 50, retire: 20, investiUsd: 7, retireUsd: 3 });
    const cles = l => l.map(x => x.cle);
    test("par défaut : parcelles, badges, multiplicateur, jour, mois — sans argent ni date", () => profond(cles(calc.lignesBilan(e, {}, true, now)), ["parcelles", "badges", "multiplicateur", "jour", "mois", "pizza"]));
    test("les cases cochées ajoutent argent et date ; décochées retirent les autres lignes", () => {
      profond(cles(calc.lignesBilan(e, { badges: false, multiplicateur: false, jour: true, mois: false, pizza: false, investi: true, retire: true, date: true }, true, now)), ["parcelles", "jour", "investi", "retire", "date"]);
    });
    test("valeurs = celles du bilan", () => {
      const b = calc.bilan(e), l = calc.lignesBilan(e, {}, true, now), v = c => l.find(x => x.cle === c);
      egal(v("parcelles").valeur, 45); egal(v("badges").valeur, 0.10); egal(v("badges").nb, 12); egal(v("multiplicateur").valeur, b.m); proche(v("jour").valeur, b.jour); proche(v("mois").valeur, b.jour * 30);
    });
    test("français : équivalent en € (taux 1,1) et argent en €", () => {
      const l = calc.lignesBilan(e, { investi: true, retire: true }, true, now), v = c => l.find(x => x.cle === c);
      proche(v("jour").eur, v("jour").valeur / 1.1); egal(v("investi").valeur, 50); egal(v("investi").monnaie, "eur"); egal(v("retire").valeur, 20);
    });
    test("anglais : aucun montant en €, argent en $ (investiUsd / retireUsd)", () => {
      const l = calc.lignesBilan(e, { investi: true, retire: true }, false, now);
      for (const x of l) { if (x.eur !== undefined && x.eur !== null) throw new Error("€ en anglais : " + x.cle); if (x.monnaie === "eur") throw new Error("monnaie € en anglais"); }
      egal(l.find(x => x.cle === "investi").valeur, 7); egal(l.find(x => x.cle === "retire").monnaie, "usd");
    });
    test("la date n'apparaît que si demandée", () => { egal(calc.lignesBilan(e, {}, true, now).some(x => x.cle === "date"), false); egal(calc.lignesBilan(e, { date: true }, true, now).find(x => x.cle === "date").valeur, new Date(now).toISOString()); });
    test("pizza : temps pour gagner 10 € (français, taux 1,1) ou 10 $ (anglais)", () => {
      const b = calc.bilan(e), fr = calc.lignesBilan(e, {}, true, now).find(x => x.cle === "pizza"), en = calc.lignesBilan(e, {}, false, now).find(x => x.cle === "pizza");
      proche(fr.sec, 10 * 1.1 / b.jour * 86400); egal(fr.monnaie, "eur"); proche(en.sec, 10 / b.jour * 86400); egal(en.monnaie, "usd"); egal(en.prix, 10);
    });
    test("pizza : absente si le revenu est nul ou si la case est décochée", () => {
      egal(calc.lignesBilan(compte({}), {}, true, now).some(x => x.cle === "pizza"), false);
      egal(calc.lignesBilan(e, { pizza: false }, true, now).some(x => x.cle === "pizza"), false);
    });
    test("l'état reçu n'est pas modifié", () => { const avant = JSON.stringify(e); calc.lignesBilan(e, { investi: true, date: true }, true, now); egal(JSON.stringify(e), avant); });
  });

  g("migration : derniereSauvegarde, rappelFerme, eurDate", () => {
    const importe = (d, rapport) => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(Object.assign({ n: { commune: 5 } }, d))), { lang: "fr", menu: null }, rapport || { rejets: 0 });
    test("le schéma actuel est 4", () => egal(run("SCHEMA_ACTUEL"), 4));
    test("valeurs par défaut : null", () => { const d = run("DEFAUTS"); egal(d.derniereSauvegarde, null); egal(d.rappelFerme, null); egal(d.eurDate, null); });
    test("sauvegarde d'avant (schéma 3, avec des données) : l'horloge du rappel démarre à la migration", () => {
      const e = importe({ schema: 3, badges: 4 }), t = Date.parse(e.derniereSauvegarde);
      if (!(Math.abs(Date.now() - t) < 60000)) throw new Error("date attendue ≈ maintenant : " + e.derniereSauvegarde);
      egal(e.schema, 4); egal(e.rappelFerme, null); egal(e.eurDate, null); egal(e.badges, 4);
    });
    test("une date de sauvegarde existante n'est pas écrasée", () => egal(importe({ schema: 3, derniereSauvegarde: "2026-11-01T10:00:00.000Z" }).derniereSauvegarde, "2026-11-01T10:00:00.000Z"));
    test("nouveau visiteur : pas de date inventée", () => egal(charger().run("etat.derniereSauvegarde"), null));
    test("stockage d'avant : migré au chargement, date posée puis écrite au premier sauver()", () => {
      const s = charger(JSON.stringify({ n: { commune: 8 }, schema: 3 }));
      egal(s.run("etat.schema"), 4); egal(typeof s.run("etat.derniereSauvegarde"), "string");
      s.run("sauver()"); egal(JSON.parse(s.mem["ae-calc"]).schema, 4); egal(typeof JSON.parse(s.mem["ae-calc"]).derniereSauvegarde, "string");
    });
    test("import : dates valides gardées, texte refusé et compté", () => {
      const ok = importe({ derniereSauvegarde: "2026-11-05T10:00:00.000Z", rappelFerme: "2026-11-06T10:00:00.000Z", eurDate: "2026-12-10" });
      egal(ok.derniereSauvegarde, "2026-11-05T10:00:00.000Z"); egal(ok.rappelFerme, "2026-11-06T10:00:00.000Z"); egal(ok.eurDate, "2026-12-10");
      const r = { rejets: 0 }, mauvais = importe({ derniereSauvegarde: "<b>x</b>", rappelFerme: 12, eurDate: "10/12/2026" }, r);
      egal(r.rejets, 3); egal(typeof mauvais.derniereSauvegarde, "string", "remplacée par la date de migration"); egal(mauvais.rappelFerme, null); egal(mauvais.eurDate, null);
    });
    test("null accepté pour les trois clés", () => { const r = { rejets: 0 }, e = importe({ schema: 4, derniereSauvegarde: null, rappelFerme: null, eurDate: null }, r); egal(r.rejets, 0); egal(e.derniereSauvegarde, null); });
    test("migrer deux fois donne le même état", () => { const e = importe({ schema: 3 }), c = JSON.stringify(e); run("migrer")(e); egal(JSON.stringify(e), c); });
  });
};
