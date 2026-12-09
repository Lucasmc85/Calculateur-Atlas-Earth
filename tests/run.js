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
function test(nom, fn) {
  try { fn(); nbOk++; }
  catch (e) { nbKo++; console.log("  ✗ [" + groupe + "] " + nom + "\n      " + e.message); }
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
function charger(stockage) {
  const mem = { "ae-calc": stockage === undefined ? null : stockage };
  const ctx = vm.createContext({
    localStorage: { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } },
    navigator: { language: "fr" },
    module: { exports: {} },
    setTimeout: () => 0, clearTimeout: () => {},   // la vérification des succès (succes.js) n'est pas lancée ici
    mem
  });
  const run = (code, nom) => vm.runInContext(code, ctx, { filename: nom });
  for (const f of ["js/langue.js", "js/data.js", "js/succes.js", "js/calcul.js"]) run(lire(f), f);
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

  test("le schéma actuel est 1 (à monter à chaque nouvelle migration)", () => egal(SCHEMA, 1));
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
    profond(e2, e1);
  });
});
g("chargement depuis le stockage", () => {
  test("nouveau visiteur : état au schéma actuel", () => egal(charger().run("etat.schema"), 1));
  test("données d'avant le schéma dans le stockage : migrées au chargement, sans perte", () => {
    const s = charger(JSON.stringify(SAUVEGARDE_V51));
    egal(s.run("etat.schema"), 1); egal(s.run("etat.badges"), 35); egal(s.run("etat.n.commune"), 120); egal(s.run("etat.historique.length"), 2);
  });
  test("le schéma est écrit au premier sauver()", () => {
    const s = charger(JSON.stringify(SAUVEGARDE_V51));
    egal(JSON.parse(s.mem["ae-calc"]).schema, undefined, "avant");
    s.run("sauver()");
    egal(JSON.parse(s.mem["ae-calc"]).schema, 1, "après");
    egal(JSON.parse(s.mem["ae-calc"]).badges, 35);
  });
});

console.log((nbKo ? "✗ " : "✓ ") + nbOk + " test(s) réussi(s)" + (nbKo ? ", " + nbKo + " en échec" : ""));
process.exit(nbKo ? 1 : 0);
