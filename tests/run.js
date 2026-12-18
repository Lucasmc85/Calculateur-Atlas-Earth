// Tests du calculateur : « node tests/run.js » (ou « npm test »). Aucune dépendance.
// On charge les vrais fichiers du site dans un contexte Node isolé (module « vm ») :
//  - js/langue.js, js/data.js, js/succes.js, js/calcul.js en entier ;
//  - js/app.js seulement jusqu'au marqueur « FIN DE L'ÉTAT » (la partie état/migration, sans DOM).
// Les étapes suivantes ajoutent leurs tests dans ce fichier (ou dans un nouveau fichier appelé d'ici).
const vm = require("vm"), fs = require("fs"), path = require("path");
const racine = path.join(__dirname, "..");
const lire = f => fs.readFileSync(path.join(racine, f), "utf8");

// ----- Mini outil de test -----
let nbOk = 0, nbKo = 0, groupe = "";
const attente = [];   // tests asynchrones (service worker simulé) : on attend leur fin avant d'afficher le résultat
function test(nom, fn) {
  const g_ = groupe, echec = e => { nbKo++; console.log("  ✗ [" + g_ + "] " + nom + "\n      " + (e && e.message ? e.message : e)); };
  try {
    const r = fn();
    if (r && typeof r.then === "function") attente.push(r.then(() => { nbOk++; }, echec)); else nbOk++;
  } catch (e) { echec(e); }
}
function g(nom, fn) { groupe = nom; fn(); }
function egal(a, b, msg) {
  if (!Object.is(a, b)) throw new Error((msg || "") + " attendu " + JSON.stringify(b) + ", obtenu " + JSON.stringify(a));
}
function profond(a, b, msg) {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((msg || "") + " attendu " + y + ", obtenu " + x);
}
function proche(a, b, msg) {
  if (Math.abs(a - b) > 1e-12 * Math.max(1, Math.abs(b))) throw new Error((msg || "") + " attendu " + b + ", obtenu " + a);
}

// ----- Chargement du site dans un contexte isolé -----
// stockage = contenu initial du localStorage simulé (texte JSON, ou null)
function charger(stockage, langueNavigateur) {
  const mem = { "ae-calc": stockage === undefined ? null : stockage };
  const ctx = vm.createContext({
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } },
    navigator: { language: langueNavigateur || "fr" },
    module: { exports: {} },
    setTimeout: () => 0, clearTimeout: () => {},   // la vérification des succès (succes.js) n'est pas lancée ici
    mem
  });
  const run = (code, nom) => vm.runInContext(code, ctx, { filename: nom });
  for (const f of ["js/langue.js", "js/data.js", "js/succes.js", "js/calcul.js", "js/faq.js"]) run(lire(f), f);
  const app = lire("js/app.js"), marqueur = "// ===== FIN DE L’ÉTAT";
  if (!app.includes(marqueur)) throw new Error("Marqueur « FIN DE L’ÉTAT » introuvable dans js/app.js");
  run(app.slice(0, app.indexOf(marqueur)), "js/app.js (état)");
  return { ctx, run, calc: ctx.module.exports, mem };
}

const { run, calc } = charger();
const compte = (n, extra) => Object.assign({ n: Object.assign({ commune: 0, rare: 0, epique: 0, legendaire: 0 }, n), badges: 0, mult: 1, heures: 3, auto: true, paysBoost: "fr" }, extra);
const TAUX = run("TAUX");

// ===== Badges : bonus aux seuils =====
g("bonusBadges", () => {
  const attendu = [[0, 0], [1, 0.05], [10, 0.05], [11, 0.10], [30, 0.10], [31, 0.15], [60, 0.15], [61, 0.20], [100, 0.20], [101, 0.25], [500, 0.25]];
  for (const [b, bonus] of attendu) test(b + " badge(s) → +" + bonus * 100 + " %", () => egal(calc.bonusBadges(b), bonus));
});

// ===== Multiplicateur : bornes du tableau de boost =====
g("multiplicateur (France)", () => {
  const attendu = [[1, 20], [70, 20], [71, 15], [100, 15], [101, 10], [135, 10], [136, 8], [170, 8], [171, 7], [200, 7], [201, 6], [250, 6], [251, 5], [300, 5], [301, 4], [350, 4], [351, 3], [400, 3], [401, 2], [5000, 2]];
  for (const [n, m] of attendu) test(n + " parcelles → ×" + m, () => egal(calc.multiplicateur(compte({ commune: n })), m));
  test("0 parcelle : hors tableau, on prend la valeur manuelle", () => egal(calc.multiplicateur(compte({}, { mult: 9 })), 9));
  test("mode manuel", () => egal(calc.multiplicateur(compte({ commune: 50 }, { auto: false, mult: 7 })), 7));
  test("mode manuel à 0 → ×1", () => egal(calc.multiplicateur(compte({ commune: 50 }, { auto: false, mult: 0 })), 1));
  test("parcelles de toutes raretés comptées ensemble", () => egal(calc.multiplicateur(compte({ commune: 30, rare: 20, epique: 15, legendaire: 6 })), 15));
});
g("multiplicateur (États-Unis)", () => {
  for (const [n, m] of [[150, 30], [151, 20], [1500, 3], [1501, 2]])
    test(n + " parcelles → ×" + m, () => egal(calc.multiplicateur(compte({ commune: n }, { paysBoost: "us" })), m));
  test("un tableau passé en argument remplace celui du pays", () => egal(calc.multiplicateur(compte({ commune: 5 }), [[1, null, 42, "x"]]), 42));
});

// ===== parJour et jourMoyen =====
g("parJour", () => {
  test("0 h de boost = 86 400 s au tarif de base", () => egal(calc.parJour(2, 20, 0), 2 * 86400));
  test("3 h de boost ×20", () => proche(calc.parJour(1, 20, 3), 1 * (86400 - 10800) + 20 * 10800));
  test("24 h de boost = tout le jour × multiplicateur", () => egal(calc.parJour(1, 5, 24), 5 * 86400));
});
g("jourMoyen (Super Rent Boost)", () => {
  const base = 1e-5, m = 5, h = 4;
  const normal = calc.parJour(base, m, h);
  test("sans SRB = parJour", () => egal(calc.jourMoyen(base, m, h, compte({})), normal));
  test("SRB coché mais 0 event = parJour", () => egal(calc.jourMoyen(base, m, h, compte({}, { srbActif: true, srbEvents: 0, srbDuree: 32 })), normal));
  test("SRB décoché : les réglages sont ignorés", () => egal(calc.jourMoyen(base, m, h, compte({}, { srbActif: false, srbEvents: 2, srbDuree: 32 })), normal));
  test("SRB : 2 events de 32 h par mois, 6 h de boost, ×50", () => {
    const e = compte({}, { srbActif: true, srbEvents: 2, srbDuree: 32, srbHeures: 6, srbMult: 50 });
    const dj = 64 / 24, srb = calc.parJour(base, 50, 6);
    proche(calc.srbJoursBrut(e), dj);
    proche(calc.jourMoyen(base, m, h, e), ((30 - dj) * normal + dj * srb) / 30);
  });
  test("SRB : plafonné à 30 jours d'event par mois", () => {
    const e = compte({}, { srbActif: true, srbEvents: 100, srbDuree: 720, srbHeures: 8, srbMult: 50 });
    egal(calc.srbJoursBrut(e), 30);
    proche(calc.jourMoyen(base, m, h, e), calc.parJour(base, 50, 8));
  });
  test("SRB : multiplicateur 0 → ×50 par défaut, heures plafonnées à 24", () => {
    const e = compte({}, { srbActif: true, srbEvents: 30, srbDuree: 24, srbHeures: 30, srbMult: 0 });
    proche(calc.jourMoyen(base, m, h, e), calc.parJour(base, 50, 24));
  });
});

// ===== Loyer et bilan =====
g("loyerBase et bilan", () => {
  test("loyer de base = somme taux × parcelles × (1 + bonus badges)", () => {
    const e = compte({ commune: 10, rare: 4, epique: 2, legendaire: 1 }, { badges: 31 });
    proche(calc.loyerBase(e), (10 * TAUX.commune + 4 * TAUX.rare + 2 * TAUX.epique + TAUX.legendaire) * 1.15);
  });
  test("compte vide : tout est à 0", () => {
    const b = calc.bilan(compte({}));
    egal(b.n, 0); egal(b.base, 0); egal(b.jour, 0); egal(b.ab, 0);
  });
  test("Atlas Bucks dépensés : parcelles, badges et améliorations Légendaire", () => {
    const e = compte({ commune: 40, rare: 20, epique: 5, legendaire: 1 }, { badges: 12, gratuites: 5, badgesGratuits: 2, prix: 100, ameliorees: 1 });
    const b = calc.bilan(e);
    egal(b.nbParc, 61); egal(b.nbBadg, 10);
    egal(b.abParcelles, 6100); egal(b.abBadges, 10 * run("COUT_BADGE")); egal(b.abUp, run("COUT_LEGENDAIRE"));
  });
  test("les gratuits ne peuvent pas rendre les quantités négatives", () => {
    const b = calc.bilan(compte({ commune: 2 }, { gratuites: 50, badges: 1, badgesGratuits: 9 }));
    egal(b.nbParc, 0); egal(b.nbBadg, 0);
  });
  test("gain des badges = 0 sans badge", () => egal(calc.bilan(compte({ commune: 10 })).gainBadges, 0));
  test("calcul avec un autre état que l'état global", () => {
    run("etat.n.commune = 1");                       // l'état global du contexte : 1 parcelle
    const autre = compte({ commune: 500 });
    egal(calc.bilan(autre).n, 500); egal(calc.bilan().n, 1);
    run("etat.n.commune = 0");
  });
});

// ===== Objectif : besoinParcelles =====
g("besoinParcelles", () => {
  const r = TAUX.commune;
  test("cas simple : multiplicateur manuel ×1, 0 h de boost, 1 $ par jour", () => {
    const e = compte({}, { auto: false, mult: 1 });
    profond(calc.besoinParcelles(1, r, 0, 0, e), { min: Math.ceil(1 / (r * 86400)), sur: Math.ceil(1 / (r * 86400)), mMin: 1 });
    egal(calc.besoinParcelles(1, r, 0, 0, e).min, 10522);
  });
  test("compte vide : même résultat qu'avec des parcelles communes", () => {
    const vide = compte({}), commun = compte({ commune: 10 });
    egal(calc.rendementMoyen(vide), TAUX.commune);
    profond(calc.besoinParcelles(0.01, calc.rendementMoyen(vide), 0, 0, vide), calc.besoinParcelles(0.01, calc.rendementMoyen(commun), 0, 0, commun));
    egal(calc.besoinParcelles(0.01, TAUX.commune, 0, 0, vide).min, 106);
  });
  test("un palier de boost fait retomber le revenu : min ≠ sur", () => {
    // 24 h de boost, 0,10 $ par jour : 53 parcelles suffisent à ×20, mais passé 70 parcelles le ×20 devient ×15, etc.
    const x = calc.besoinParcelles(0.1, TAUX.commune, 0, 24, compte({}));
    egal(x.min, 53); egal(x.mMin, 20); egal(x.sur, 527);
    if (!(x.sur > x.min)) throw new Error("sur doit dépasser min");
  });
  test("plus de badges ou plus d'heures de boost : jamais plus de parcelles", () => {
    const e = compte({});
    const a = calc.besoinParcelles(0.5, TAUX.commune, 0, 2, e).min, b = calc.besoinParcelles(0.5, TAUX.commune, 0.25, 2, e).min, c = calc.besoinParcelles(0.5, TAUX.commune, 0.25, 12, e).min;
    if (!(b <= a && c <= b)) throw new Error("ordre inattendu : " + [a, b, c]);
  });
  test("objectif impossible (rendement nul) → min null", () => profond(calc.besoinParcelles(1, 0, 0, 3, compte({})), { min: null, sur: null, mMin: 1 }));
  test("cibleParJour : € / mois → $ / jour", () => {
    proche(calc.cibleParJour(compte({}, { butMontant: 30, butDevise: "eur", butPeriode: "mois", eur: 1.1 })), 30 * 1.1 / 30);
    proche(calc.cibleParJour(compte({}, { butMontant: 365, butDevise: "usd", butPeriode: "an" })), 1);
    egal(calc.cibleParJour(compte({}, { butMontant: 0 })), 0);
  });
});

// ===== Résultats de référence calculés avec le code de la v5.2 (avant le déplacement vers calcul.js) =====
g("comptes d'exemple (références v5.2)", () => {
  const refs = JSON.parse(lire("tests/references-v5.2.json"));
  for (const [nom, r] of Object.entries(refs)) {
    const e = r.etat;
    test(nom, () => {
      egal(calc.multiplicateur(e), r.multiplicateur, "multiplicateur");
      egal(calc.loyerBase(e), r.loyerBase, "loyerBase");
      egal(calc.rendementMoyen(e), r.rendementMoyen, "rendementMoyen");
      profond(calc.bilan(e), r.bilan, "bilan");
      for (const b of r.besoin) profond(calc.besoinParcelles(b.cible, calc.rendementMoyen(e), b.bonus, b.h, e), b.r, "besoin " + b.cible + " $");
    });
  }
});

// ===== Migration des données =====
// Sauvegarde simulée d'avant le schéma (sans « schema », sans paysBoost, sans réglages SRB, loyer saisi sans rythme mémorisé)
const SAUVEGARDE_V51 = {
  n: { commune: 120, rare: 30, epique: 4, legendaire: 2 }, badges: 35, mult: 1, heures: 5, auto: true, prix: 100,
  gratuites: 10, badgesGratuits: 3, ameliorees: 2, eur: 1.08, investi: 50, retire: 20, noel: true,
  loyerActuel: 1.5, loyerDate: "2026-11-20T10:00:00.000Z", objectif: 5,
  historique: [{ d: "2026-10-01T08:00:00.000Z", n: 100, m: 20 }, { d: "2026-11-01T08:00:00.000Z", n: 156, m: 33.5 }],
  succes: { "premier-pas": "2026-10-01T08:00:00.000Z", "proprio-100": "2026-11-02T09:00:00.000Z" },
  jours: ["2026-11-01", "2026-11-02"], pagesVues: ["stats", "revenus"], clics: 12
};
g("migration", () => {
  const COURANT = { lang: "fr", menu: true };
  const migre = (donnees, courant) => { const rapport = { rejets: 0 }; return { e: run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(donnees)), courant || COURANT, rapport), rapport }; };
  const defauts = run("DEFAUTS"), SCHEMA = run("SCHEMA_ACTUEL");

  test("le schéma actuel est 6 (à monter à chaque nouvelle migration)", () => egal(SCHEMA, 6));
  test("une sauvegarde sans schema arrive au schéma actuel", () => egal(migre(SAUVEGARDE_V51).e.schema, SCHEMA));
  test("rien n'est perdu : parcelles, badges, historique, succès, retraits…", () => {
    const { e, rapport } = migre(SAUVEGARDE_V51);
    egal(rapport.rejets, 0);
    profond(e.n, SAUVEGARDE_V51.n); egal(e.badges, 35); egal(e.heures, 5); egal(e.gratuites, 10); egal(e.ameliorees, 2);
    egal(e.eur, 1.08); egal(e.investi, 50); egal(e.retire, 20); egal(e.noel, true); egal(e.clics, 12);
    profond(e.historique, SAUVEGARDE_V51.historique); profond(e.succes, SAUVEGARDE_V51.succes);
    profond(e.jours, SAUVEGARDE_V51.jours); profond(e.pagesVues, SAUVEGARDE_V51.pagesVues);
  });
  test("les clés manquantes reçoivent leur valeur par défaut", () => {
    const { e } = migre(SAUVEGARDE_V51);
    for (const k of Object.keys(defauts)) if (!(k in e)) throw new Error("clé absente : " + k);
    egal(e.paysBoost, defauts.paysBoost); egal(e.srbEvents, 2); egal(e.srbDuree, 32); egal(e.srbMult, 50); egal(e.srbActif, false);
  });
  test("le rythme du loyer saisi est figé (loyerRythme)", () => {
    const { e } = migre(SAUVEGARDE_V51);
    proche(e.loyerRythme, calc.bilan(e).jour / 86400);
    if (!(e.loyerRythme > 0)) throw new Error("rythme nul");
  });
  test("un rythme déjà mémorisé n'est pas écrasé", () => egal(migre(Object.assign({}, SAUVEGARDE_V51, { loyerRythme: 0.00001 })).e.loyerRythme, 0.00001));
  test("sans loyer saisi, pas de rythme inventé", () => egal(migre(Object.assign({}, SAUVEGARDE_V51, { loyerDate: null, loyerActuel: 0 })).e.loyerRythme, null));
  test("migrer deux fois donne le même état (migration rejouable)", () => {
    const e = migre(SAUVEGARDE_V51).e, copie = JSON.parse(JSON.stringify(e));
    run("migrer")(e);
    profond(e, copie);
  });
  test("une sauvegarde d'un schéma plus récent n'est pas modifiée", () => {
    const e = run("migrer")(JSON.parse(JSON.stringify(Object.assign({}, defauts, { schema: 99, badges: 4 }))));
    egal(e.schema, 99); egal(e.badges, 4);
  });
  test("la langue et le menu restent ceux de l'appareil", () => {
    const { e } = migre(Object.assign({}, SAUVEGARDE_V51, { lang: "en", menu: false }), { lang: "fr", menu: true });
    egal(e.lang, "fr"); egal(e.menu, true);
  });
  test("valeurs invalides ignorées et comptées, sans pollution du prototype", () => {
    const sale = JSON.parse('{"n":{"commune":5},"badges":"abc","noel":"oui","__proto__":{"pollue":1},"inconnue":3,"schema":"x"}');
    const { e, rapport } = migre(sale);
    egal(e.badges, 0); egal(e.noel, false); egal(e.n.commune, 5); egal(e.schema, SCHEMA);
    egal(rapport.rejets, 3, "rejets");
    egal(({}).pollue, undefined); egal(e.inconnue, undefined);
  });
  test("une sauvegarde de la version actuelle (avec schema) s'importe à l'identique", () => {
    const e1 = migre(SAUVEGARDE_V51).e, e2 = migre(e1).e;
    const trie = o => JSON.stringify(o, (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v);   // l'ordre des clés ne compte pas
    egal(trie(e2), trie(e1));
  });
});
g("chargement depuis le stockage", () => {
  test("nouveau visiteur : état au schéma actuel", () => egal(charger().run("etat.schema"), 6));
  test("données d'avant le schéma dans le stockage : migrées au chargement, sans perte", () => {
    const s = charger(JSON.stringify(SAUVEGARDE_V51));
    egal(s.run("etat.schema"), 6); egal(s.run("etat.badges"), 35); egal(s.run("etat.n.commune"), 120); egal(s.run("etat.historique.length"), 2);
  });
  test("le schéma est écrit au premier sauver()", () => {
    const s = charger(JSON.stringify(SAUVEGARDE_V51));
    egal(JSON.parse(s.mem["ae-calc"]).schema, undefined, "avant");
    s.run("sauver()");
    egal(JSON.parse(s.mem["ae-calc"]).schema, 6, "après");
    egal(JSON.parse(s.mem["ae-calc"]).badges, 35);
  });
});

// ===== Pays du boost =====
// Tableaux fournis par l'auteur du site (statut « communautaire », sauf France et États-Unis) : [de, à, multiplicateur]
const ATTENDU_BOOST = {
  eu: [[1, 70, 20], [71, 100, 15], [101, 135, 10], [136, 170, 8], [171, 200, 7], [201, 250, 6], [251, 300, 5], [301, 350, 4], [351, 400, 3], [401, null, 2]],
  intl: [[1, 60, 20], [61, 100, 15], [101, 150, 10], [151, 180, 8], [181, 220, 7], [221, 250, 6], [251, 300, 5], [301, 350, 4], [351, 450, 3], [451, null, 2]],
  mx: [[1, 50, 20], [51, 85, 15], [86, 100, 12], [101, 140, 8], [141, 175, 7], [176, 225, 5], [226, 300, 4], [301, 400, 3], [401, null, 2]],
  asie: [[1, 50, 20], [51, 70, 15], [71, 105, 12], [106, 130, 8], [131, 150, 7], [151, 175, 6], [176, 200, 5], [201, 225, 4], [226, 300, 3], [301, null, 2]],
  br: [[1, 60, 20], [61, 75, 15], [76, 100, 12], [101, 120, 10], [121, 150, 8], [151, 200, 6], [201, 250, 5], [251, 300, 4], [301, 400, 3], [401, null, 2]],
  nord: [[1, 30, 15], [31, 50, 12], [51, 70, 8], [71, 105, 5], [106, 130, 4], [131, 150, 3], [151, null, 2]]
};
const PAYS_PAR_GROUPE = {
  eu: ["fr", "de", "nl", "es", "it"], intl: ["ca", "au", "gb", "ie", "nz", "za"], mx: ["mx"], asie: ["jp", "kr"], br: ["br"], nord: ["se", "fi", "no", "dk"], us: ["us"]
};
const TABLES = run("TABLES_BOOST"), PAYS = run("BOOST_PAYS");
const brut = t => t.map(p => [p[0], p[1], p[2]]);
g("tableaux de boost", () => {
  for (const [id, t] of Object.entries(TABLES)) {
    test("tableau « " + id + " » cohérent (commence à 1, contigu, dernier sans limite, multiplicateurs décroissants)", () => {
      egal(t[0][0], 1);
      t.forEach((p, i) => {
        if (i < t.length - 1) { if (p[1] === null || p[1] < p[0]) throw new Error("tranche " + (i + 1) + " invalide"); egal(t[i + 1][0], p[1] + 1, "contiguïté ligne " + (i + 2)); if (!(t[i + 1][2] < p[2])) throw new Error("multiplicateur non décroissant ligne " + (i + 2)); }
        else egal(p[1], null, "dernière ligne sans limite");
        if (p.length !== 4 || typeof p[3] !== "string") throw new Error("libellé de taille manquant ligne " + (i + 1));
      });
    });
  }
  for (const [id, attendu] of Object.entries(ATTENDU_BOOST)) test("tableau « " + id + " » conforme aux données fournies", () => profond(brut(TABLES[id]), attendu));
  test("groupe eu identique à PALIERS_BOOST_FR (même objet et mêmes valeurs)", () => { egal(TABLES.eu === run("PALIERS_BOOST_FR"), true); profond(TABLES.eu, run("PALIERS_BOOST_FR")); });
  test("groupe us identique à PALIERS_BOOST_US", () => { egal(TABLES.us === run("PALIERS_BOOST_US"), true); egal(TABLES.us.length, 12); egal(TABLES.us[0][2], 30); });
  test("les libellés de taille du groupe eu sont ceux d'origine", () => profond(TABLES.eu.map(p => p[3]), ["70 parcelles", "30 parcelles", "35 parcelles", "35 parcelles", "30 parcelles", "50 parcelles", "50 parcelles", "50 parcelles", "50 parcelles", "Illimité"]));
});
g("pays du boost", () => {
  test("20 pays, identifiants uniques", () => { egal(PAYS.length, 20); egal(new Set(PAYS.map(p => p.id)).size, 20); });
  test("chaque pays est dans un seul groupe, et les groupes sont ceux attendus", () => {
    for (const [gr, ids] of Object.entries(PAYS_PAR_GROUPE)) profond(PAYS.filter(p => p.groupe === gr).map(p => p.id), ids, "groupe " + gr);
    for (const p of PAYS) if (!(p.groupe in TABLES)) throw new Error("groupe inconnu pour " + p.id);
  });
  test("statut : vérifié pour la France et les États-Unis seulement, avec une date", () => {
    for (const p of PAYS) {
      const v = p.id === "fr" || p.id === "us";
      egal(p.statut, v ? "verifie" : "communaute", p.id);
      egal(!!p.verifie, v, "date " + p.id);
    }
  });
  test("chaque pays a un nom et un drapeau", () => { for (const p of PAYS) if (!p.nom || !p.drapeau) throw new Error(p.id); });
  test("la Corée du Sud porte une note (absente de la liste officielle)", () => egal(!!PAYS.find(p => p.id === "kr").note, true));
  // multiplicateur aux bornes, pour chaque pays, avec le tableau de son groupe
  for (const p of PAYS) {
    test("multiplicateur aux bornes : " + p.id, () => {
      const t = ATTENDU_BOOST[p.groupe] || brut(TABLES.us);
      for (const [de, a, m] of t) {
        egal(calc.multiplicateur(compte({ commune: de }, { paysBoost: p.id })), m, "début " + de);
        if (a !== null) egal(calc.multiplicateur(compte({ commune: a }, { paysBoost: p.id })), m, "fin " + a);
      }
    });
  }
  test("bornes citées : groupe 2 (60/61) et groupe 6 (30/31)", () => {
    egal(calc.multiplicateur(compte({ commune: 60 }, { paysBoost: "gb" })), 20); egal(calc.multiplicateur(compte({ commune: 61 }, { paysBoost: "gb" })), 15);
    egal(calc.multiplicateur(compte({ commune: 30 }, { paysBoost: "se" })), 15); egal(calc.multiplicateur(compte({ commune: 31 }, { paysBoost: "se" })), 12);
  });
  test("France = Allemagne = Pays-Bas…, mais pas = Royaume-Uni (65 parcelles : ×20 / ×15)", () => {
    for (const id of ["fr", "de", "nl", "es", "it"]) egal(calc.multiplicateur(compte({ commune: 65 }, { paysBoost: id })), 20);
    egal(calc.multiplicateur(compte({ commune: 65 }, { paysBoost: "gb" })), 15);
  });
  test("tous les calculs suivent le pays, sans toucher à la langue", () => {
    const fr = calc.bilan(compte({ commune: 65 }, { paysBoost: "fr" })), gb = calc.bilan(compte({ commune: 65 }, { paysBoost: "gb" }));
    egal(fr.m, 20); egal(gb.m, 15);
    if (!(fr.jour > gb.jour)) throw new Error("le revenu doit changer avec le pays");
    egal(calc.besoinParcelles(0.1, TAUX.commune, 0, 24, compte({}, { paysBoost: "fr" })).mMin, 20);
    const jp = calc.besoinParcelles(0.1, TAUX.commune, 0, 24, compte({}, { paysBoost: "jp" }));
    egal(jp.min, 88); egal(jp.mMin, 12);   // Japon : le ×20 (1–50) et le ×15 (51–70) ne suffisent pas, le ×12 (71–105) oui
  });
  test("un identifiant inconnu retombe sur le tableau du groupe eu (jamais sur la langue)", () => egal(calc.multiplicateur(compte({ commune: 65 }, { paysBoost: "zz" })), 20));
});
g("pays par défaut (navigator.language)", () => {
  const cas = [["es-ES", "es"], ["fr-FR", "fr"], ["en-GB", "gb"], ["en-AU", "au"], ["en-CA", "ca"], ["en-NZ", "nz"], ["en-ZA", "za"], ["en-IE", "ie"], ["en-US", "us"], ["pt-BR", "br"], ["ja-JP", "jp"], ["ko-KR", "kr"], ["es-MX", "mx"], ["de-DE", "de"], ["nl-NL", "nl"], ["it-IT", "it"], ["sv", "se"], ["sv-SE", "se"], ["fi", "fi"], ["nb", "no"], ["nb-NO", "no"], ["da", "dk"], ["da-DK", "dk"], ["fr", "fr"], ["en", "us"], ["fr-BE", "fr"], ["en-IN", "us"]];
  for (const [nav, id] of cas) test(nav + " → " + id, () => egal(calc.paysParDefaut(nav, "fr"), id));
  test("langue inconnue : on prend la langue du site", () => { egal(calc.paysParDefaut("zh-CN", "fr"), "fr"); egal(calc.paysParDefaut("zh-CN", "en"), "us"); egal(calc.paysParDefaut("", "en"), "us"); });
  test("nouveau visiteur : le pays vient du navigateur", () => { egal(charger(null, "es-ES").run("etat.paysBoost"), "es"); egal(charger(null, "en-GB").run("etat.paysBoost"), "gb"); });
  test("un choix enregistré n'est jamais remplacé", () => egal(charger(JSON.stringify({ n: { commune: 5 }, paysBoost: "jp", schema: 3 }), "es-ES").run("etat.paysBoost"), "jp"));
});
g("Mon tableau", () => {
  const ok = [{ de: 1, a: 10, m: 5 }, { de: 11, a: null, m: 2 }];
  const msgs = l => calc.validerTableauBoost(l).erreurs;
  test("un tableau valide est accepté", () => { egal(calc.validerTableauBoost(ok).ok, true); profond(calc.validerTableauBoost(ok).tableau, ok); });
  test("un seul palier sans limite est accepté", () => egal(calc.validerTableauBoost([{ de: 1, a: null, m: 3 }]).ok, true));
  test("les valeurs saisies sous forme de texte sont converties", () => profond(calc.validerTableauBoost([{ de: "1", a: "10", m: "5" }, { de: "11", a: null, m: "2.5" }]).tableau, [{ de: 1, a: 10, m: 5 }, { de: 11, a: null, m: 2.5 }]));
  const refuse = (nom, l, motif) => test("refusé : " + nom, () => { const r = calc.validerTableauBoost(l); egal(r.ok, false); if (!r.erreurs.length) throw new Error("pas de message"); if (motif && !r.erreurs.some(e => e.includes(motif))) throw new Error("message attendu « " + motif + " », obtenu " + JSON.stringify(r.erreurs)); egal(r.tableau.length, 0); });
  refuse("tableau vide", [], "au moins une ligne");
  refuse("pas un tableau", null);
  refuse("ne commence pas à 1", [{ de: 2, a: 10, m: 5 }, { de: 11, a: null, m: 2 }], "commencer à 1");
  refuse("trou entre deux tranches", [{ de: 1, a: 10, m: 5 }, { de: 12, a: null, m: 2 }], "doit être 11");
  refuse("chevauchement", [{ de: 1, a: 10, m: 5 }, { de: 10, a: null, m: 2 }], "doit être 11");
  refuse("dernier palier avec limite", [{ de: 1, a: 10, m: 5 }, { de: 11, a: 20, m: 2 }], "sans limite");
  refuse("palier sans limite au milieu", [{ de: 1, a: null, m: 5 }, { de: 11, a: null, m: 2 }], "dernière ligne");
  refuse("multiplicateurs égaux", [{ de: 1, a: 10, m: 5 }, { de: 11, a: null, m: 5 }], "inférieur");
  refuse("multiplicateurs croissants", [{ de: 1, a: 10, m: 2 }, { de: 11, a: null, m: 5 }], "inférieur");
  refuse("à plus petit que de", [{ de: 5, a: 3, m: 5 }, { de: 4, a: null, m: 2 }]);
  refuse("multiplicateur à 0 ou négatif", [{ de: 1, a: null, m: 0 }], "supérieur à 0");
  refuse("multiplicateur absurde", [{ de: 1, a: null, m: 5000 }], "maximum");
  refuse("champ vide ou texte", [{ de: NaN, a: null, m: 2 }], "« de »");
  refuse("nombre à virgule pour de", [{ de: 1.5, a: null, m: 2 }], "entier");
  refuse("trop de lignes", Array.from({ length: 31 }, (_, i) => ({ de: i + 1, a: i === 30 ? null : i + 1, m: 100 - i })), "Trop de lignes");
  test("les messages donnent le numéro de la ligne fautive", () => { if (!msgs([{ de: 1, a: 10, m: 5 }, { de: 12, a: null, m: 2 }]).some(e => e.includes("Ligne 2"))) throw new Error("ligne 2 attendue"); });
  test("« Mon tableau » pilote le multiplicateur et le calcul", () => {
    const e = compte({ commune: 15 }, { paysBoost: "perso", boostPerso: ok });
    egal(calc.multiplicateur(e), 2); egal(calc.multiplicateur(Object.assign({}, e, { n: { commune: 10, rare: 0, epique: 0, legendaire: 0 } })), 5);
    egal(calc.paliersActifs(e).length, 2);
  });
  test("« Mon tableau » vide : on retombe sur le multiplicateur manuel", () => egal(calc.multiplicateur(compte({ commune: 15 }, { paysBoost: "perso", boostPerso: [], mult: 7 })), 7));
  test("copier un pays dans Mon tableau donne un tableau valide", () => { for (const p of PAYS) egal(calc.validerTableauBoost(calc.lignesDepuisPaliers(TABLES[p.groupe])).ok, true, p.id); });
  // à l'import : même nettoyage strict que le reste
  const importe = d => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(Object.assign({ n: { commune: 5 } }, d))), { lang: "fr", menu: null }, { rejets: 0 });
  test("import : tableau valide gardé", () => { const e = importe({ paysBoost: "perso", boostPerso: ok }); egal(e.paysBoost, "perso"); profond(e.boostPerso, ok); });
  test("import : tableau invalide refusé (remplacé par la valeur par défaut)", () => {
    const rapport = { rejets: 0 }, e = run("etatDepuisSauvegarde")({ n: { commune: 5 }, boostPerso: [{ de: 1, a: 10, m: 5 }, { de: 12, a: null, m: 2 }] }, { lang: "fr", menu: null }, rapport);
    profond(e.boostPerso, []); egal(rapport.rejets, 1);
  });
  test("import : texte, HTML ou nombres absurdes refusés", () => {
    for (const mauvais of [[{ de: "<img src=x onerror=alert(1)>", a: null, m: 2 }], [{ de: 1, a: null, m: "2" }], [{ de: 1, a: null, m: 1e9 }], "texte", [null], [{ de: 1, a: null, m: 2, extra: "<b>" }].concat(Array(40).fill({ de: 1, a: null, m: 1 }))])
      profond(importe({ boostPerso: mauvais }).boostPerso, [], JSON.stringify(mauvais).slice(0, 40));
  });
  test("import : un tableau valide ne garde que de, a et m (aucun champ supplémentaire)", () => profond(importe({ boostPerso: [{ de: 1, a: null, m: 2, html: "<b>" }] }).boostPerso, [{ de: 1, a: null, m: 2 }]));
  test("import : pays inconnu refusé", () => egal(importe({ paysBoost: "<b>x</b>" }).paysBoost, run("DEFAUTS.paysBoost")));
  test("import : tous les pays et « perso » sont acceptés", () => { for (const id of PAYS.map(p => p.id).concat(["perso"])) egal(importe({ paysBoost: id }).paysBoost, id); });
});
g("migration du pays du boost", () => {
  const sansPays = Object.assign({}, SAUVEGARDE_V51);
  const importe = (d, courant) => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(d)), courant || { lang: "fr", menu: null }, { rejets: 0 });
  test("sauvegarde sans pays, en français : France", () => egal(importe(Object.assign({}, sansPays, { lang: "fr" })).paysBoost, "fr"));
  test("sauvegarde sans pays, en anglais : États-Unis (même si l'appareil est en français)", () => egal(importe(Object.assign({}, sansPays, { lang: "en" })).paysBoost, "us"));
  test("sauvegarde sans pays ni langue : France (langue par défaut du test : fr)", () => egal(importe(sansPays).paysBoost, "fr"));
  test("les résultats d'une sauvegarde sans pays ne changent pas", () => {
    const e = importe(Object.assign({}, sansPays, { lang: "fr" })), avant = compte(sansPays.n, { badges: 35, heures: 5, paysBoost: "fr" });
    egal(calc.multiplicateur(e), calc.multiplicateur(avant)); egal(calc.bilan(e).jour, calc.bilan(Object.assign({}, avant, { eur: 1.08 })).jour);
  });
  test("sauvegarde avec pays : pays gardé", () => egal(importe(Object.assign({}, sansPays, { lang: "en", paysBoost: "de" })).paysBoost, "de"));
  test("stockage d'avant le pays, appareil en anglais : États-Unis (pas la région du navigateur)", () => egal(charger(JSON.stringify(Object.assign({}, sansPays, { lang: "en" })), "es-ES").run("etat.paysBoost"), "us"));
  test("boostPerso par défaut : tableau vide", () => profond(importe(sansPays).boostPerso, []));
  test("la langue de l'appareil reste celle de l'appareil", () => egal(importe(Object.assign({}, sansPays, { lang: "en" }), { lang: "fr", menu: null }).lang, "fr"));
});

// ===== Version anglaise sans euros =====
const fr = () => charger(JSON.stringify({ lang: "fr" })), en = () => charger(JSON.stringify({ lang: "en" }));
g("EUROS_ACTIFS et menu", () => {
  test("EUROS_ACTIFS : vrai en français, faux en anglais (critère = la langue seule)", () => {
    egal(fr().run("EUROS_ACTIFS"), true); egal(en().run("EUROS_ACTIFS"), false);
    egal(charger(null, "fr-FR").run("EUROS_ACTIFS"), true); egal(charger(null, "en-US").run("EUROS_ACTIFS"), false);
    egal(charger(JSON.stringify({ lang: "en", paysBoost: "fr" })).run("EUROS_ACTIFS"), false, "pays France mais anglais");
    egal(charger(JSON.stringify({ lang: "fr", paysBoost: "us" })).run("EUROS_ACTIFS"), true, "pays États-Unis mais français");
  });
  test("en français, la liste des liens contient « euros » (12 pages)", () => { const l = fr().run("LIENS.map(l => l[0])"); egal(l.includes("euros"), true); egal(l.length, 12); });
  test("en anglais, la liste des liens ne contient pas « euros » (11 pages)", () => { const l = en().run("LIENS.map(l => l[0])"); egal(l.includes("euros"), false); egal(l.length, 11); egal(en().run("LIENS.some(l => l[1] === 'euros.html')"), false); });
  test("LIENS_TOUS garde toujours les 12 pages", () => egal(en().run("LIENS_TOUS.length"), 12));
  test("aucun titre de menu anglais ne contient € ou 💶", () => { for (const l of en().run("LIENS.map(l => l[2])")) if (/€|💶|euro/i.test(l)) throw new Error(l); });
  test("aucune traduction anglaise ne parle d'euros", () => { for (const v of run("Object.values(EN)")) if (/€|💶|euro/i.test(v)) throw new Error(v.slice(0, 80)); });
});
g("Curieux (pages visibles de la langue)", () => {
  const curieux = (s, pages) => { s.run("etat.pagesVues = " + JSON.stringify(pages)); return s.run('SUCCES.find(x => x.id === "curieux").test(contexteSucces())'); };
  for (const [nom, mk] of [["fr", fr], ["en", en]]) {
    test(nom + " : toutes les pages visibles → débloqué", () => { const s = mk(); egal(curieux(s, s.run("LIENS.map(l => l[0])")), true); });
    test(nom + " : une page visible manque → pas débloqué", () => { const s = mk(); egal(curieux(s, s.run("LIENS.map(l => l[0])").slice(1)), false); });
  }
  test("en anglais : se débloque sans la page Euros", () => egal(curieux(en(), ["stats", "revenus", "objectif", "achat", "evolution", "boost", "badges", "compte", "succes", "faq", "infos"]), true));
  test("en français : la page Euros est nécessaire", () => egal(curieux(fr(), ["stats", "revenus", "objectif", "achat", "evolution", "boost", "badges", "compte", "succes", "faq", "infos"]), false));
  test("la progression compte les pages visibles (11 en anglais, 12 en français)", () => {
    const e = en(); e.run("etat.pagesVues = ['stats','euros']"); profond(e.run('SUCCES.find(x => x.id === "curieux").progress(contexteSucces())'), [1, 11]);
    const f = fr(); f.run("etat.pagesVues = ['stats','euros']"); profond(f.run('SUCCES.find(x => x.id === "curieux").progress(contexteSucces())'), [2, 12]);
  });
  test("un succès déjà débloqué n'est jamais retiré (même en changeant de langue)", () => {
    const s = charger(JSON.stringify({ lang: "en", succes: { curieux: "2026-11-01T10:00:00.000Z" }, pagesVues: ["stats"], schema: 3 }));
    s.run("verifierSucces()"); egal(s.run("!!etat.succes.curieux"), true);
  });
});
g("succès d'argent : euros en français, dollars en anglais", () => {
  const test_ = (s, id) => s.run('SUCCES.find(x => x.id === "' + id + '").test(contexteSucces())');
  const avec = (mk, extra) => { const s = mk(); s.run("Object.assign(etat, " + JSON.stringify(extra) + ")"); return s; };
  // 3800 parcelles communes, 0 h de boost : 10,83 $ par mois = 9,85 € (taux 1,1)
  const compteMois = { n: { commune: 3800, rare: 0, epique: 0, legendaire: 0 }, heures: 0, auto: true, eur: 1.1 };
  test("Une pizza par mois : 10,83 $ = 9,85 € → non en français, oui en anglais (10 $)", () => { egal(test_(avec(fr, compteMois), "pizza"), false); egal(test_(avec(en, compteMois), "pizza"), true); });
  test("Une pizza par mois : 11,1 $ = 10,1 € → oui dans les deux langues", () => { const c = Object.assign({}, compteMois, { n: { commune: 3900, rare: 0, epique: 0, legendaire: 0 } }); egal(test_(avec(fr, c), "pizza"), true); egal(test_(avec(en, c), "pizza"), true); });
  test("Une pizza par mois : 9,4 $ → non dans les deux langues", () => { const c = Object.assign({}, compteMois, { n: { commune: 3300, rare: 0, epique: 0, legendaire: 0 } }); egal(test_(avec(fr, c), "pizza"), false); egal(test_(avec(en, c), "pizza"), false); });
  test("Une pizza par mois : en anglais le taux de change est ignoré", () => egal(test_(avec(en, Object.assign({}, compteMois, { eur: 5 })), "pizza"), true));
  const eurosSeulement = { investi: 20, retire: 50 }, dollarsSeulement = { investiUsd: 5, retireUsd: 30 };
  test("Premier retrait : en français lit retire (€), en anglais lit retireUsd ($)", () => {
    egal(test_(avec(fr, eurosSeulement), "premier-retrait"), true); egal(test_(avec(en, eurosSeulement), "premier-retrait"), false);
    egal(test_(avec(fr, dollarsSeulement), "premier-retrait"), false); egal(test_(avec(en, dollarsSeulement), "premier-retrait"), true);
  });
  test("Dans le vert : mêmes séparations", () => {
    egal(test_(avec(fr, eurosSeulement), "dans-le-vert"), true); egal(test_(avec(en, eurosSeulement), "dans-le-vert"), false);
    egal(test_(avec(fr, dollarsSeulement), "dans-le-vert"), false); egal(test_(avec(en, dollarsSeulement), "dans-le-vert"), true);
    egal(test_(avec(en, { investiUsd: 40, retireUsd: 30 }), "dans-le-vert"), false, "bénéfice négatif");
  });
  test("Rentable : plus de 20 de bénéfice, dans la monnaie de la langue", () => {
    egal(test_(avec(fr, eurosSeulement), "rentable"), true); egal(test_(avec(en, eurosSeulement), "rentable"), false);
    egal(test_(avec(en, dollarsSeulement), "rentable"), true); egal(test_(avec(fr, dollarsSeulement), "rentable"), false);
    egal(test_(avec(en, { investiUsd: 0, retireUsd: 20 }), "rentable"), true, "exactement 20 $");
    egal(test_(avec(en, { investiUsd: 5, retireUsd: 24 }), "rentable"), false, "19 $");
  });
  test("les montants en euros ne sont jamais lus comme des dollars (et inversement)", () => {
    const s = avec(en, { investi: 1000, retire: 5000 });
    egal(s.run("contexteSucces().ben"), 0); egal(s.run("contexteSucces().retire"), 0);
    const f = avec(fr, { investiUsd: 1000, retireUsd: 5000 });
    egal(f.run("contexteSucces().ben"), 0);
  });
  test("descriptions anglaises en dollars", () => { const d = en().run("SUCCES.filter(x => ['pizza','rentable'].includes(x.id)).map(x => x.desc)"); profond(d, ["Earn $10 per month.", "Have more than $20 in profit."]); });
  test("descriptions françaises inchangées (€)", () => profond(fr().run("SUCCES.filter(x => ['pizza','rentable'].includes(x.id)).map(x => x.desc)"), ["Gagner l’équivalent de 10 € par mois.", "Avoir plus de 20 € de bénéfice."]));
});
g("objectif : monnaie", () => {
  const e = { butMontant: 30, butDevise: "eur", butPeriode: "mois", eur: 1.1 };
  test("en français, 30 € par mois = 1,10 $ par jour", () => proche(calc.cibleParJour(compte({}, e), true), 1.1));
  test("en anglais, « eur » est traité comme « usd » : 30 par mois = 1 $ par jour", () => proche(calc.cibleParJour(compte({}, e), false), 1));
  test("la valeur enregistrée n'est pas réécrite", () => { const x = compte({}, e); calc.cibleParJour(x, false); egal(x.butDevise, "eur"); });
  test("par défaut, la langue décide (EUROS_ACTIFS)", () => { proche(en().calc.cibleParJour(compte({}, e)), 1); proche(fr().calc.cibleParJour(compte({}, e)), 1.1); });
  test("« usd » donne le même résultat dans les deux langues", () => { const u = compte({}, Object.assign({}, e, { butDevise: "usd" })); proche(calc.cibleParJour(u, true), 1); proche(calc.cibleParJour(u, false), 1); });
});
g("investiUsd / retireUsd : état, migration, langue", () => {
  const defauts = run("DEFAUTS"), importe = d => run("etatDepuisSauvegarde")(JSON.parse(JSON.stringify(Object.assign({ n: { commune: 5 } }, d))), { lang: "fr", menu: null }, { rejets: 0 });
  test("valeurs par défaut à 0", () => { egal(defauts.investiUsd, 0); egal(defauts.retireUsd, 0); });
  test("une sauvegarde v5.1 reçoit investiUsd et retireUsd à 0, sans toucher à investi, retire, eur", () => {
    const e = importe(SAUVEGARDE_V51); egal(e.investiUsd, 0); egal(e.retireUsd, 0); egal(e.investi, 50); egal(e.retire, 20); egal(e.eur, 1.08); egal(e.schema, 6);
  });
  test("les montants en dollars importés sont gardés, ceux en euros aussi, séparément", () => { const e = importe({ investi: 10, retire: 30, investiUsd: 7, retireUsd: 9 }); egal(e.investi, 10); egal(e.retire, 30); egal(e.investiUsd, 7); egal(e.retireUsd, 9); });
  test("même nettoyage que le reste : texte refusé, négatifs et absurdes bornés", () => {
    const rapport = { rejets: 0 }, e = run("etatDepuisSauvegarde")({ n: { commune: 5 }, investiUsd: "<b>x</b>", retireUsd: -5 }, { lang: "fr", menu: null }, rapport);
    egal(e.investiUsd, 0); egal(e.retireUsd, 0); egal(rapport.rejets, 1);
    egal(importe({ retireUsd: 1e12 }).retireUsd, 1e9);
  });
  test("migrer ajoute les deux clés à 0 sans écraser", () => { const e = run("migrer")({ n: { commune: 1 }, investiUsd: 12 }); egal(e.investiUsd, 12); egal(e.retireUsd, 0); });
  test("passer en anglais puis revenir en français ne convertit ni n'écrase rien", () => {
    const depart = { lang: "fr", investi: 50, retire: 20, eur: 1.2, investiUsd: 7, retireUsd: 3, butDevise: "eur", n: { commune: 5 }, schema: 3 };
    const s1 = charger(JSON.stringify(Object.assign({}, depart, { lang: "en" })));   // le même stockage, ouvert en anglais
    s1.run("sauver()");
    const stocke = JSON.parse(s1.mem["ae-calc"]);
    egal(stocke.investi, 50); egal(stocke.retire, 20); egal(stocke.eur, 1.2); egal(stocke.investiUsd, 7); egal(stocke.retireUsd, 3); egal(stocke.butDevise, "eur");
    const s2 = charger(s1.mem["ae-calc"].replace('"lang":"en"', '"lang":"fr"'));
    egal(s2.run("EUROS_ACTIFS"), true); egal(s2.run("etat.investi"), 50); egal(s2.run("etat.retire"), 20); egal(s2.run("etat.eur"), 1.2);
  });
});

// ===== Meilleur prochain achat et simulateur =====
const reel = (n, extra) => compte(n, Object.assign({ prix: 100 }, extra));
const ids = r => r.options.map(o => o.id);
const jourDirect = e => calc.jourMoyen(calc.loyerBase(e), calc.multiplicateur(e), e.heures, e);   // recalcul indépendant, sans passer par analyserAchats
g("achats : calcul du gain", () => {
  test("revenuJour = bilan().jour", () => { for (const e of [compte({ commune: 40, rare: 20 }, { badges: 12 }), compte({ commune: 300 }, { paysBoost: "us", srbActif: true, srbEvents: 2, srbDuree: 32 }), compte({})]) egal(calc.revenuJour(e), calc.bilan(e).jour); });
  test("gain d'une parcelle = revenu avec – revenu sans (recalcul indépendant)", () => {
    const e = reel({ commune: 40 }, { heures: 6 }), o = calc.analyserAchats(e, 100).options.find(x => x.id === "parcelle");
    const e2 = JSON.parse(JSON.stringify(e)); e2.n.commune += 1;
    egal(o.gainJour, jourDirect(e2) - jourDirect(e)); egal(o.cout, 100); egal(o.achat.quantite, 1);
  });
  test("gain d'un badge : le bonus de palier s'applique à tout le loyer", () => {
    const e = reel({ commune: 40 }, { heures: 6, badges: 10 }), o = calc.analyserAchats(e, 200).options.find(x => x.id === "badge");
    const e2 = JSON.parse(JSON.stringify(e)); e2.badges = 11;             // 10 badges (+5 %) → 11 badges (+10 %)
    egal(o.gainJour, jourDirect(e2) - jourDirect(e)); proche(o.gainJour / jourDirect(e), 1.10 / 1.05 - 1, "bonus ×1,05 → ×1,10 sur tout le loyer (≈ +4,76 %)");
  });
  test("amélioration Légendaire : gain par seconde = (taux légendaire – taux de la rareté) × (1 + bonus)", () => {
    const e = reel({ commune: 5, rare: 5 }, { badges: 31, heures: 0 }), a = calc.analyserAchats(e, 2500, { rareteUp: "rare" }).options.find(x => x.id === "amelioration");
    proche(a.gainSec, (TAUX.legendaire - TAUX.rare) * 1.15); proche(a.gainJour, a.gainSec * 86400 * (calc.multiplicateur(e) > 0 ? 1 : 1), "0 h de boost : gain/jour = gain/s × 86 400");
    egal(a.achat.quantite, 1); egal(a.cout, 2500);
  });
  test("amélioration : la rareté choisie change le gain", () => {
    const e = reel({ commune: 5, rare: 5, epique: 5 }, { heures: 0 }), g_ = r => calc.analyserAchats(e, 2500, { rareteUp: r }).options.find(x => x.id === "amelioration").gainJour;
    if (!(g_("commune") > g_("rare") && g_("rare") > g_("epique"))) throw new Error("commune > rare > épique attendu");
  });
  test("coût converti avec AB_USD_HAUT : remboursement = coût $ / gain par jour", () => {
    const o = calc.analyserAchats(reel({ commune: 100 }, { heures: 0, auto: false }), 100).options.find(x => x.id === "parcelle");
    proche(o.remboursementSec, 100 * run("AB_USD_HAUT") / o.gainJour * 86400);
  });
  test("gain par 100 AB = gain par jour / coût × 100", () => { for (const o of calc.analyserAchats(reel({ commune: 100 }, { auto: false }), 5000).options) if (!o.sansMetriques) proche(o.gainPar100, o.gainJour / o.cout * 100); });
  test("quantités : floor(budget / prix), coût réellement dépensé", () => {
    const p = calc.analyserAchats(reel({ commune: 40 }), 250).options.find(x => x.id === "parcelle"), b = calc.analyserAchats(reel({ commune: 40 }), 450).options.find(x => x.id === "badge");
    egal(p.achat.quantite, 2); egal(p.cout, 200); egal(b.achat.quantite, 2); egal(b.cout, 400);
  });
  test("le tableau du pays choisi est utilisé (Royaume-Uni : le palier change à 60/61)", () => {
    const o = e => calc.analyserAchats(e, 100).options.find(x => x.id === "parcelle");
    egal(o(reel({ commune: 60 }, { paysBoost: "gb", heures: 12 })).palier, true); egal(o(reel({ commune: 60 }, { paysBoost: "fr", heures: 12 })).palier, false);
  });
});
g("achats : classement sur 3 comptes d'exemple", () => {
  // Compte A : petit compte français, tout est achetable avec 2 500 AB
  const A = reel({ commune: 40 }, { heures: 6 });
  test("compte A (40 communes, 2 500 AB) : parcelles > badges > amélioration, palier impossible en dernier", () => {
    const r = calc.analyserAchats(A, 2500);
    profond(ids(r), ["parcelle", "badge", "amelioration", "palier"]); egal(r.meilleur.id, "parcelle");
    egal(r.options[3].possible, false, "palier : 31 parcelles = 3 100 AB > 2 500"); egal(r.options[3].manque, 600);
    const g100 = r.options.slice(0, 3).map(o => o.gainPar100); if (!(g100[0] > g100[1] && g100[1] > g100[2])) throw new Error("gains par 100 AB non décroissants : " + g100);
  });
  // Compte B : 70 communes en France, 12 h de boost : la 71e parcelle fait passer de ×20 à ×15
  const B = reel({ commune: 70 }, { heures: 12 });
  test("compte B : acheter une parcelle fait baisser le revenu (palier ×20 → ×15), signalé", () => {
    const r = calc.analyserAchats(B, 100), p = r.options.find(x => x.id === "parcelle"), d = r.options.find(x => x.id === "palier");
    egal(p.baisse, true); egal(p.palier, true); egal(p.mAvant, 20); egal(p.mApres, 15); if (!(p.gainJour < 0)) throw new Error("gain négatif attendu");
    egal(d.baisse, true); egal(d.k, 1); egal(r.meilleur, null, "aucun achat possible ne rapporte avec 100 AB");
    const e2 = JSON.parse(JSON.stringify(B)); e2.n.commune = 71; egal(p.gainJour, jourDirect(e2) - jourDirect(B));
  });
  test("compte B avec 200 AB : le badge devient le meilleur achat (les parcelles font toujours baisser le revenu)", () => {
    const r = calc.analyserAchats(B, 200); egal(r.meilleur.id, "badge"); egal(r.options.find(x => x.id === "parcelle").baisse, true);
  });
  test("compte B : une parcelle qui franchit un palier mais fait quand même monter le revenu est signalée sans baisse", () => {
    const C = reel({ commune: 70 }, { heures: 0 });      // sans boost, le multiplicateur ne compte pas : le revenu monte malgré le palier
    const p = calc.analyserAchats(C, 100).options.find(x => x.id === "parcelle"); egal(p.palier, true); egal(p.baisse, false); if (!(p.gainJour > 0)) throw new Error("gain positif attendu");
  });
  // Compte C : gros compte américain avec badges, 5 000 AB
  const Cc = reel({ commune: 300, rare: 100, epique: 50, legendaire: 10 }, { paysBoost: "us", badges: 31, heures: 8 });
  test("compte C (US, 31 badges, 9 000 AB) : classé par gain par 100 AB, chaque gain recalculé", () => {
    const r = calc.analyserAchats(Cc, 9000, { rarete: "rare", rareteUp: "epique" });
    const pos = r.options.filter(o => o.possible);
    for (let i = 1; i < pos.length; i++) if (!(pos[i - 1].gainPar100 >= pos[i].gainPar100)) throw new Error("classement non décroissant");
    for (const o of pos) { const e2 = calc.etatApresAchat(Cc, o.achat); egal(o.gainJour, jourDirect(e2) - jourDirect(Cc), o.id); }
    egal(pos.length, 4); egal(r.options.filter(o => !o.possible).length, 0); egal(r.meilleur, pos[0]);
  });
  test("compte C : les parcelles « rare » achetées sont bien des parcelles rares", () => egal(calc.analyserAchats(Cc, 9000, { rarete: "rare" }).options.find(x => x.id === "parcelle").achat.rarete, "rare"));
});
g("achats : cas limites", () => {
  test("0 parcelle : première parcelle possible, badge sans effet, amélioration et palier impossibles", () => {
    const r = calc.analyserAchats(reel({}), 5000), m = id => r.options.find(x => x.id === id);
    egal(m("parcelle").possible, true); if (!(m("parcelle").gainJour > 0)) throw new Error("une première parcelle doit rapporter");
    egal(m("badge").sansLoyer, true); egal(m("badge").gainJour, 0);
    egal(m("amelioration").possible, false); egal(m("amelioration").raison, "aucune"); egal(m("palier").possible, false); egal(m("palier").raison, "vide");
    egal(r.meilleur.id, "parcelle");
  });
  test("0 badge : le premier badge donne +5 %", () => {
    const e = reel({ commune: 100 }, { auto: false, heures: 0 }), b = calc.analyserAchats(e, 200).options.find(x => x.id === "badge");
    proche(b.gainJour / jourDirect(e), 0.05); egal(b.sansLoyer, false);
  });
  test("budget 0 : tout est impossible, rien n'est recommandé", () => { const r = calc.analyserAchats(reel({ commune: 40 }), 0); egal(r.meilleur, null); egal(r.options.every(o => !o.possible), true); });
  test("budget insuffisant : l'achat est chiffré mais impossible, avec ce qui manque", () => {
    const b = calc.analyserAchats(reel({ commune: 40 }), 100).options.find(x => x.id === "badge"); egal(b.possible, false); egal(b.manque, 100); egal(b.cout, 200); if (!(b.gainJour > 0)) throw new Error("gain chiffré attendu");
  });
  test("budget insuffisant pour tout : aucun meilleur achat", () => egal(calc.analyserAchats(reel({ commune: 40 }), 50).meilleur, null));
  test("prix d'une parcelle à 0 : parcelle et palier impossibles (raison « prix »), pas de division par zéro", () => {
    const r = calc.analyserAchats(reel({ commune: 40 }, { prix: 0 }), 1000), m = id => r.options.find(x => x.id === id);
    egal(m("parcelle").raison, "prix"); egal(m("palier").raison, "prix"); egal(m("parcelle").possible, false);
    for (const o of r.options) if (!Number.isFinite(o.gainJour) || Number.isNaN(o.gainPar100)) throw new Error("valeur non finie pour " + o.id);
  });
  test("multiplicateur manuel : pas de palier", () => egal(calc.analyserAchats(reel({ commune: 40 }, { auto: false }), 5000).options.find(x => x.id === "palier").raison, "manuel"));
  test("dernier palier de boost : pas de palier suivant", () => egal(calc.analyserAchats(reel({ commune: 500 }), 100000).options.find(x => x.id === "palier").raison, "aucun"));
  test("amélioration : plafonnée au nombre de parcelles de la rareté", () => {
    const a = calc.analyserAchats(reel({ commune: 2 }), 100000).options.find(x => x.id === "amelioration"); egal(a.achat.quantite, 2); egal(a.cout, 5000);
  });
  test("palier suivant : nombre de parcelles pour y entrer", () => {
    profond(calc.prochainPalier(reel({ commune: 40 })), { k: 31, mAvant: 20, mApres: 15 }); profond(calc.prochainPalier(reel({ commune: 70 })), { k: 1, mAvant: 20, mApres: 15 });
    profond(calc.prochainPalier(reel({ commune: 401 })), { raison: "aucun" });
  });
  test("options inconnues : valeurs par défaut sûres", () => { const r = calc.analyserAchats(reel({ commune: 5 }), "abc", { rarete: "<b>", rareteUp: "legendaire" }); egal(r.budget, 0); egal(r.options.length, 4); });
  test("un état sans clés optionnelles ne casse pas le calcul", () => { const r = calc.analyserAchats({ n: { commune: 3 } }, 100); egal(r.options.length, 4); });
});
g("simulateur", () => {
  test("la simulation ne modifie pas l'état réel (copie profonde)", () => {
    const e = reel({ commune: 120, rare: 30 }, { badges: 35, heures: 5, paysBoost: "gb", historique: [{ d: "2026-10-01T08:00:00.000Z", n: 100, m: 20 }], succes: { "premier-pas": "2026-10-01T08:00:00.000Z" } }), avant = JSON.stringify(e);
    const sim = calc.copieSimulation(e);
    sim.n.commune = 999; sim.n.legendaire = 50; sim.badges = 500; sim.heures = 24; sim.paysBoost = "jp"; sim.historique.push({ d: "x", n: 1, m: 1 }); sim.succes.fou = "x";
    calc.comparerSimulation(e, sim); calc.analyserAchats(e, 5000); calc.analyserAchats(sim, 5000);
    egal(JSON.stringify(e), avant);
  });
  test("analyserAchats et comparerSimulation ne modifient jamais l'état reçu", () => {
    const e = reel({ commune: 70, rare: 5 }, { badges: 10, heures: 12 }), avant = JSON.stringify(e);
    calc.analyserAchats(e, 2500, { rarete: "rare", rareteUp: "rare" }); calc.comparerSimulation(e, e); calc.etatApresAchat(e, { type: "badge", quantite: 5 });
    egal(JSON.stringify(e), avant);
  });
  test("simulation identique à l'état réel : écarts nuls", () => {
    const e = reel({ commune: 120, rare: 30 }, { badges: 35, heures: 5 }), c = calc.comparerSimulation(e, calc.copieSimulation(e));
    egal(c.ecartJour, 0); egal(c.ecartPct, 0); profond(c.actuel, c.simule);
  });
  test("simulation : parcelles, badges, heures et pays modifiés changent le résultat (recalcul indépendant)", () => {
    const e = reel({ commune: 65 }, { badges: 0, heures: 6, paysBoost: "fr" }), sim = calc.copieSimulation(e);
    sim.n.commune = 100; sim.badges = 31; sim.heures = 10; sim.paysBoost = "gb";
    const c = calc.comparerSimulation(e, sim);
    egal(c.actuel.n, 65); egal(c.simule.n, 100); egal(c.actuel.m, 20); egal(c.simule.m, 15, "100 parcelles au Royaume-Uni : ×15");
    egal(c.simule.jour, jourDirect(sim)); egal(c.actuel.jour, jourDirect(e)); egal(c.ecartJour, jourDirect(sim) - jourDirect(e));
    proche(c.ecartPct, (jourDirect(sim) / jourDirect(e) - 1) * 100); proche(c.simule.mois, c.simule.jour * 30); proche(c.simule.an, c.simule.jour * 365);
  });
  test("revenu réel nul : l'écart en % n'est pas défini (pas de division par zéro)", () => { const c = calc.comparerSimulation(compte({}), reel({ commune: 10 })); egal(c.ecartPct, null); if (!(c.ecartJour > 0)) throw new Error("écart positif attendu"); });
  test("la simulation utilise le tableau de boost du pays simulé, pas celui du pays réel", () => {
    const e = reel({ commune: 65 }, { heures: 6, paysBoost: "fr" }), sim = calc.copieSimulation(e); sim.paysBoost = "se";
    egal(calc.comparerSimulation(e, sim).actuel.m, 20); egal(calc.comparerSimulation(e, sim).simule.m, 2 + 6, "65 parcelles en Scandinavie : ×8");
  });
});

require("./bord.js")({ g, test, egal, proche, charger, compte, calc });
require("./donnees.js")({ g, test, egal, proche, profond, charger, compte, calc, run });
require("./etape9.js")({ g, test, egal, proche, profond, charger, compte, calc, run, lire });
require("./etape10.js")({ g, test, egal, proche, profond, charger, compte, calc, run, lire });
require("./etape11.js")({ g, test, egal, proche, profond, charger, compte, calc, run, lire });
require("./etape8.js")({ g, test, egal, proche, profond, charger, compte, calc, run });

Promise.all(attente).then(() => {
  console.log((nbKo ? "✗ " : "✓ ") + nbOk + " test(s) réussi(s)" + (nbKo ? ", " + nbKo + " en échec" : ""));
  process.exit(nbKo ? 1 : 0);
});
