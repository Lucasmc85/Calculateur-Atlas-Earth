// Tests de l'étape 10 : les 17 nouveaux succès (49 au total), compteur de langues, drapeaux, « Complétiste », secrets masqués.
module.exports = function (h) {
  const { g, test, egal, profond, charger, calc, run, lire } = h;
  const FR = charger(JSON.stringify({ lang: "fr" })), EN = charger(JSON.stringify({ lang: "en" }));
  const ANCIENS = ["premier-pas", "proprio-10", "proprio-50", "proprio-100", "magnat", "roi", "pepite", "collection", "badge-1", "badge-31", "badge-101", "premier-dollar", "pizza", "objectif-atteint", "boost-6", "boost-12",
    "premier-point", "croissance-10", "croissance-50", "croissance-x2", "premier-retrait", "dans-le-vert", "rentable", "srb", "noel", "style-atlas", "prevoyant", "fidele", "curieux", "jackpot", "calculateur-fou", "oiseau-de-nuit"];
  const NOUVEAUX = ["hameau", "village", "province", "empire", "chasseur-or", "premier-palier", "sans-limite", "baroudeur", "complement", "coup-de-pouce", "pret-a-retirer", "polyglotte", "cote-obscur", "grand-ecran", "completiste", "la-reponse", "pere-noel"];
  const SECRETS = ["jackpot", "calculateur-fou", "oiseau-de-nuit", "la-reponse", "pere-noel"];
  const TAUX = run("TAUX"), T = run("TABLES_BOOST");
  const vide = { commune: 0, rare: 0, epique: 0, legendaire: 0 };
  // État de départ remis à zéro avant chaque évaluation (les contextes de test sont partagés : rien ne doit traîner d'un test à l'autre)
  const BASE = { n: vide, badges: 0, heures: 0, auto: true, mult: 1, paysBoost: "fr", eur: 1.11, ameliorees: 0, objectif: 0, loyerActuel: 0, loyerDate: null, loyerRythme: null, theme: "auto", drapeaux: {}, changementsLangue: 0, srbActif: false, boostPerso: [] };
  // Évalue le test d'un succès sur un état donné (l'état réel du contexte, comme le fait le site)
  const etatAvec = (s, extra) => { s.run("Object.assign(etat, " + JSON.stringify(Object.assign({}, BASE, extra)) + ")"); return s; };
  const ok = (s, id, extra) => etatAvec(s, extra).run('SUCCES.find(x => x.id === "' + id + '").test(contexteSucces())');
  const prog = (s, id, extra) => etatAvec(s, extra).run('SUCCES.find(x => x.id === "' + id + '").progress(contexteSucces())');
  const nbCommunes = n => ({ n: { commune: n, rare: 0, epique: 0, legendaire: 0 } });

  g("succès : liste et structure", () => {
    test("49 succès exactement (32 d'avant + 17 nouveaux)", () => egal(FR.run("SUCCES.length"), 49));
    test("tous les id sont uniques", () => { const ids = FR.run("SUCCES.map(s => s.id)"); egal(new Set(ids).size, ids.length); });
    test("les 32 id d'avant sont toujours là, sous le même nom", () => { const ids = FR.run("SUCCES.map(s => s.id)"); for (const i of ANCIENS) if (!ids.includes(i)) throw new Error("id disparu : " + i); egal(ANCIENS.length, 32); });
    test("les 17 nouveaux id sont là", () => { const ids = FR.run("SUCCES.map(s => s.id)"); for (const i of NOUVEAUX) if (!ids.includes(i)) throw new Error("id absent : " + i); egal(NOUVEAUX.length, 17); egal(ids.length, ANCIENS.length + NOUVEAUX.length); });
    test("aucune nouvelle catégorie : les 6 d'avant seulement", () => profond(FR.run("CATEGORIES_SUCCES.map(c => c.id)"), ["parcelles", "badges", "revenus", "argent", "site", "secret"]));
    test("chaque succès a cat valide, emoji, titre, desc, test ; progress est une fonction si présent", () => {
      const cats = FR.run("CATEGORIES_SUCCES.map(c => c.id)");
      for (const s of FR.run("SUCCES.map(s => ({ id: s.id, cat: s.cat, emoji: s.emoji, titre: s.titre, desc: s.desc, t: typeof s.test, p: typeof s.progress }))")) {
        if (!cats.includes(s.cat) || !s.emoji || !s.titre || !s.desc || s.t !== "function" || (s.p !== "undefined" && s.p !== "function")) throw new Error("succès incomplet : " + s.id);
      }
    });
    test("secrets : exactement les 5 attendus", () => profond(FR.run("SUCCES.filter(s => s.secret).map(s => s.id)").sort(), SECRETS.slice().sort()));
    test("tous les secrets sont dans la catégorie « secret » et seulement eux", () => profond(FR.run("SUCCES.filter(s => s.cat === 'secret').map(s => s.id)").sort(), SECRETS.slice().sort()));
    test("« Complétiste » est le seul marqué « dernier »", () => profond(FR.run("SUCCES.filter(s => s.dernier).map(s => s.id)"), ["completiste"]));
  });

  g("succès : traductions anglaises", () => {
    const PLAIN = ["Globe-trotter", "Jackpot"];
    test("titre et description de chacun des 49 sont traduits en anglais (ou identiques mais présents dans le dictionnaire)", () => {
      const f = FR.run("SUCCES.map(s => [s.id, s.titre, s.desc])"), e = EN.run("SUCCES.map(s => [s.id, s.titre, s.desc])");
      f.forEach(([id, titre, desc], i) => { egal(e[i][0], id); [["titre", titre, e[i][1]], ["desc", desc, e[i][2]]].forEach(([nom, fr, en]) => {
        const dico = EN.run("Object.prototype.hasOwnProperty.call(EN, " + JSON.stringify(fr) + ")");
        if (en === fr && !dico && !PLAIN.includes(fr)) throw new Error("pas de traduction (" + nom + ") : " + id + " « " + fr + " »");
      }); });
    });
    test("les titres et descriptions de la page en anglais ne contiennent ni € ni « euro »", () => { for (const [id, titre, desc] of EN.run("SUCCES.map(s => [s.id, s.titre, s.desc])")) if (/€|euro/i.test(titre + desc)) throw new Error("euro en anglais : " + id); });
    test("« Un vrai complément » : 100 € en français, 100 $ en anglais", () => {
      egal(FR.run('SUCCES.find(x => x.id === "complement").desc'), "Gagner l’équivalent de 100 € par mois."); egal(EN.run('SUCCES.find(x => x.id === "complement").desc'), "Earn $100 per month.");
    });
  });

  g("succès : seuils croissants dans chaque série", () => {
    const objectif = (s, id) => { const x = s.run('SUCCES.find(x => x.id === "' + id + '")'); return s.run('(() => { const p = SUCCES.find(x => x.id === "' + id + '").progress; return p ? p({ n: 0, badges: 0, mois: 0, t: 1, loyerEst: 0, objectif: 1 })[1] : 1; })()'); };
    const croissant = (ids, nom) => test(nom, () => { const o = ids.map(i => objectif(FR, i)); for (let i = 1; i < o.length; i++) if (!(o[i] > o[i - 1])) throw new Error("pas croissant : " + ids.join(" < ") + " → " + o.join(", ")); });
    croissant(["premier-pas", "proprio-10", "proprio-50", "proprio-100", "hameau", "village", "magnat", "roi", "province", "empire"], "parcelles : 1 < 10 < 50 < 100 < Hameau < Village < 500 < 1 000 < Province < Empire");
    croissant(["badge-1", "badge-31", "baroudeur", "badge-101"], "badges : 1 < 31 < Baroudeur < 101");
    croissant(["premier-dollar", "pizza", "complement"], "revenus par mois : 1 $ < 10 < 100");
    test("le tableau SERIE_PARCELLES est trié par seuil croissant et chaque succès généré a son seuil", () => {
      const s = FR.run("SERIE_PARCELLES"); for (let i = 1; i < s.length; i++) if (!(s[i][0] > s[i - 1][0])) throw new Error("tableau non trié"); egal(s.length, 4);
      for (const [seuil, id] of s) { egal(ok(FR, id, nbCommunes(seuil)), true, id + " au seuil"); egal(ok(FR, id, nbCommunes(seuil - 1)), false, id + " juste en dessous"); }
    });
    test("l'ordre d'affichage de la catégorie Parcelles suit les seuils", () => {
      const l = FR.run("SUCCES.filter(s => s.cat === 'parcelles').map(s => s.id)"), pos = i => l.indexOf(i);
      for (const [a, b] of [["proprio-100", "hameau"], ["hameau", "village"], ["village", "magnat"], ["roi", "province"], ["province", "empire"]]) if (!(pos(a) < pos(b))) throw new Error(a + " doit venir avant " + b);
    });
  });

  g("succès : parcelles", () => {
    test("300 parcelles : les paliers jusqu'à 250 sont débloqués, aucun au-dessus", () => {
      for (const id of ["premier-pas", "proprio-10", "proprio-50", "proprio-100", "hameau", "village"]) egal(ok(FR, id, nbCommunes(300)), true, id);
      for (const id of ["magnat", "roi", "province", "empire"]) egal(ok(FR, id, nbCommunes(300)), false, id);
    });
    test("mélange de raretés : les 4 raretés comptent ensemble", () => egal(ok(FR, "hameau", { n: { commune: 50, rare: 50, epique: 30, legendaire: 20 } }), true));
    test("Chasseur d'or : 10 légendaires (9 non)", () => { egal(ok(FR, "chasseur-or", { n: Object.assign({}, vide, { legendaire: 10 }) }), true); egal(ok(FR, "chasseur-or", { n: Object.assign({}, vide, { legendaire: 9 }) }), false); profond(prog(FR, "chasseur-or", { n: Object.assign({}, vide, { legendaire: 4 }) }), [4, 10]); });
    test("Coup de pouce doré : au moins une parcelle améliorée en Légendaire", () => { egal(ok(FR, "coup-de-pouce", { ameliorees: 0 }), false); egal(ok(FR, "coup-de-pouce", { ameliorees: 1 }), true); });
    test("La réponse (secret) : exactement 42 parcelles", () => { egal(ok(FR, "la-reponse", nbCommunes(42)), true); egal(ok(FR, "la-reponse", nbCommunes(41)), false); egal(ok(FR, "la-reponse", nbCommunes(43)), false); });
    test("42 parcelles réparties sur plusieurs raretés", () => egal(ok(FR, "la-reponse", { n: { commune: 20, rare: 12, epique: 8, legendaire: 2 } }), true));
  });

  g("succès : paliers du tableau de boost du pays", () => {
    const seuils = groupe => [T[groupe][1][0], T[groupe][T[groupe].length - 1][0]];
    for (const [pays, groupe] of [["fr", "eu"], ["us", "us"], ["gb", "intl"], ["se", "nord"], ["jp", "asie"]]) {
      const [p2, fin] = seuils(groupe);
      test(pays + " : « Premier palier franchi » à " + p2 + " parcelles, « Sans limite » à " + fin + " (valeurs lues dans le tableau, pas écrites en dur)", () => {
        egal(ok(FR, "premier-palier", Object.assign(nbCommunes(p2), { paysBoost: pays })), true); egal(ok(FR, "premier-palier", Object.assign(nbCommunes(p2 - 1), { paysBoost: pays })), false);
        egal(ok(FR, "sans-limite", Object.assign(nbCommunes(fin), { paysBoost: pays })), true); egal(ok(FR, "sans-limite", Object.assign(nbCommunes(fin - 1), { paysBoost: pays })), false);
        profond(prog(FR, "premier-palier", Object.assign(nbCommunes(1), { paysBoost: pays })), [1, p2]); profond(prog(FR, "sans-limite", Object.assign(nbCommunes(1), { paysBoost: pays })), [1, fin]);
      });
    }
    test("le pays change le seuil : 100 parcelles franchissent le 2e palier en France mais pas aux États-Unis", () => { egal(ok(FR, "premier-palier", Object.assign(nbCommunes(100), { paysBoost: "fr" })), true); egal(ok(FR, "premier-palier", Object.assign(nbCommunes(100), { paysBoost: "us" })), false); });
    test("« Mon tableau » à deux paliers : seuils lus dans ce tableau", () => {
      const perso = { paysBoost: "perso", boostPerso: [{ de: 1, a: 10, m: 5 }, { de: 11, a: 20, m: 3 }, { de: 21, a: null, m: 2 }] };
      egal(ok(FR, "premier-palier", Object.assign(nbCommunes(11), perso)), true); egal(ok(FR, "premier-palier", Object.assign(nbCommunes(10), perso)), false);
      egal(ok(FR, "sans-limite", Object.assign(nbCommunes(21), perso)), true); egal(ok(FR, "sans-limite", Object.assign(nbCommunes(20), perso)), false);
    });
    test("tableau d'un seul palier ou vide : aucun de ces deux succès (pas de palier à franchir), et pas de progression", () => {
      for (const t of [[{ de: 1, a: null, m: 5 }], []]) for (const id of ["premier-palier", "sans-limite"]) { const e = Object.assign(nbCommunes(5000), { paysBoost: "perso", boostPerso: t }); egal(ok(FR, id, e), false); egal(prog(FR, id, e), null); }
    });
    test("seuilsPaliersBoost (calcul.js) : mêmes seuils que le tableau du pays", () => { const e = { paysBoost: "fr", n: vide }; profond(JSON.parse(JSON.stringify(calc.seuilsPaliersBoost(e))), { deuxieme: T.eu[1][0], dernier: T.eu[T.eu.length - 1][0] }); });
  });

  g("succès : badges, revenus, argent", () => {
    test("Baroudeur : 61 badges (60 non)", () => { egal(ok(FR, "baroudeur", { badges: 61 }), true); egal(ok(FR, "baroudeur", { badges: 60 }), false); profond(prog(FR, "baroudeur", { badges: 30 }), [30, 61]); });
    // 100 par mois : le même calcul que « Une pizza par mois » (mois ÷ taux), en € en français et en $ en anglais
    const parcellesPour = dollars => Math.ceil(dollars / (TAUX.commune * 86400 * 30));
    test("Un vrai complément en anglais : 100 $ par mois (le taux de change est ignoré)", () => {
      egal(ok(EN, "complement", Object.assign(nbCommunes(parcellesPour(100)), { eur: 5 })), true); egal(ok(EN, "complement", nbCommunes(parcellesPour(100) - 2)), false);
    });
    test("Un vrai complément en français : 100 € par mois = 110 $ au taux de 1,1", () => {
      egal(ok(FR, "complement", Object.assign(nbCommunes(parcellesPour(100)), { eur: 1.1 })), false); egal(ok(FR, "complement", Object.assign(nbCommunes(parcellesPour(110) + 1), { eur: 1.1 })), true);
    });
    test("même calcul que « Une pizza par mois » : le seuil est exactement 10 fois plus grand", () => {
      const n10 = parcellesPour(10), e = nbCommunes(n10 + 1);
      egal(ok(EN, "pizza", e), true); egal(ok(EN, "complement", e), false);
    });
    const D = "2026-12-10T12:00:00.000Z";
    test("Prêt à retirer : loyer estimé ≥ objectif de Mon compte", () => {
      egal(ok(FR, "pret-a-retirer", { objectif: 5, loyerActuel: 6, loyerDate: D, loyerRythme: 0 }), true);
      egal(ok(FR, "pret-a-retirer", { objectif: 5, loyerActuel: 4, loyerDate: D, loyerRythme: 0 }), false);
      egal(ok(FR, "pret-a-retirer", { objectif: 5, loyerActuel: 5, loyerDate: D, loyerRythme: 0 }), true, "exactement l'objectif");
    });
    test("Prêt à retirer : objectif à 0 ou aucun loyer saisi → non, et pas de progression sans objectif", () => {
      egal(ok(FR, "pret-a-retirer", { objectif: 0, loyerActuel: 6, loyerDate: D, loyerRythme: 0 }), false); egal(prog(FR, "pret-a-retirer", { objectif: 0 }), null);
      egal(ok(FR, "pret-a-retirer", { objectif: 5, loyerActuel: 0, loyerDate: null }), false);
    });
    test("Prêt à retirer : le loyer estimé avance avec le temps (rythme mémorisé × secondes écoulées)", () => {
      const s = etatAvec(FR, { objectif: 5, loyerActuel: 4.99, loyerDate: new Date(Date.now() - 2000 * 1000).toISOString(), loyerRythme: 1e-4 });   // + 0,2 $ depuis 2 000 s
      egal(s.run('SUCCES.find(x => x.id === "pret-a-retirer").test(contexteSucces())'), true);
    });
  });

  g("succès : fonctions du site", () => {
    test("Polyglotte : 3 changements de langue (2 non)", () => { egal(ok(FR, "polyglotte", { changementsLangue: 3 }), true); egal(ok(FR, "polyglotte", { changementsLangue: 2 }), false); profond(prog(FR, "polyglotte", { changementsLangue: 1 }), [1, 3]); });
    test("Côté obscur : seulement le thème « sombre » (ni auto ni clair)", () => { egal(ok(FR, "cote-obscur", { theme: "sombre" }), true); egal(ok(FR, "cote-obscur", { theme: "auto" }), false); egal(ok(FR, "cote-obscur", { theme: "clair" }), false); });
    test("Sur le grand écran : drapeau « bilan »", () => { egal(ok(FR, "grand-ecran", { drapeaux: {} }), false); egal(ok(FR, "grand-ecran", { drapeaux: { bilan: true } }), true); });
    test("Père Noël (secret) : drapeau « noel » enregistré à l'ouverture du site", () => { egal(ok(FR, "pere-noel", { drapeaux: {} }), false); egal(ok(FR, "pere-noel", { drapeaux: { noel: true } }), true); });
    test("jourNoel25 : seulement le 25 décembre (date locale), toute année", () => {
      const d = (a, m, j, hh) => new Date(a, m - 1, j, hh === undefined ? 12 : hh).getTime();
      for (const x of [d(2026, 12, 25), d(2027, 12, 25, 0), d(2026, 12, 25, 23)]) egal(calc.jourNoel25(x), true);
      for (const x of [d(2026, 12, 24), d(2026, 12, 26), d(2026, 11, 25), d(2026, 1, 25), d(2026, 7, 4)]) egal(calc.jourNoel25(x), false);
    });
    test("app.js : le drapeau est posé au chargement et les compteurs sont branchés", () => {
      const a = lire("js/app.js");
      egal(a.includes("if (jourNoel25()) etat.drapeaux.noel = true;"), true);
      egal(/btn-langue"\)\.addEventListener\("click", \(\) => \{ synchroniser\(\); etat\.changementsLangue = \(etat\.changementsLangue \|\| 0\) \+ 1;/.test(a), true);
      egal(lire("js/partage.js").split('marquerDrapeau("bilan")').length - 1, 2, "téléchargement et partage");
    });
  });

  g("succès : « Complétiste » évalué en dernier", () => {
    const nonSecrets = s => s.run("SUCCES.filter(x => !x.secret && !x.dernier).map(x => x.id)");
    const prepare = (manque) => {
      const s = charger(JSON.stringify({ lang: "fr" })); s.run("annoncer = function (l) { globalThis.__annonce = (globalThis.__annonce || []).concat(l.map(x => x.id)); }");
      const ids = nonSecrets(s).filter(i => i !== manque), suc = {}; for (const i of ids) suc[i] = "2026-11-01T10:00:00.000Z";
      s.run("etat.succes = " + JSON.stringify(suc)); return s;
    };
    test("43 succès non secrets à débloquer (49 − 5 secrets − Complétiste lui-même)", () => egal(nonSecrets(FR).length, 43));
    test("tous les autres débloqués : Complétiste se débloque, les secrets ne comptent pas", () => {
      const s = prepare(null); s.run("verifierSucces()"); egal(s.run("!!etat.succes.completiste"), true);
      egal(s.run("SUCCES.filter(x => x.secret).every(x => !etat.succes[x.id] || false)"), true, "aucun secret n'a été débloqué par erreur");
    });
    test("un seul non secret manque : pas de Complétiste", () => { const s = prepare("curieux"); s.run("verifierSucces()"); egal(s.run("!!etat.succes.completiste"), false); });
    test("le dernier succès normal et Complétiste se débloquent dans la même vérification, dans cet ordre", () => {
      const s = prepare("premier-pas"); s.run("Object.assign(etat, { n: { commune: 1, rare: 0, epique: 0, legendaire: 0 } })");
      s.run("verifierSucces()"); const a = s.run("globalThis.__annonce || []");
      egal(s.run("!!etat.succes['premier-pas'] && !!etat.succes.completiste"), true);
      egal(a.indexOf("premier-pas") >= 0 && a.indexOf("completiste") > a.indexOf("premier-pas"), true, "ordre : " + a.join(","));
    });
    test("progression de Complétiste : x sur 43", () => { const s = prepare("curieux"); profond(s.run('SUCCES.find(x => x.id === "completiste").progress(contexteSucces())'), [42, 43]); });
    test("un succès déjà débloqué garde sa date d'origine", () => { const s = prepare(null); s.run("verifierSucces()"); egal(s.run("etat.succes['premier-pas']"), "2026-11-01T10:00:00.000Z"); });
  });

  g("succès : secrets masqués dans le HTML", () => {
    for (const [nom, s] of [["fr", FR], ["en", EN]]) test(nom + " : un secret verrouillé n'affiche ni titre, ni description, ni emoji, seulement « ??? »", () => {
      s.run("etat.succes = {}");
      for (const id of SECRETS) {
        const html = s.run('carteSucces(SUCCES.find(x => x.id === "' + id + '"), contexteSucces())'), x = s.run('(() => { const e = SUCCES.find(x => x.id === "' + id + '"); return [e.titre, e.desc, e.emoji]; })()');
        for (const t of x) if (html.includes(t)) throw new Error(id + " révèle « " + t + " »");
        if (!html.includes("???") || !html.includes("🔒")) throw new Error(id + " : pas de ???");
      }
    });
  });

  g("état : changementsLangue et drapeaux (validation, migration 6)", () => {
    const V = run("VALIDATEURS"), D = run("DEFAUTS");
    const importe = (d, rapport) => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(Object.assign({ n: { commune: 5 } }, d))), { lang: "fr", menu: null }, rapport || { rejets: 0 });
    test("valeurs par défaut : 0 et {}", () => { egal(D.changementsLangue, 0); profond(JSON.parse(JSON.stringify(D.drapeaux)), {}); });
    test("changementsLangue : entier borné ; texte, booléen, null refusés", () => { egal(V.changementsLangue(3), 3); egal(V.changementsLangue(-2), 0); egal(V.changementsLangue(2.9), 2); egal(V.changementsLangue(1e12), 1e6); for (const x of ["a", true, null, {}]) egal(V.changementsLangue(x), undefined, String(x)); });
    test("drapeaux : seulement noel et bilan à true ; tout le reste ignoré", () => {
      profond(JSON.parse(JSON.stringify(V.drapeaux({ noel: true, bilan: true, autre: true, x: "<b>" }))), { noel: true, bilan: true });
      profond(JSON.parse(JSON.stringify(V.drapeaux({ noel: "oui", bilan: 1 }))), {});
      for (const x of [null, [], "x", 5]) egal(V.drapeaux(x), undefined, String(x));
    });
    test("drapeaux : __proto__ et valeurs piégées sans effet", () => {
      const r = V.drapeaux(JSON.parse('{"__proto__":{"noel":true},"noel":true}')); egal(r.noel, true); egal(({}).noel, undefined);
    });
    test("sauvegarde d'avant (schéma 5, sans ces clés) : migrée, valeurs de départ, rien de perdu", () => {
      const e = importe({ schema: 5, badges: 7, succes: { "premier-pas": "2026-10-01T08:00:00.000Z" } });
      egal(e.schema, 6); egal(e.changementsLangue, 0); profond(JSON.parse(JSON.stringify(e.drapeaux)), {}); egal(e.badges, 7); egal(e.succes["premier-pas"], "2026-10-01T08:00:00.000Z");
    });
    test("import : compteur et drapeaux de la sauvegarde sont gardés", () => { const e = importe({ schema: 6, changementsLangue: 2, drapeaux: { bilan: true } }); egal(e.changementsLangue, 2); egal(e.drapeaux.bilan, true); });
    test("import avec valeurs piégées : rejetées et comptées", () => { const r = { rejets: 0 }; importe({ changementsLangue: "x", drapeaux: [] }, r); egal(r.rejets, 2); });
    test("migrer deux fois donne le même état", () => { const e = importe({ schema: 5 }), c = JSON.stringify(e); run("migrer")(e); egal(JSON.stringify(e), c); });
    test("migrer corrige des types invalides (drapeaux en liste, compteur texte)", () => { const e = run("migrer")({ n: { commune: 1 }, schema: 5, drapeaux: [], changementsLangue: "x" }); egal(e.changementsLangue, 0); profond(JSON.parse(JSON.stringify(e.drapeaux)), {}); });
    test("fusion entre onglets : un drapeau posé dans un autre onglet n'est pas effacé", () => {
      const f = run("fusionner"), base = { n: vide, drapeaux: {} }, moi = { drapeaux: { noel: true } }, stocke = { drapeaux: { bilan: true } };
      const d = run("DEFAUTS"), mk = x => Object.assign(JSON.parse(JSON.stringify(d)), x);
      const r = f(mk(base), mk(moi), mk(stocke)); egal(r.drapeaux.noel, true); egal(r.drapeaux.bilan, true);
    });
  });

  g("succès : l'état réel, jamais le simulateur", () => {
    test("le code du simulateur n'appelle ni contexteSucces ni verifierSucces et ne touche pas à etat.succes", () => {
      const a = lire("js/app.js"), i = a.indexOf("function initAchat"), j = a.indexOf("// ===== Fond animé", i), corps = a.slice(i, j);
      if (/contexteSucces|verifierSucces|etat\.succes|marquerDrapeau/.test(corps)) throw new Error("le simulateur touche aux succès");
    });
    test("contexteSucces lit l'état réel (etat) : la simulation d'un compte à 5 000 parcelles ne débloque rien tant qu'etat ne change pas", () => {
      const s = charger(JSON.stringify({ lang: "fr", n: { commune: 3 } })); s.run("globalThis.sim = copieSimulation(etat); sim.n.commune = 5000");
      egal(s.run('SUCCES.find(x => x.id === "empire").test(contexteSucces())'), false);
    });
  });

  g("textes anglais de l'étape 10", () => {
    test("chaque nouvelle clé de description a une traduction", () => {
      for (const k of ["Avoir {0} parcelles.", "Avoir 10 parcelles légendaires.", "Atteindre le deuxième palier du tableau de boost de ton pays.", "Atteindre le dernier palier (sans limite) du tableau de boost de ton pays.", "Avoir 61 badges.", "Gagner l’équivalent de 100 € par mois.",
        "Améliorer au moins une parcelle en Légendaire.", "Atteindre l’objectif de retrait fixé sur la page Mon compte.", "Changer trois fois de langue.", "Activer le thème sombre.", "Générer une image de ton bilan.", "Débloquer tous les succès non secrets.", "Avoir exactement 42 parcelles.", "Ouvrir le site le 25 décembre."])
        if (EN.run("tr(" + JSON.stringify(k) + ")") === k) throw new Error("pas de traduction : " + k);
    });
  });
};
