// ===== État du site, sauvegardé dans le navigateur =====
const CLE_STOCKAGE = "ae-calc";
const MAX_POINTS = 500;
// Valeurs par défaut : les effets visuels (fond animé, curseur) sont désactivés pour les nouveaux visiteurs
const DEFAUTS = { n: { commune: 0, rare: 0, epique: 0, legendaire: 0 }, badges: 0, mult: 1, heures: 3, auto: true, prix: 100, gratuites: 0, badgesGratuits: 0, ameliorees: 0, eur: 1.11, menu: null, lang: LANG,
  investi: 0, retire: 0, investiUsd: 0, retireUsd: 0, curseur: false, noel: false, argent: false, paysBoost: paysParDefaut(navigator.language, LANG), boostPerso: [], butMontant: 1, butDevise: "usd", butPeriode: "jour",
  loyerActuel: 0, loyerDate: null, loyerRythme: null, objectif: 5, succes: {}, pagesVues: [], jours: [], nbSauvegardes: 0, clics: 0, butChanges: 0, nuit: false,
  historique: [], srbActif: false, srbEvents: 2, srbDuree: 32, srbHeures: 6, srbMult: 50,
  derniereSauvegarde: null, rappelFerme: null, eurDate: null,   // dernière sauvegarde JSON, rappel fermé le…, date du taux EUR/USD récupéré
  changementsLangue: 0, drapeaux: {},   // nombre de changements de langue ; drapeaux des succès à date (noel = ouvert un 25 décembre, bilan = image générée)
  versionDonnees: "",   // version des données du jeu vue à la dernière visite (VERSION_DONNEES) ; vide = jamais mémorisée
  theme: "auto", noelPropose: 0, rappelRetrait: false, rappelFait: "",   // thème (auto / clair / sombre), année où le bandeau Noël a reçu une réponse, rappel de retrait activé, signature de l’objectif déjà notifié
  schema: 0 };   // schema : version du format des données (0 = jamais migré) ; migrer() le fait monter jusqu’à SCHEMA_ACTUEL
const cloner = o => JSON.parse(JSON.stringify(o));

// Validation : on ne garde que les clés connues, avec des valeurs du bon type et dans des bornes raisonnables.
// Tout le reste est ignoré (y compris __proto__, du texte HTML, des nombres absurdes…).
const nombreBorne = (v, min, max, entier) => {
  if (typeof v === "boolean" || v === null || v === "" || (typeof v === "object")) return undefined;
  const x = Number(v);
  if (!Number.isFinite(x)) return undefined;
  return Math.min(max, Math.max(min, entier ? Math.floor(x) : x));
};
const dateIso = v => {
  if (typeof v !== "string" || v.length > 40) return undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};
const booleen = v => typeof v === "boolean" ? v : undefined;
const choix = liste => v => liste.includes(v) ? v : undefined;
const VALIDATEURS = {
  n: v => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
    const r = {};
    for (const k of ["commune", "rare", "epique", "legendaire"]) {
      const x = Object.prototype.hasOwnProperty.call(v, k) ? nombreBorne(v[k], 0, 1e7, true) : 0;
      r[k] = x === undefined ? 0 : x;
    }
    return r;
  },
  badges: v => nombreBorne(v, 0, 10000, true), mult: v => nombreBorne(v, 0, 1000), heures: v => nombreBorne(v, 0, 24), auto: booleen,
  prix: v => nombreBorne(v, 0, 1e6), gratuites: v => nombreBorne(v, 0, 1e7, true), badgesGratuits: v => nombreBorne(v, 0, 10000, true), ameliorees: v => nombreBorne(v, 0, 1e7, true),
  eur: v => nombreBorne(v, 0.01, 1000), menu: v => (v === null || typeof v === "boolean") ? v : undefined, lang: choix(["fr", "en"]),
  investi: v => nombreBorne(v, 0, 1e9), retire: v => nombreBorne(v, 0, 1e9), investiUsd: v => nombreBorne(v, 0, 1e9), retireUsd: v => nombreBorne(v, 0, 1e9), curseur: booleen, noel: booleen, argent: booleen, paysBoost: choix(IDS_PAYS.concat([ID_PERSO])),
  boostPerso: v => {      // « Mon tableau » : seulement un tableau entièrement valide (sinon refusé, et remplacé par la valeur par défaut)
    if (!Array.isArray(v)) return undefined;
    if (!v.length) return [];
    if (v.length > MAX_LIGNES_BOOST) return undefined;
    const lignes = [];
    for (const l of v) {
      if (!l || typeof l !== "object" || Array.isArray(l)) return undefined;
      lignes.push({ de: typeof l.de === "number" ? l.de : NaN, a: l.a === null ? null : (typeof l.a === "number" ? l.a : NaN), m: typeof l.m === "number" ? l.m : NaN });
    }
    const r = validerTableauBoost(lignes);
    return r.ok ? r.tableau : undefined;
  },
  butMontant: v => nombreBorne(v, 0, 1e9), butDevise: choix(["usd", "eur"]), butPeriode: choix(["jour", "semaine", "mois", "an"]),
  loyerActuel: v => nombreBorne(v, 0, 1e9), loyerDate: v => v === null ? null : dateIso(v), loyerRythme: v => v === null ? null : nombreBorne(v, 0, 1),
  objectif: v => nombreBorne(v, 0, 1e9),
  succes: v => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
    const ids = new Set(SUCCES.map(x => x.id)), r = {};
    for (const id of Object.keys(v)) { if (!ids.has(id)) continue; const d = dateIso(v[id]); if (d) r[id] = d; }
    return r;
  },
  pagesVues: v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && /^[a-z]{2,20}$/.test(x)))].slice(0, 30) : undefined,
  jours: v => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)))].sort().slice(-60) : undefined,
  nbSauvegardes: v => nombreBorne(v, 0, 1e9, true), clics: v => nombreBorne(v, 0, 1e9, true), butChanges: v => nombreBorne(v, 0, 1e9, true), nuit: booleen,
  historique: v => {
    if (!Array.isArray(v)) return undefined;
    const r = [];
    for (const p of v) {
      if (!p || typeof p !== "object") continue;
      const d = dateIso(p.d), n = nombreBorne(p.n, 0, 1e7, true), m = nombreBorne(p.m, 0, 1e9);
      if (d !== undefined && n !== undefined && m !== undefined) r.push({ d, n, m });
    }
    return r.slice(-MAX_POINTS);
  },
  schema: v => nombreBorne(v, 0, 1000, true),
  derniereSauvegarde: v => v === null ? null : dateIso(v), rappelFerme: v => v === null ? null : dateIso(v),
  eurDate: v => v === null ? null : (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined),
  changementsLangue: v => nombreBorne(v, 0, 1e6, true),
  drapeaux: v => { if (!v || typeof v !== "object" || Array.isArray(v)) return undefined; const r = {}; for (const k of ["noel", "bilan"]) if (Object.prototype.hasOwnProperty.call(v, k) && v[k] === true) r[k] = true; return r; },
  versionDonnees: v => typeof v === "string" && /^[0-9A-Za-z._-]{0,40}$/.test(v) ? v : undefined,
  theme: choix(["auto", "clair", "sombre"]), noelPropose: v => nombreBorne(v, 0, 9999, true), rappelRetrait: booleen, rappelFait: v => typeof v === "string" && v.length <= 80 ? v : undefined,
  srbActif: booleen, srbEvents: v => nombreBorne(v, 0, 100), srbDuree: v => nombreBorne(v, 0, 720), srbHeures: v => nombreBorne(v, 0, 24), srbMult: v => nombreBorne(v, 0, 1000)
};
function nettoyerEtat(brut, rapport) {
  const sortie = {};
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return sortie;
  for (const k of Object.keys(VALIDATEURS)) {
    if (!Object.prototype.hasOwnProperty.call(brut, k)) continue;
    const v = VALIDATEURS[k](brut[k]);
    if (v === undefined) { if (rapport) rapport.rejets++; continue; }
    sortie[k] = v;
  }
  return sortie;
}
function lireStockage(rapport) {
  try { const t = localStorage.getItem(CLE_STOCKAGE); return t ? nettoyerEtat(JSON.parse(t), rapport) : {}; } catch (e) { return {}; }
}

// ===== Versions du format des données =====
// SCHEMA_ACTUEL = numéro du format écrit par ce site. Pour changer le format d’une clé, ou en ajouter une qui demande
// un calcul : monte SCHEMA_ACTUEL de 1 et ajoute l’entrée MIGRATIONS[N] (elle convertit un état du schéma N-1 vers N).
// Chaque migration doit pouvoir être rejouée sans dégât (un ancien onglet peut réécrire des données sans schéma).
const SCHEMA_ACTUEL = 6;
const MIGRATIONS = {
  // 1 : sauvegardes d’avant le schéma (v5.1 et v5.2). Les clés manquantes sont déjà ajoutées par migrer() ;
  //     ici, on fige le rythme de revenu d’un loyer saisi sans rythme mémorisé (page Mon compte).
  1: e => {
    if (e.loyerDate && (e.loyerRythme === null || e.loyerRythme === undefined)) e.loyerRythme = bilan(e).jour / 86400;
  },
  // 2 : pays du boost (v5.3). Avant, le tableau dépendait de la langue : une sauvegarde sans réglage garde donc son
  //     ancien tableau (France si elle était en français, États-Unis si elle était en anglais), pour que ses résultats ne changent pas.
  //     Un nouveau visiteur (aucune donnée) reçoit le pays déduit de son navigateur (valeur par défaut). boostPerso = [] par défaut.
  2: (e, presentes) => {
    if (presentes.size > 0 && !presentes.has("paysBoost")) e.paysBoost = e.lang === "en" ? "us" : "fr";
  },
  // 3 : montants réels en dollars (investiUsd, retireUsd) pour la version anglaise, séparés de investi et retire (en euros,
  //     version française) pour que les montants saisis en euros ne soient jamais lus comme des dollars. Ajoutées à 0 par migrer().
  3: () => {},
  // 4 : rappel de sauvegarde (v5.3.5). Une sauvegarde d'avant avec des données ne connaît pas sa dernière sauvegarde : l'horloge du rappel démarre à la migration (pas de rappel immédiat).
  4: (e, presentes) => { if (presentes.size > 0 && !presentes.has("derniereSauvegarde")) e.derniereSauvegarde = new Date().toISOString(); },
  // 5 : détecteur de changement de données (v5.5). Une sauvegarde d’avant n’a pas de version des données mémorisée : on part de la version courante (pas de bandeau à la mise à jour du site).
  5: (e, presentes) => { if (presentes.size > 0 && !presentes.has("versionDonnees")) e.versionDonnees = VERSION_DONNEES; },
  // 6 : succès à compteur ou à drapeau (v5.6). Un état d’avant n’a ni changements de langue ni drapeaux : on part de 0 et de {} (migrer() ajoute déjà les valeurs par défaut ; on garantit ici les types).
  6: e => { if (!Number.isFinite(+e.changementsLangue)) e.changementsLangue = 0; if (!e.drapeaux || typeof e.drapeaux !== "object" || Array.isArray(e.drapeaux)) e.drapeaux = {}; }
};
// Amène l’état e au schéma actuel : ajoute les clés manquantes (valeurs par défaut), puis rejoue les migrations dans l’ordre.
// « presentes » = clés réellement présentes dans les données d’origine, avant l’ajout des valeurs par défaut
// (les migrations s’en servent pour savoir si un réglage existait déjà).
function migrer(e, presentes = new Set(Object.keys(e))) {
  presentes = new Set(presentes);
  for (const k of Object.keys(DEFAUTS))
    if (!Object.prototype.hasOwnProperty.call(e, k)) e[k] = cloner(DEFAUTS[k]);
  let v = Number.isInteger(e.schema) && e.schema > 0 ? e.schema : 0;
  if (v > SCHEMA_ACTUEL) return e;       // sauvegarde d’une version plus récente du site : on n’y touche pas
  while (v < SCHEMA_ACTUEL) { v++; if (MIGRATIONS[v]) MIGRATIONS[v](e, presentes); }
  e.schema = v;
  return e;
}
// Construit l’état à partir d’une sauvegarde importée : valeurs valides seulement, défauts pour le reste, puis migration.
// La langue et le menu restent ceux de cet appareil (courant).
function etatDepuisSauvegarde(donnees, courant, rapport) {
  const neuf = migrer(nettoyerEtat(donnees, rapport));   // migrer() ajoute les défauts ; la langue de la sauvegarde sert à retrouver son ancien tableau de boost
  neuf.lang = courant.lang; neuf.menu = courant.menu;
  for (const k of ["theme", "rappelRetrait", "rappelFait"]) if (courant[k] !== undefined) neuf[k] = courant[k];   // réglages propres à l’appareil (thème, permission de notification)
  return neuf;
}

let etat = cloner(DEFAUTS);
const stockeAuDemarrage = lireStockage();
Object.assign(etat, stockeAuDemarrage);
let instantane = cloner(etat);   // dernier état connu du stockage : sert à repérer ce que CET onglet a modifié
migrer(etat, Object.keys(stockeAuDemarrage));                    // passe l’état au schéma actuel ; la différence avec « instantane » est écrite au prochain sauver()

// Plusieurs onglets : on ne réécrit que les clés modifiées par cet onglet, sur la version la plus récente du stockage
const memeValeur = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function fusionnerListe(base, moi, stocke, cle) {
  const kb = new Set(base.map(cle)), km = new Set(moi.map(cle));
  const retires = new Set([...kb].filter(k => !km.has(k)));
  const res = stocke.filter(x => !retires.has(cle(x))), deja = new Set(res.map(cle));
  for (const x of moi) if (!kb.has(cle(x)) && !deja.has(cle(x))) { res.push(x); deja.add(cle(x)); }
  return res;
}
function fusionner(base, moi, stocke) {
  const res = cloner(stocke);
  for (const k of Object.keys(DEFAUTS)) {
    if (memeValeur(moi[k], base[k])) continue;                       // non modifié par cet onglet
    if (k === "n" || k === "succes" || k === "drapeaux") {
      for (const sk of new Set([...Object.keys(moi[k] || {}), ...Object.keys(base[k] || {})]))
        if (!memeValeur(moi[k][sk], base[k][sk])) { if (moi[k][sk] === undefined) delete res[k][sk]; else res[k][sk] = moi[k][sk]; }
    } else if (k === "historique") {
      res[k] = fusionnerListe(base[k], moi[k], res[k], p => p.d).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0);
      while (res[k].length > MAX_POINTS) res[k].splice(1, 1);
    } else if (k === "jours") res[k] = fusionnerListe(base[k], moi[k], res[k], x => x).sort().slice(-60);
    else if (k === "pagesVues") res[k] = fusionnerListe(base[k], moi[k], res[k], x => x);
    else res[k] = moi[k];
  }
  return res;
}
function sauver() {
  try {
    const stocke = Object.assign(cloner(DEFAUTS), lireStockage());
    const fusion = fusionner(instantane, etat, stocke);
    const texte = JSON.stringify(fusion);
    if (localStorage.getItem(CLE_STOCKAGE) !== texte) localStorage.setItem(CLE_STOCKAGE, texte);
    Object.assign(etat, fusion);          // on garde aussi ce que les autres onglets ont modifié
    instantane = cloner(fusion);
  } catch (e) {}
  if (typeof planifierVerif === "function") planifierVerif();
}
// Récupère les modifications faites dans d'autres onglets (sans écrire), en gardant les nôtres
function synchroniser() {
  try {
    const stocke = Object.assign(cloner(DEFAUTS), lireStockage());
    Object.assign(etat, fusionner(instantane, etat, stocke));
    instantane = cloner(stocke);
  } catch (e) {}
}

// ===== FIN DE L’ÉTAT (tests/run.js charge app.js jusqu’à cette ligne ; ne rien mettre d’avant qui touche au DOM) =====

// ===== Petites fonctions utiles =====
const $ = s => document.querySelector(s);

// Convertit une valeur en nombre sûr : à utiliser avant d'insérer une valeur dans du HTML
const num = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const valeurChamp = v => (+v === 0 ? "" : String(v));               // champ vide (placeholder « 0 ») quand la valeur est 0
function initChamp(el) { el.placeholder = "0"; el.addEventListener("focus", () => el.select()); }
// Pays du boost : réglage indépendant de la langue (les tableaux et paliersActifs() sont dans data.js et calcul.js)
// Nom affiché avec son drapeau (pied de page, titre du tableau) ; textes de data.js ou tr(), jamais saisis par l’utilisateur
function nomPays() {
  const p = paysParId(etat.paysBoost);
  return etat.paysBoost === ID_PERSO ? "✏️ " + tr("Mon tableau") : (p ? p.drapeau + " " + p.nom : "");
}
// Remplit le sélecteur : les 20 pays (triés par nom) puis « Mon tableau »
function optionsPays() {
  return BOOST_PAYS.slice().sort((a, b) => a.nom.localeCompare(b.nom, loc()))
    .map(p => "<option value='" + p.id + "'>" + p.drapeau + " " + p.nom + "</option>").join("") +
    "<option value='" + ID_PERSO + "'>✏️ " + tr("Mon tableau") + "</option>";
}
function lierPays(apres) {
  const el = $("#paysBoost");
  if (!el) return;
  el.innerHTML = optionsPays();
  el.value = etat.paysBoost;
  el.addEventListener("change", () => {
    const v = el.value;
    if (v !== ID_PERSO && !IDS_PAYS.includes(v)) return;
    if (v === ID_PERSO && !etat.boostPerso.length) {        // première fois : on part du tableau du pays précédent
      const depart = paliersActifs();
      etat.boostPerso = lignesDepuisPaliers(depart.length ? depart : TABLES_BOOST.eu);
    }
    etat.paysBoost = v; sauver(); majPied(); apres();
  });
}

function fmt(v) {                         // au moins 2 décimales ; 0 s'affiche « 0,00 » ; valable aussi pour les négatifs
  const a = Math.abs(v), d = a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : a >= 1e-4 ? 8 : 11;
  return (Number.isFinite(a) && a > 0 ? v : 0).toLocaleString(loc(), { minimumFractionDigits: 2, maximumFractionDigits: d });
}
const devise = (v, s) => LANG === "en" ? (v < 0 ? "−" : "") + s + fmt(Math.abs(v)) : fmt(v) + " " + s;
const usd = v => devise(v, "$");
const dollarTxt = x => LANG === "en" ? "$" + x : x + " $";   // pour les nombres déjà formatés
const eur = v => devise(v, "€");

// Les formules (nbParcelles, bonusBadges, multiplicateur, loyerBase, parJour, jourMoyen…) sont dans js/calcul.js

// Construit un tableau HTML. "choisi" = numéro de la ligne à surligner
function tableau(entetes, lignes, choisi) {
  let html = "<div class='defile'><table><tr>" + entetes.map(e => "<th>" + e + "</th>").join("") + "</tr>";
  lignes.forEach((l, i) => {
    html += "<tr" + (i === choisi ? " class='choisi'" : "") + ">" + l.map(c => "<td>" + c + "</td>").join("") + "</tr>";
  });
  return html + "</table></div>";
}

// Relie un champ <input id=...> à etat[cle]
function lierChamp(id, cle, apres) {
  const el = $("#" + id);
  initChamp(el);
  el.value = valeurChamp(etat[cle]);
  el.addEventListener("input", () => { etat[cle] = Math.max(0, +el.value || 0); sauver(); apres(); });
}
function lierHeures(apres) {
  const el = $("#heures");
  el.value = etat.heures; $("#hv").textContent = etat.heures;
  el.addEventListener("input", () => { etat.heures = +el.value; $("#hv").textContent = el.value; sauver(); apres(); });
}

// Cases de l’échelle de comparaison : tous les 4 h, plus la valeur choisie
function etapesBoost(h) {
  const l = [0, 4, 8, 12, 16, 20, 24];
  if (!l.includes(h)) l.push(h);
  return l.sort((x, y) => x - y);
}

// Case « calcul automatique du multiplicateur »
function lierAuto(apres) {
  const el = $("#auto");
  el.checked = etat.auto;
  const maj = () => { const m = $("#mult"); if (m) m.disabled = etat.auto; };
  maj();
  el.addEventListener("change", () => { etat.auto = el.checked; sauver(); maj(); apres(); });
}

// ===== Page : Mes stats =====
function initStats() {
  const resume = () => {
    const base = loyerBase(), m = multiplicateur();
    $("#resume").innerHTML = "<div class='grille'>" +
      tr("<div><div class='gris'>🌍 Parcelles</div><div class='gros'>") + nbParcelles() + "</div></div>" +
      tr("<div><div class='gris'>🏅 Bonus badges</div><div class='gros'>+") + Math.round(bonusBadges(+etat.badges || 0) * 100) + " %</div></div>" +
      tr("<div><div class='gris'>🚀 Multiplicateur utilisé</div><div class='gros'>×") + fmt(m) + "</div></div>" +
      tr("<div><div class='gris'>💰 Par jour (") + num(etat.heures) + tr(" h de boost") + (etat.srbActif ? " + SRB" : "") + ")</div><div class='gros'>" + usd(jourMoyen(base, m, etat.heures)) + "</div></div></div>";
  };
  for (const k in TAUX) {
    const el = $("#n-" + k);
    initChamp(el);
    el.value = valeurChamp(etat.n[k]);
    el.addEventListener("input", () => { etat.n[k] = Math.max(0, +el.value || 0); sauver(); resume(); planifierPoint(); });
  }
  lierChamp("badges", "badges", () => { resume(); planifierPoint(); });
  lierChamp("mult", "mult", resume);
  lierAuto(resume);
  lierPays(resume);
  lierHeures(resume);
  initBord();
  initPartage();
  enregistrerPoint();
  resume();
}

// ===== Page : Revenus =====
function initRevenus() {
  const afficher = () => {
    const base = loyerBase(), m = multiplicateur(), h = num(etat.heures);
    const jour = jourMoyen(base, m, h), moy = jour / 86400;
    $("#t-base").innerHTML = tableau(["", tr("Par seconde"), tr("Par minute"), tr("Par heure")], [
      [tr("Sans boost"), usd(base), usd(base * 60), usd(base * 3600)],
      [tr("Pendant un boost (×") + fmt(m) + ")", usd(base * m), usd(base * m * 60), usd(base * m * 3600)]
    ]);
    $("#t-moy").innerHTML = tableau([tr("Moyenne"), tr("Seconde"), "Minute", tr("Heure"), tr("Jour"), tr("Semaine"), tr("Mois (30 j)"), tr("An")], [
      [tr("Avec ") + h + tr(" h de boost/jour") + (etat.srbActif ? " + SRB" : ""), usd(moy), usd(moy * 60), usd(moy * 3600), usd(jour), usd(jour * 7), usd(jour * 30), usd(jour * 365)]
    ]);
    const lignes = etapesBoost(h).map(x => {
      const d = parJour(base, m, x);
      return [x + " h", usd(d / 86400), usd(d), usd(d * 30), usd(d * 365), base ? "+" + fmt((d / (base * 86400) - 1) * 100) + " %" : "0"];
    });
    $("#t-comp").innerHTML = tableau([tr("Boost/jour"), tr("Par seconde"), tr("Par jour"), tr("Par mois"), tr("Par an"), "Gain"], lignes, etapesBoost(h).indexOf(h));
    afficherSrb();
  };
  // Tableau des scénarios Super Rent Boost
  const afficherSrb = () => {
    const base = loyerBase(), m = multiplicateur(), normal = parJour(base, m, etat.heures);
    const dj = srbJoursBrut(), mult = +etat.srbMult || 50, duree = +etat.srbDuree || 0;
    const liste = [0, 2, 4, 6, 8, 12, 16, 24];
    if (!liste.includes(+etat.srbHeures)) liste.push(+etat.srbHeures);
    liste.sort((a, b) => a - b);
    const lignes = liste.map(hs => {
      const jourSrb = parJour(base, mult, hs), mois = (30 - dj) * normal + dj * jourSrb;
      return [hs + " h", usd((jourSrb - normal) * duree / 24), usd(mois), usd(mois * 365 / 30)];
    });
    $("#t-srb").innerHTML = tableau([tr("Boost par jour pendant un event"), tr("Gain d’un event"), tr("Par mois"), tr("Par an")], lignes, liste.indexOf(+etat.srbHeures));
  };
  for (const id of ["srbEvents", "srbDuree", "srbMult"]) lierChamp(id, id, afficher);
  const sl = $("#srbHeures");
  sl.value = etat.srbHeures; $("#srbhv").textContent = etat.srbHeures;
  sl.addEventListener("input", () => { etat.srbHeures = +sl.value; $("#srbhv").textContent = sl.value; sauver(); afficher(); });
  const ck = $("#srbActif");
  ck.checked = etat.srbActif;
  ck.addEventListener("change", () => { etat.srbActif = ck.checked; sauver(); afficher(); });
  lierHeures(afficher);
  afficher();
}

// ===== Page : Boost vidéo =====
function initBoost() {
  const afficher = () => {
    const n = nbParcelles(), pays = paysParId(etat.paysBoost), paliers = paliersActifs();
    $("#titre-boost").textContent = tr("🎬 Multiplicateurs du boost vidéo") + " (" + nomPays() + ")";
    $("#paliers-boost").innerHTML = paliers.length ? paliers.map(p => {
      const actif = n >= p[0] && (p[1] === null || n <= p[1]);
      return "<tr" + (actif ? " class='choisi'" : "") + "><td>" + n1(p[0]) + (p[1] === null ? tr(" et plus") : tr(" à ") + n1(p[1])) +
        "</td><td>" + n1(p[2]) + "x</td><td>" + (p[1] === null ? tr("Illimité") : tr("{0} parcelles").replace("{0}", () => n1(p[1] - p[0] + 1))) + "</td></tr>";
    }).join("") : "<tr><td colspan='3'>" + tr("Ton tableau est vide : ajoute des lignes ci-dessous.") + "</td></tr>";
    // statut des données, date de vérification, pays qui partagent le même tableau
    let st;
    if (etat.paysBoost === ID_PERSO) st = "<span class='statut'>" + tr("✏️ Tableau personnalisé : saisi par toi") + "</span>";
    else if (pays && pays.statut === "verifie") st = "<span class='statut ok'>" + tr("✅ Vérifié") + "</span> " + tr("Vérifié le {0}").replace("{0}", () => dateFr(pays.verifie));
    else st = "<span class='statut'>" + tr("👥 Communautaire, à confirmer dans ton app") + "</span>";
    const memes = pays ? BOOST_PAYS.filter(x => x.groupe === pays.groupe && x.id !== pays.id) : [];
    if (memes.length) st += "<br>" + tr("Même tableau que :") + " " + memes.map(x => x.drapeau + " " + x.nom).join(" · ");
    if (pays && pays.note) st += "<br>" + pays.note;
    $("#statut-pays").innerHTML = st;
    $("#nb-parcelles").textContent = n;
    $("#mult-actuel").textContent = "×" + fmt(multiplicateur());
  };
  const editeur = initEditeurPerso(afficher);
  lierAuto(afficher);
  lierPays(() => { afficher(); editeur(); });
  afficher();
  editeur();
}

// Éditeur de « Mon tableau » : lignes de / à / multiplicateur. Le tableau n’est enregistré (etat.boostPerso) que s’il est valide ;
// sinon les erreurs s’affichent et les calculs gardent le dernier tableau valide. Tout est construit avec textContent (pas de HTML).
// Renvoie une fonction qui recharge l’éditeur depuis l’état (à appeler quand le pays change).
function initEditeurPerso(rafraichir) {
  const carte = $("#carte-perso"), zone = $("#perso-lignes"), msg = $("#perso-msg"), sel = $("#perso-copie");
  let brouillon = [];
  const el = (tag, props, ...enfants) => { const e = document.createElement(tag); Object.assign(e, props || {}); enfants.forEach(x => e.append(x)); return e; };
  const modele = (cle, ...v) => v.reduce((t, x, i) => t.replace("{" + i + "}", () => String(x)), tr(cle));
  const valeur = i => i.value.trim() === "" ? NaN : Number(i.value);
  const lire = () => {                        // relit les champs dans le brouillon
    zone.querySelectorAll("tr[data-i]").forEach(tr_ => {
      const i = +tr_.dataset.i, c = tr_.querySelectorAll("input");
      brouillon[i] = { de: valeur(c[0]), a: i === brouillon.length - 1 ? null : valeur(c[1]), m: valeur(c[2]) };
    });
  };
  const verifier = () => {
    const r = validerTableauBoost(brouillon);
    msg.replaceChildren();
    if (r.ok) {
      etat.boostPerso = r.tableau; sauver(); rafraichir();
      msg.className = "succes"; msg.append(tr("✅ Tableau enregistré."));
    } else {
      msg.className = "alerte";
      msg.append(el("b", {}, tr("Ce tableau n’est pas enregistré tant qu’il est invalide : les calculs gardent le dernier tableau valide.")), el("ul", {}, ...r.erreurs.map(t => el("li", { textContent: t }))));
    }
    msg.hidden = false;
  };
  const dessiner = () => {
    const corps = el("tbody");
    brouillon.forEach((l, i) => {
      const dernier = i === brouillon.length - 1, k = i + 1;
      const champ = (v, nom, extra) => {
        const c = el("input", Object.assign({ type: "number", min: "1", step: "1", value: Number.isFinite(v) ? v : "", title: modele(nom, k) }, extra));
        c.setAttribute("aria-label", modele(nom, k));
        return c;
      };
      const cDe = champ(l.de, "Ligne {0} : de"), cA = dernier ? champ(NaN, "Ligne {0} : à", { type: "text", value: "+", disabled: true }) : champ(l.a, "Ligne {0} : à");
      const cM = champ(l.m, "Ligne {0} : multiplicateur", { step: "any", min: "0" });
      [cDe, cA, cM].forEach(c => c.addEventListener("input", () => { lire(); verifier(); }));
      const sup = el("button", { type: "button", textContent: "🗑️", title: modele("Supprimer la ligne {0}", k), disabled: brouillon.length < 2 });
      sup.setAttribute("aria-label", modele("Supprimer la ligne {0}", k));
      sup.addEventListener("click", () => {
        lire(); brouillon.splice(i, 1);
        if (brouillon.length) brouillon[brouillon.length - 1].a = null;      // la nouvelle dernière ligne devient « sans limite »
        dessiner(); verifier();
      });
      const ligne = el("tr", {}, el("td", {}, cDe), el("td", {}, cA), el("td", {}, cM), el("td", {}, sup));
      ligne.dataset.i = i;
      corps.append(ligne);
    });
    const t = el("table", { className: "perso-table" }, el("thead", {}, el("tr", {}, el("th", { textContent: tr("De") }), el("th", { textContent: tr("À") }), el("th", { textContent: tr("Multiplicateur") }), el("th", {}))), corps);
    zone.replaceChildren(t);
  };
  $("#perso-ajouter").addEventListener("click", () => {
    lire();
    const l = brouillon[brouillon.length - 1];
    if (!l) brouillon.push({ de: 1, a: null, m: 20 });
    else {
      l.a = Number.isFinite(l.de) ? l.de + 49 : NaN;                        // l’ancienne dernière ligne reçoit une fin, à ajuster
      const m = Number.isFinite(l.m) && l.m > 0 ? Math.round((l.m > 1 ? l.m - 1 : l.m / 2) * 100) / 100 : NaN;
      brouillon.push({ de: Number.isFinite(l.a) ? l.a + 1 : NaN, a: null, m });
    }
    dessiner(); verifier();
  });
  sel.innerHTML = optionsPays();
  sel.value = "fr";
  $("#perso-copier").addEventListener("click", () => {
    const p = paysParId(sel.value);
    if (!p) return;
    brouillon = lignesDepuisPaliers(TABLES_BOOST[p.groupe]);
    dessiner(); verifier();
  });
  return () => {                              // (re)charge l’éditeur depuis l’état
    carte.hidden = etat.paysBoost !== ID_PERSO;
    if (carte.hidden) return;
    brouillon = etat.boostPerso.map(l => ({ de: l.de, a: l.a, m: l.m }));
    dessiner();
    msg.replaceChildren(); msg.hidden = !!brouillon.length;
    if (!brouillon.length) { msg.className = "info"; msg.append(tr("Ton tableau est vide : ajoute une ligne ou copie le tableau d’un pays.")); }
  };
}


// ===== Page : Badges =====
function initBadges() {
  $("#paliers-badges").innerHTML = PALIERS_BADGES.map((p, i) => {
    const suiv = PALIERS_BADGES[i + 1];
    return "<tr><td>" + (suiv ? p[0] + tr(" à ") + (suiv[0] - 1) : p[0] + tr(" et plus")) + "</td><td>+" + Math.round(p[1] * 100) + " %</td></tr>";
  }).join("");
  $("#note-badges").textContent = tr("Un badge coûte {0} Atlas Bucks ; 1 $ de loyer = {1} Atlas Bucks.").replace("{0}", () => n1(COUT_BADGE)).replace("{1}", () => n1(AB_PAR_USD));
  const afficher = () => {
    const b = +etat.badges || 0;
    $("#bonus").textContent = "+" + Math.round(bonusBadges(b) * 100) + " %";
    const suivant = PALIERS_BADGES.find(p => p[0] > b);
    $("#prochain").textContent = suivant
      ? tr("Prochain palier : ") + suivant[0] + " badges (+" + Math.round(suivant[1] * 100) + tr(" %), soit ") + (suivant[0] - b) + tr(" badge(s) de plus : ") + (suivant[0] - b) * COUT_BADGE + tr(" Atlas Bucks (environ ") + usd((suivant[0] - b) * COUT_BADGE / AB_PAR_USD) + ")."
      : tr("Palier maximum atteint (+25 %).");
  };
  lierChamp("badges", "badges", () => { afficher(); planifierPoint(); });
  afficher();
}

// ===== Page : Infos =====
function initInfos() {
  $("#date-donnees").textContent = msgBoost("Données vérifiées le {0} dans le centre d’aide officiel d’Atlas Earth (taux par rareté, badges, boosts).", dateFr(DATE_DONNEES));
  $("#taux").innerHTML = Object.keys(TAUX).map(k =>
    "<tr><td>" + NOMS[k] + "</td><td>" + dollarTxt(TAUX[k].toLocaleString(loc(), { minimumFractionDigits: 10, maximumFractionDigits: 10 })) + "</td><td>" + usd(TAUX[k] * 86400) + "</td><td>" + usd(TAUX[k] * 31536000) + "</td></tr>").join("");
}

// ===== Calculs communs aux pages Mon compte et Euros =====
const n1 = v => v.toLocaleString(loc(), { maximumFractionDigits: 1 });
function duree(sec) {
  if (!isFinite(sec) || sec <= 0) return "—";
  if (sec < 60) return n1(sec) + " s";
  if (sec < 3600) return n1(sec / 60) + " min";
  if (sec < 86400) return n1(sec / 3600) + " h";
  if (sec < 31536000) return n1(sec / 86400) + tr(" jours");
  return n1(sec / 31536000) + tr(" ans");
}
const tuile = (titre, valeur, gros, extra) => "<div class='tuile'><div class='gris'>" + titre + "</div><div class='" + (gros ? "enorme" : "gros") + (extra ? " " + extra : "") + "'>" + valeur + "</div></div>";

// ===== Page : Mon compte =====
function initCompte() {
  // Argent réel : en euros en français (investi, retire), en dollars en anglais (investiUsd, retireUsd) ; les deux séries restent séparées
  const CLE_INVESTI = EUROS_ACTIFS ? "investi" : "investiUsd", CLE_RETIRE = EUROS_ACTIFS ? "retire" : "retireUsd", argent = EUROS_ACTIFS ? eur : usd;
  const afficher = () => {
    const b = bilan(), moy = b.jour / 86400, euros365 = b.jour * 365;
    $("#t-depenses").innerHTML = tableau([tr("Poste"), tr("Quantité"), "Atlas Bucks"], [
      [tr("Parcelles achetées"), n1(b.nbParc), n1(b.abParcelles)],
      [tr("Badges achetés"), n1(b.nbBadg), n1(b.abBadges)],
      [tr("Améliorations Légendaire"), n1(+etat.ameliorees || 0), n1(b.abUp)],
      ["<b>Total</b>", "", "<b>" + n1(b.ab) + "</b>"]
    ]);
    $("#valeur").innerHTML = "<div class='grille'>" +
      tuile(tr("🪙 Atlas Bucks investis"), n1(b.ab)) +
      tuile(tr("💎 Valeur (loyer converti, 0,04 $/AB)"), usd(b.ab * AB_USD_BAS)) +
      tuile(tr("💎 Valeur (achat, environ 0,05 $/AB)"), usd(b.ab * AB_USD_HAUT)) +
      tuile(tr("⏳ Remboursé en (achat)"), duree(euros365 ? b.ab * AB_USD_HAUT / euros365 * 31536000 : 0)) + "</div>";
    const investi = +etat[CLE_INVESTI] || 0, retire = +etat[CLE_RETIRE] || 0, benefice = retire - investi;
    const sg = v => (v > 0 ? "+" : v < 0 ? "−" : "") + argent(Math.abs(v));
    $("#bilan-argent").innerHTML = "<div class='grille'>" +
      tuile(tr("📥 Investi"), argent(investi)) + tuile(tr("📤 Retiré"), argent(retire)) +
      tuile(tr("🏆 Bénéfice"), sg(benefice), true, benefice < 0 ? "neg" : "") + "</div>" +
      tr("<p class='gris'>Bénéfice = argent retiré − argent investi.</p>");
    const part = b.jour ? (b.jour - b.base * 86400) / b.jour * 100 : 0;
    const lege = b.n ? (+etat.n.legendaire || 0) / b.n * 100 : 0;
    const li = [
      tr("Pendant que tu lis cette page (30 s), tu gagnes <b>") + usd(moy * 30) + "</b>.",
      tr("Chaque jour, ton loyer vaut <b>") + n1(b.jour * AB_PAR_USD) + " Atlas Bucks</b> (" + n1(b.jour * AB_PAR_USD * 30) + tr(" par mois)."),
      tr("Gagner 1 Atlas Buck te prend <b>") + duree(AB_USD_BAS / moy) + "</b>.",
      tr("Ton loyer seul te paie une parcelle de plus tous les <b>") + duree((+etat.prix || 0) * AB_USD_BAS / moy) + "</b>.",
      tr("Le boost ajoute <b>") + usd(b.gainBoost) + tr("</b> par an, soit ") + n1(part) + tr(" % de tes revenus."),
      tr("Tes badges te rapportent <b>") + usd(b.gainBadges) + tr("</b> par an (hors boost)."),
      n1(lege) + tr(" % de tes parcelles sont légendaires."),
      tr("Gagner 100 $ te prendrait <b>") + duree(100 / moy) + "</b>."
    ];
    $("#infos-compte").innerHTML = li.map(x => "<li>" + x + "</li>").join("");
  };
  for (const [id, cle] of [["prix", "prix"], ["gratuites", "gratuites"], ["badgesGratuits", "badgesGratuits"], ["ameliorees", "ameliorees"], ["investi", CLE_INVESTI], ["retire", CLE_RETIRE]]) lierChamp(id, cle, afficher);
  afficher();

  // --- Objectif de retrait : loyer estimé en direct, avec le rythme de revenu mémorisé à la saisie ---
  const rythmeActuel = () => bilan().jour / 86400;
  const afficherObj = () => {
    const moy = rythmeActuel(), obj = +etat.objectif || 0, t = +etat.eur || 1.11;
    if (etat.loyerDate && (etat.loyerRythme === null || etat.loyerRythme === undefined)) { etat.loyerRythme = moy; sauver(); }   // anciennes données : on fige le rythme actuel
    const rythme = etat.loyerDate ? (+etat.loyerRythme || 0) : moy;
    const depuis = etat.loyerDate ? (Date.now() - new Date(etat.loyerDate).getTime()) / 1000 : 0;
    const est = (+etat.loyerActuel || 0) + rythme * depuis;
    const pct = obj ? Math.min(100, est / obj * 100) : 0, reste = Math.max(0, obj - est);
    const change = !!etat.loyerDate && Math.abs(moy - rythme) > rythme * 0.01 + 1e-15;
    let msg;
    if (!obj) msg = tr("Choisis un objectif.");
    else if (est >= obj) msg = tr("🎉 <b>Objectif atteint !</b> Tu peux passer à l’action dans l’app.");
    else if (!moy) msg = tr("Saisis tes parcelles dans Mes stats pour estimer la date.");
    else {
      const sec = reste / moy;
      msg = tr("Il te reste ") + usd(reste) + tr(" : <b>") + duree(sec) + tr("</b> d’attente") +
        (sec < 3.15e9 ? tr(", soit le <b>") + dateFr(new Date(Date.now() + sec * 1000).toISOString()) + "</b>." : ".");
    }
    $("#obj-resultat").innerHTML = "<div class='jauge'><div style='width:" + pct + "%'></div></div>" +
      tr("<p>💰 Loyer estimé : <b>") + usd(est) + tr("</b> sur ") + usd(obj) + " (" + n1(pct) + (EUROS_ACTIFS ? tr(" %, environ ") + eur(obj / t) : " %") + ")</p><p>" + msg + "</p>" +
      (etat.loyerDate ? tr("<p class='gris'>Loyer saisi le ") + dateFr(etat.loyerDate) + " · " + heureFr(etat.loyerDate) + ".</p>" : "") +
      (change ? tr("<p class='gris'>⚠️ Ton rythme de revenu a changé depuis la saisie (de {0} à {1} par jour). L’estimation garde l’ancien rythme jusqu’à ta prochaine saisie.</p>")
        .replace("{0}", () => usd(rythme * 86400)).replace("{1}", () => usd(moy * 86400)) + tr("<p><button id='btn-recaler'>Recaler maintenant</button></p>") : "");
  };
  const champ = $("#loyerActuel");
  initChamp(champ);
  champ.value = valeurChamp(etat.loyerActuel);
  champ.addEventListener("input", () => {
    etat.loyerActuel = Math.max(0, +champ.value || 0); etat.loyerDate = new Date().toISOString(); etat.loyerRythme = rythmeActuel();
    sauver(); afficherObj();
  });
  lierChamp("objectif", "objectif", afficherObj);
  $("#btn-obj1").addEventListener("click", () => { etat.objectif = 1; $("#objectif").value = 1; sauver(); afficherObj(); });
  $("#btn-obj5").addEventListener("click", () => { etat.objectif = 5; $("#objectif").value = 5; sauver(); afficherObj(); });
  $("#btn-zero").addEventListener("click", () => {
    etat.loyerActuel = 0; etat.loyerDate = new Date().toISOString(); etat.loyerRythme = rythmeActuel(); champ.value = ""; sauver(); afficherObj();
  });
  $("#obj-resultat").addEventListener("click", e => {          // « Recaler maintenant » : on fige l'estimation actuelle avec le nouveau rythme
    if (!e.target.closest("#btn-recaler")) return;
    const r = +etat.loyerRythme || 0, depuis = (Date.now() - new Date(etat.loyerDate).getTime()) / 1000;
    etat.loyerActuel = (+etat.loyerActuel || 0) + r * depuis; etat.loyerDate = new Date().toISOString(); etat.loyerRythme = rythmeActuel();
    champ.value = valeurChamp(+etat.loyerActuel.toFixed(8)); sauver(); afficherObj();
  });
  afficherObj();
  setInterval(afficherObj, 1000);
  initRappelRetrait();
}

// ===== Page : Euros =====
function initEuros() {
  const afficher = () => {
    const t = +etat.eur || 1.11, b = bilan(), e = v => eur(v / t);
    $("#gros").innerHTML = tuile(tr("📅 Par jour"), e(b.jour), true) + tuile(tr("🗒️ Par semaine"), e(b.jour * 7), true) + tuile(tr("🗓️ Par mois (30 j)"), e(b.jour * 30), true) + tuile(tr("📆 Par an"), e(b.jour * 365), true);
    $("#autres").innerHTML =
      tuile(tr("💎 Valeur du compte (achat)"), e(b.ab * AB_USD_HAUT)) +
      tuile(tr("🪙 Atlas Bucks investis"), n1(b.ab)) +
      tuile(tr("⏳ Remboursé en"), duree(b.jour ? b.ab * AB_USD_HAUT / (b.jour * 365) * 31536000 : 0)) +
      tuile(tr("🚀 Gain du boost par an"), e(b.gainBoost)) +
      tuile(tr("🏅 Gain des badges par an"), e(b.gainBadges));
    const moy = b.jour / 86400;
    $("#t-eur").innerHTML = tableau([tr("Moyenne"), tr("Seconde"), "Minute", tr("Heure"), tr("Jour"), tr("Semaine"), tr("Mois"), tr("An")], [
      [tr("Avec ") + b.h + tr(" h de boost/jour"), e(moy), e(moy * 60), e(moy * 3600), e(b.jour), e(b.jour * 7), e(b.jour * 30), e(b.jour * 365)]]);
  };
  lierChamp("eur", "eur", afficher);
  initTaux(afficher);
  afficher();
}

// ===== Historique : un point à chaque changement de parcelles ou de badges =====
let minuterie = null, valeurPlanifiee = "";
const DELAI_POINT = 4500, FENETRE_REMPLACEMENT = 10 * 60 * 1000;
const signature = () => nbParcelles() + "|" + loyerBase();
function enregistrerPoint(force) {
  synchroniser();                                  // on part des données les plus récentes (autres onglets)
  const p = { d: new Date().toISOString(), n: nbParcelles(), m: loyerBase() * 86400 * 30 };
  if (!p.n) return;
  const h = etat.historique, dernier = h[h.length - 1];
  if (!force && dernier && dernier.n === p.n && Math.abs(dernier.m - p.m) < 1e-9) return;
  if (!force && dernier && Date.now() - Date.parse(dernier.d) < FENETRE_REMPLACEMENT) h[h.length - 1] = p;   // changements rapprochés : on met à jour le dernier point
  else h.push(p);
  while (h.length > MAX_POINTS) h.splice(1, 1);    // on garde le premier point et les plus récents
  sauver();
}
// Le point n'est créé que si la valeur est restée stable pendant le délai (pas de point en pleine frappe)
function planifierPoint() {
  valeurPlanifiee = signature();
  clearTimeout(minuterie);
  minuterie = setTimeout(() => { if (signature() === valeurPlanifiee) enregistrerPoint(); else planifierPoint(); }, DELAI_POINT);
}
const zero = v => String(v).padStart(2, "0");
// Dates et heures : jj/mm/aaaa et 24 h en français, « Dec 5, 2026 » et 12 h en anglais
const dateFr = iso => {
  const d = new Date(iso);
  return LANG === "en" ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    : zero(d.getDate()) + "/" + zero(d.getMonth() + 1) + "/" + d.getFullYear();
};
const dateCourte = iso => {
  const d = new Date(iso);
  return LANG === "en" ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : zero(d.getDate()) + "/" + zero(d.getMonth() + 1);
};
const heureFr = iso => {
  const d = new Date(iso);
  return LANG === "en" ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : zero(d.getHours()) + ":" + zero(d.getMinutes());
};

// Graphique SVG : revenu mensuel (vert, axe de gauche) et parcelles (bleu, axe de droite)
function graphe(pts) {
  const W = 640, H = 300, g = 58, d = 44, haut = 34, bas = 44, L = W - g - d, Hc = H - haut - bas;
  const maxM = Math.max(...pts.map(p => p.m)) || 1, maxN = Math.max(...pts.map(p => p.n)) || 1;
  const x = i => pts.length === 1 ? g + L / 2 : g + L * i / (pts.length - 1);
  const yM = v => haut + Hc - Hc * v / maxM, yN = v => haut + Hc - Hc * v / maxN;
  let s = "<svg viewBox='0 0 " + W + " " + H + tr("' style='width:100%;height:auto' role='img' aria-label='Évolution des parcelles et du revenu mensuel'>");
  for (let k = 0; k <= 4; k++) {
    const y = haut + Hc - Hc * k / 4;
    s += "<line x1='" + g + "' x2='" + (W - d) + "' y1='" + y + "' y2='" + y + "' style='stroke:var(--bord)'/>" +
      "<text x='" + (g - 6) + "' y='" + (y + 4) + "' font-size='11' text-anchor='end' fill='#2f9e62'>" + dollarTxt((maxM * k / 4).toLocaleString(loc(), { maximumFractionDigits: 2 })) + "</text>" +
      "<text x='" + (W - d + 6) + "' y='" + (y + 4) + "' font-size='11' fill='#1c6fb0'>" + Math.round(maxN * k / 4) + "</text>";
  }
  const ligne = f => pts.map((p, i) => x(i) + "," + f(p)).join(" ");
  s += "<polyline points='" + ligne(p => yN(p.n)) + "' fill='none' stroke='#1c6fb0' stroke-width='2.5' stroke-dasharray='6 4'/>";
  s += "<polyline points='" + ligne(p => yM(p.m)) + "' fill='none' stroke='#2f9e62' stroke-width='3'/>";
  pts.forEach((p, i) => {
    const info = dateFr(p.d) + tr(" : ") + num(p.n) + tr(" parcelles, ") + usd(num(p.m)) + tr(" par mois");
    s += "<circle cx='" + x(i) + "' cy='" + yM(p.m) + "' r='5' fill='#2f9e62' style='stroke:var(--carte)' stroke-width='2'><title>" + info + "</title></circle>" +
      "<circle cx='" + x(i) + "' cy='" + yN(p.n) + "' r='4' fill='#1c6fb0' style='stroke:var(--carte)' stroke-width='1.5'><title>" + info + "</title></circle>";
  });
  pts.forEach((p, i) => {          // zones de toucher plus grandes (invisibles) : un clic ou un tap affiche le détail sous le graphique
    s += "<circle cx='" + x(i) + "' cy='" + yM(p.m) + "' r='13' fill='transparent' data-i='" + i + "' style='cursor:pointer'></circle>" +
      "<circle cx='" + x(i) + "' cy='" + yN(p.n) + "' r='13' fill='transparent' data-i='" + i + "' style='cursor:pointer'></circle>";
  });
  const pas = Math.max(1, Math.ceil(pts.length / 6));
  pts.forEach((p, i) => {
    if (i % pas === 0 || i === pts.length - 1)
      s += "<text x='" + x(i) + "' y='" + (H - bas + 18) + "' font-size='11' text-anchor='middle' style='fill:var(--gris)'>" + dateCourte(p.d) + "</text>";
  });
  s += "<text x='" + g + tr("' y='16' font-size='12' fill='#2f9e62' font-weight='600'>● Revenu mensuel sans boost ($)</text>") +
       "<text x='" + (g + 260) + tr("' y='16' font-size='12' fill='#1c6fb0' font-weight='600'>● Parcelles</text></svg>");
  return s;
}

// ===== Page : Évolution =====
function initEvolution() {
  const afficher = () => {
    const h = etat.historique;
    $("#btn-csv").disabled = !h.length;
    if (!h.length) {
      $("#graphe").innerHTML = tr("<p class='gris'>Pas encore de point. Va sur « Mes stats » et saisis tes parcelles : le premier point se crée tout seul.</p>");
      $("#resume-evol").innerHTML = ""; $("#liste-points").innerHTML = "";
      return;
    }
    $("#graphe").innerHTML = graphe(h) + "<p id='info-point' class='gris' aria-live='polite'>" + tr("Touche un point pour voir le détail.") + "</p>";
    const p0 = h[0], p1 = h[h.length - 1], hausse = p0.m ? (p1.m / p0.m - 1) * 100 : 0;
    $("#resume-evol").innerHTML = "<div class='grille'>" +
      tuile(tr("📅 Depuis le"), dateFr(p0.d)) + tuile(tr("🌍 Parcelles ajoutées"), (p1.n >= p0.n ? "+" : "") + n1(p1.n - p0.n)) +
      tuile(tr("💰 Revenu mensuel actuel"), usd(p1.m)) + tuile(tr("📈 Hausse du revenu"), (hausse >= 0 ? "+" : "") + n1(hausse) + " %") + "</div>";
    const lignes = h.map((p, i) => [dateFr(p.d) + " " + heureFr(p.d), n1(num(p.n)), usd(num(p.m)),
      i ? (p.n - h[i - 1].n >= 0 ? "+" : "") + n1(p.n - h[i - 1].n) : "—",
      "<button data-sup='" + i + tr("' title='Supprimer ce point'>🗑️</button>")]).reverse();
    $("#liste-points").innerHTML = tableau(["Date", tr("Parcelles"), tr("Revenu mensuel"), tr("Écart"), ""], lignes);
  };
  $("#liste-points").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.dataset.sup === undefined) return;
    etat.historique.splice(+b.dataset.sup, 1); sauver(); afficher();
  });
  $("#graphe").addEventListener("click", e => {             // clic ou tap sur un point : détail affiché sous le graphique
    const c = e.target.closest("[data-i]"), p = c ? etat.historique[+c.dataset.i] : null;
    if (p) $("#info-point").innerHTML = "<b>" + dateFr(p.d) + " · " + heureFr(p.d) + "</b> — " + n1(num(p.n)) + tr(" parcelles, ") + usd(num(p.m)) + tr(" par mois");
  });
  $("#btn-csv").addEventListener("click", () => telecharger("historique-atlas-earth-du-" + datePourNom() + ".csv", new Blob([csvHistorique(etat.historique, LANG)], { type: "text/csv;charset=utf-8" })));
  $("#btn-point").addEventListener("click", () => { enregistrerPoint(true); afficher(); });
  $("#btn-dernier").addEventListener("click", () => { etat.historique.pop(); sauver(); afficher(); });
  $("#btn-vider").addEventListener("click", () => { if (confirm(tr("Effacer tout l’historique ?"))) { etat.historique = []; sauver(); afficher(); } });
  afficher();
}

// ===== Curseur Atlas : globe (normal) et pièce d’or (sur les boutons) =====
const SVG_ARBRE = "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><path d='M16 3l-9 11h5l-7 9h8v4h6v-4h8l-7-9h5z' fill='#1e8a4a' stroke='#0f5d2e' stroke-width='1.5' stroke-linejoin='round'/><rect x='14' y='27' width='4' height='3' fill='#7a4a21'/><path d='M16 0.5l1.4 3 3.2.4-2.4 2.2.7 3.2L16 7.700 13.100 9.300l.7-3.200-2.400-2.200 3.200-.4z' fill='#ffd54a' stroke='#c98f10' stroke-width='.6'/><circle cx='13' cy='16' r='1.7' fill='#e53935'/><circle cx='19' cy='20' r='1.7' fill='#ffd54a'/><circle cx='12' cy='22' r='1.5' fill='#4da6ff'/></svg>";
const SVG_CADEAU = "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><rect x='5' y='13' width='22' height='15' rx='2' fill='#e53935' stroke='#a3201d' stroke-width='1.5'/><rect x='3' y='9' width='26' height='6' rx='2' fill='#ef5350' stroke='#a3201d' stroke-width='1.5'/><rect x='14' y='9' width='4' height='19' fill='#ffd54a'/><path d='M16 9c-5-6-10-1-5 0M16 9c5-6 10-1 5 0' fill='none' stroke='#ffd54a' stroke-width='2.5' stroke-linecap='round'/></svg>";
const SVG_GLOBE = "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><circle cx='16' cy='16' r='13' fill='#1c8a8f' stroke='#fff' stroke-width='2'/><path d='M9 12c3-4 7-3 8 0s-2 4-4 4-5 2-4-4z' fill='#7ddc9c'/><path d='M18 20c3-1 6 0 6 3s-4 3-6 1z' fill='#7ddc9c'/><path d='M20 8c2 0 4 1 4 3s-3 2-4 0z' fill='#7ddc9c'/><circle cx='16' cy='16' r='13' fill='none' stroke='#2f9e62' stroke-width='1'/></svg>";
const SVG_PIECE = "<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'><circle cx='16' cy='16' r='13' fill='#f5c542' stroke='#c98f10' stroke-width='2'/><circle cx='16' cy='16' r='9' fill='none' stroke='#e0a820' stroke-width='1.5'/><text x='16' y='21' font-size='14' font-weight='bold' text-anchor='middle' fill='#8a5a00' font-family='Arial,sans-serif'>$</text></svg>";
(function () {
  const u = s => "url(\"data:image/svg+xml," + encodeURIComponent(s) + "\")";
  const c = "html.curseur-atlas", cn = "html.curseur-atlas.noel";
  const st = document.createElement("style");
  st.textContent = c + "," + c + " *{cursor:" + u(SVG_GLOBE) + " 16 16,auto!important}" +
    c + " a," + c + " a *," + c + " button," + c + " button *," + c + " label," + c + " label *," + c + " input[type=range]," + c + " input[type=checkbox]{cursor:" + u(SVG_PIECE) + " 16 16,pointer!important}" +
    c + " input[type=number]{cursor:text!important}" +
    cn + "," + cn + " *{cursor:" + u(SVG_ARBRE) + " 16 3,auto!important}" +
    cn + " a," + cn + " a *," + cn + " button," + cn + " button *," + cn + " label," + cn + " label *," + cn + " input[type=range]," + cn + " input[type=checkbox]{cursor:" + u(SVG_CADEAU) + " 16 16,pointer!important}";
  document.head.appendChild(st);
})();
function appliquerCurseur() {
  document.documentElement.classList.toggle("curseur-atlas", !!etat.curseur);
  const b = $("#btn-curseur");
  if (b) {
    b.setAttribute("aria-pressed", etat.curseur ? "true" : "false");
    b.title = etat.curseur ? tr("Curseur Atlas activé : clique pour revenir au curseur normal") : tr("Curseur normal : clique pour activer le curseur Atlas");
  }
}
// Animation au clic : anneau doré + pièces et pousses qui s’envolent
document.addEventListener("click", e => {
  if (!etat.curseur || !e.detail) return;
  synchroniser();
  etat.clics = (etat.clics || 0) + 1;
  sauver();
  const fx = document.createElement("div");
  fx.className = "fx";
  fx.style.left = e.clientX + "px"; fx.style.top = e.clientY + "px";
  let h = "<span class='anneau'></span>";
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * 2 * i / 7 + Math.random() * 0.5, r = 38 + Math.random() * 28;
    h += "<span class='piece' style='--dx:" + Math.round(Math.cos(a) * r) + "px;--dy:" + Math.round(Math.sin(a) * r) + "px'>" + (etat.noel ? ["❄️", "⭐", "🎁"][i % 3] : (i % 3 === 0 ? "🌱" : "🪙")) + "</span>";
  }
  fx.innerHTML = h;
  document.body.appendChild(fx);
  setTimeout(() => fx.remove(), 800);
});

// ===== Page : Objectif de revenu =====
// Les calculs de l’objectif (paliersBoost, rendementMoyen, besoinParcelles) sont dans js/calcul.js
function initObjectif() {
  const afficher = () => {
    const t = +etat.eur || 1.11;
    const cible = cibleParJour();
    $("#but-equiv").innerHTML = cible
      ? "= " + usd(cible) + tr(" par jour · ") + usd(cible * 7) + tr(" par semaine · ") + usd(cible * 30) + tr(" par mois · ") + usd(cible * 365) + (EUROS_ACTIFS ? tr(" par an (environ ") + eur(cible * 30 / t) + tr(" par mois)") : tr(" par an")) : "";
    if (!cible) { $("#but-resultat").innerHTML = tr("<div class='info'>Indique un montant à gagner pour voir ce qu’il te faut.</div>"); return; }

    const b = bilan(), n = b.n, badges = +etat.badges || 0, bonus = bonusBadges(badges), h = num(etat.heures), rBar = rendementMoyen();
    const r = besoinParcelles(cible, rBar, bonus, h);
    if (r.min === null) { $("#but-resultat").innerHTML = tr("<div class='alerte'>Avec ces réglages, l’objectif n’est pas atteignable : vérifie le multiplicateur de boost.</div>"); return; }

    const manque = Math.max(0, r.min - n), pct = Math.min(100, b.jour / cible * 100);
    const abCout = manque * (+etat.prix || 0);
    const srb = etat.srbActif ? tr(" (Super Rent Boost inclus)") : "";
    let html = tr("<div class='carte'><h2>✅ Ce qu’il te faut</h2><div class='grille'>") +
      tuile(tr("🌍 Parcelles nécessaires"), n1(r.min), true) +
      tuile(tr("🌱 Tu en as"), n1(n)) +
      (manque ? tuile(tr("➕ Il t’en manque"), n1(manque)) : tuile(tr("🎉 Objectif"), tr("atteint !"))) +
      tuile(tr("🚀 Boost à ce niveau"), "×" + fmt(r.mMin)) + "</div>" +
      "<div class='jauge'><div style='width:" + pct + "%'></div></div>" +
      tr("<p>Aujourd’hui tu gagnes <b>") + usd(b.jour) + tr(" par jour</b> : ") + n1(pct) + tr(" % de ton objectif.</p>") +
      tr("<p>Pour gagner <b>") + usd(cible) + tr(" par jour</b> avec ") + (n ? tr("ton mélange de parcelles") : tr("des parcelles communes")) + ", <b>" + h + tr(" h de boost par jour</b>") + srb +
      tr(" et tes <b>") + badges + " badges (+" + Math.round(bonus * 100) + tr(" %)</b>, il te faut <b>") + n1(r.min) + tr(" parcelles</b>.</p>");
    if (manque) {
      html += tr("<p>💰 Pour les <b>") + n1(manque) + tr("</b> parcelles manquantes : <b>") + n1(abCout) + tr(" Atlas Bucks</b> (environ ") + (EUROS_ACTIFS ? eur(abCout * AB_USD_HAUT / t) : usd(abCout * AB_USD_HAUT)) + tr(" si tu les achètes)") +
        (b.jour > 0 ? tr(". Avec ton loyer actuel, il te faudrait environ <b>") + duree(abCout * AB_USD_BAS / b.jour * 86400) + tr("</b> pour les payer (sans compter que ton revenu grandit en route).") : ".") + "</p>";
    }
    html += "</div>";
    if (r.sur !== null && r.sur !== r.min) {
      html += tr("<div class='alerte'>⚠️ À <b>") + n1(r.min) + tr(" parcelles</b> tu atteins l’objectif, mais en passant un palier de boost tu retombes en dessous. ") +
        tr("Vise au moins <b>") + n1(r.sur) + tr(" parcelles</b> pour rester au-dessus de façon stable.</div>");
    }

    // Tableau : heures de boost x badges
    const heuresListe = [0, 2, 4, 6, 8, 12, 24];
    if (!heuresListe.includes(h)) heuresListe.push(h);
    heuresListe.sort((x, y) => x - y);
    const cols = [{ nom: tr("🏅 Mes ") + badges + " badges (+" + Math.round(bonus * 100) + " %)", bonus }];
    const suivant = PALIERS_BADGES.find(p => p[1] > bonus), dernier = PALIERS_BADGES[PALIERS_BADGES.length - 1];
    if (suivant) cols.push({ nom: suivant[0] + " badges (+" + Math.round(suivant[1] * 100) + " %)", bonus: suivant[1] });
    if (suivant && dernier[1] > suivant[1]) cols.push({ nom: dernier[0] + " badges (+" + Math.round(dernier[1] * 100) + " %)", bonus: dernier[1] });
    const lignes = heuresListe.map(hh => [hh + tr(" h de boost / jour")].concat(cols.map(c => {
      const x = besoinParcelles(cible, rBar, c.bonus, hh).min;
      return x === null ? "—" : n1(x);
    })));
    html += tr("<div class='carte'><h2>🔀 Selon tes heures de boost et tes badges</h2>") +
      tableau([tr("Nombre de parcelles nécessaires")].concat(cols.map(c => c.nom)), lignes, heuresListe.indexOf(h)) +
      tr("<p class='gris'>Plus tu boostes et plus tu as de badges, moins il te faut de parcelles. Ta ligne actuelle est surlignée.</p></div>");

    // Tableau : rareté
    const lignesR = Object.keys(TAUX).map(k => {
      const x = besoinParcelles(cible, TAUX[k], bonus, h);
      return [NOMS[k], x.min === null ? "—" : n1(x.min), "×" + fmt(x.mMin)];
    });
    html += tr("<div class='carte'><h2>💎 Selon la rareté de tes parcelles</h2>") +
      tableau([tr("Si toutes tes parcelles étaient…"), tr("Parcelles nécessaires"), "Boost"], lignesR) +
      tr("<p class='gris'>Les parcelles rares rapportent plus, donc il en faut moins. Calcul avec tes heures de boost et tes badges actuels.</p></div>");
    $("#but-resultat").innerHTML = html;
  };
  if (!EUROS_ACTIFS) { const o = $("#butDevise option[value='eur']"); if (o) o.remove(); }   // en anglais : seulement « $ »
  for (const [id, cle] of [["butDevise", "butDevise"], ["butPeriode", "butPeriode"]]) {
    const sel = $("#" + id);
    sel.value = id === "butDevise" && !EUROS_ACTIFS && etat[cle] === "eur" ? "usd" : etat[cle];   // « eur » enregistré mais anglais : affiché et calculé comme « usd », sans réécrire la valeur
    sel.addEventListener("change", () => { etat[cle] = sel.value; sauver(); afficher(); });
  }
  lierChamp("butMontant", "butMontant", () => { etat.butChanges = (etat.butChanges || 0) + 1; sauver(); afficher(); });
  lierHeures(afficher);
  afficher();
}

// ===== Page : Achat et simulateur =====
// Les calculs (analyserAchats, comparerSimulation, copieSimulation…) sont dans js/calcul.js.
// Rien de cette page n'est enregistré : ni la somme, ni la simulation (jamais de sauver(), d'historique ni de succès).
const modele = (cle, ...v) => msgBoost(cle, ...v);   // texte avec marqueurs {0}, {1}… (valeurs = nombres ou textes du site)
const signe = v => v > 0 ? "+" : v < 0 ? "−" : "";
function initAchat() {
  const t = +etat.eur || 1.11;
  const options = cles => cles.map(k => "<option value='" + k + "'>" + NOMS[k] + "</option>").join("");
  $("#achat-rarete").innerHTML = options(Object.keys(TAUX));
  $("#achat-up").innerHTML = options(["commune", "rare", "epique"]);
  let budget = 100;
  const champ = $("#achat-budget");
  initChamp(champ);
  champ.value = valeurChamp(budget);
  const gain = v => signe(v) + usd(Math.abs(v)) + (EUROS_ACTIFS ? " · " + signe(v) + eur(Math.abs(v) / t) : "");   // dollars, et euros en français
  const nomCourt = id => ({ parcelle: tr("🌍 Parcelles"), badge: tr("🏅 Badges"), amelioration: tr("⬆️ Amélioration Légendaire"), palier: tr("🎬 Palier de boost suivant") })[id];
  const libelle = o => {
    const a = o.achat, b0 = +etat.badges || 0;
    if (!a) return nomCourt(o.id);
    if (o.id === "parcelle") return nomCourt(o.id) + " : " + n1(a.quantite) + " × " + NOMS[a.rarete];
    if (o.id === "badge") return nomCourt(o.id) + " : " + n1(a.quantite) + " (" + n1(b0) + " → " + n1(b0 + a.quantite) + ", +" + Math.round(bonusBadges(b0 + a.quantite) * 100) + " %)";
    if (o.id === "amelioration") return nomCourt(o.id) + " : " + n1(a.quantite) + " × " + NOMS[a.rarete] + " → " + NOMS.legendaire;
    return nomCourt(o.id) + " : " + modele("{0} parcelles → ×{1} (au lieu de ×{2})", n1(o.k), fmt(o.mApres), fmt(o.mAvant));
  };
  const raison = o => ({
    prix: () => tr("indique le prix d’une parcelle sur la page Mon compte"),
    aucune: () => modele("tu n’as aucune parcelle {0}", NOMS[o.rareteUp]),
    vide: () => tr("tu n’as pas encore de parcelle"),
    manuel: () => tr("le multiplicateur est saisi à la main (Mes stats) : il n’y a pas de palier"),
    aucun: () => tr("pas de palier de boost suivant")
  })[o.raison]();

  const afficherAchat = () => {
    const r = analyserAchats(etat, budget, { rarete: $("#achat-rarete").value, rareteUp: $("#achat-up").value });
    $("#achat-prix").textContent = r.prix > 0
      ? modele("Prix d’une parcelle : {0} Atlas Bucks (modifiable sur la page Mon compte). Badge : {1} AB. Amélioration Légendaire : {2} AB.", n1(r.prix), n1(COUT_BADGE), n1(COUT_LEGENDAIRE))
      : tr("Le prix d’une parcelle est à 0 : indique-le sur la page Mon compte.");
    const possibles = r.options.filter(o => o.possible).length;
    let html = "<div class='carte'><h2>" + tr("📊 Classement des achats") + "</h2>";
    if (r.budget <= 0) html += "<div class='info'>" + tr("Indique une somme d’Atlas Bucks à dépenser.") + "</div>";
    else if (r.meilleur) html += modele("<div class='succes'>🏆 Meilleur achat pour {0} Atlas Bucks : <b>{1}</b> — {2} par jour.</div>", n1(r.budget), libelle(r.meilleur), gain(r.meilleur.gainJour));
    else if (possibles) html += modele("<div class='info'>Avec {0} Atlas Bucks, aucun des achats possibles n’augmente ton revenu.</div>", n1(r.budget));
    else {
      const moins = Math.min(...r.options.filter(o => o.coutUnit > 0).map(o => o.coutUnit));
      html += isFinite(moins) ? modele("<div class='info'>{0} Atlas Bucks ne suffisent pour aucun de ces achats : le moins cher en demande {1}.</div>", n1(r.budget), n1(moins))
        : "<div class='info'>" + tr("Aucun achat n’est possible avec tes réglages actuels.") + "</div>";
    }
    // une carte par achat, classées du meilleur au moins bon (🔒 = impossible avec cette somme) ; la meilleure est surlignée
    let rang = 0;
    const metrique = (titre, valeur) => "<div><div class='gris'>" + titre + "</div><b>" + valeur + "</b></div>";
    html += r.options.map((o, i) => "<div class='achat-carte" + (r.meilleur && i === 0 ? " choisi" : "") + (o.possible ? "" : " grise") + "'>" +
      "<div class='achat-tete'><span class='achat-rang'>" + (o.possible ? ++rang : "🔒") + "</span><b>" + libelle(o) + "</b></div>" +
      (o.sansMetriques ? "" : "<div class='achat-metr'>" + metrique(tr("Coût"), n1(o.cout) + " AB") + metrique(tr("Gain par jour"), gain(o.gainJour)) +
        metrique(tr("Gain par jour pour 100 AB"), signe(o.gainPar100) + usd(Math.abs(o.gainPar100))) + metrique(tr("Remboursé en"), duree(o.remboursementSec)) + "</div>") + "</div>").join("");
    const notes = [];
    for (const o of r.options) {
      if (o.raison) notes.push([o.id, raison(o)]);
      else if (!o.possible && r.budget > 0) notes.push([o.id, modele("il te manque {0} Atlas Bucks", n1(o.manque))]);
      if (o.sansLoyer) notes.push([o.id, tr("tu n’as pas de parcelle : un badge ne rapporte rien sans loyer")]);
      if (o.gainSec !== undefined) notes.push([o.id, modele("+{0} par seconde pour chaque parcelle améliorée (hors boost)", usd(o.gainSec))]);
    }
    if (notes.length) html += "<ul>" + notes.map(x => "<li><b>" + nomCourt(x[0]) + "</b> : " + x[1] + "</li>").join("") + "</ul>";
    for (const o of r.options) {       // palier de boost franchi : avertissement si le revenu total baisse (comme sur la page Objectif)
      if (o.sansMetriques) continue;
      if (o.baisse) html += modele("<div class='alerte'>⚠️ {0} : tu passes de ×{1} à ×{2} et ton revenu total baisse de {3} par jour.</div>", nomCourt(o.id), fmt(o.mAvant), fmt(o.mApres), usd(-o.gainJour));
      else if (o.palier) html += modele("<div class='info'>🎬 {0} : tu passes de ×{1} à ×{2} ; ton revenu total augmente quand même de {3} par jour.</div>", nomCourt(o.id), fmt(o.mAvant), fmt(o.mApres), usd(o.gainJour));
    }
    html += tr("<p class='gris'>Estimation : les prix et les taux peuvent changer, vérifie dans l’app. Les gains tiennent compte de ton boost (et des Super Rent Boost si tu les as cochés), pas des gains annexes.</p>") + "</div>";
    $("#achat-resultat").innerHTML = html;
  };
  champ.addEventListener("input", () => { budget = Math.max(0, +champ.value || 0); afficherAchat(); });
  $("#achat-rarete").addEventListener("change", afficherAchat);
  $("#achat-up").addEventListener("change", afficherAchat);

  // --- Simulateur « Et si… » : une copie de l'état, modifiée ici seulement ---
  let sim = copieSimulation(etat);
  const ecartArgent = (x, y, f) => {
    const d = y - x, pct = x > 0 ? (y / x - 1) * 100 : null;
    return signe(d) + f(Math.abs(d)) + (pct === null ? "" : " (" + signe(pct) + n1(Math.abs(pct)) + " %)");
  };
  const afficherSim = () => {
    const c = comparerSimulation(etat, sim), a = c.actuel, b = c.simule, dollars = [[tr("📅 Par jour"), "jour"], [tr("🗓️ Par mois (30 j)"), "mois"], [tr("📆 Par an"), "an"]];
    const ligneNb = (titre, x, y) => [titre, n1(x), n1(y), signe(y - x) + n1(Math.abs(y - x))];
    const lignes = [ligneNb(tr("🌍 Parcelles"), a.n, b.n), ligneNb(tr("🏅 Badges"), a.badges, b.badges), ligneNb(tr("⏱️ Heures de boost par jour"), a.heures, b.heures),
      [tr("🚀 Multiplicateur"), "×" + fmt(a.m), "×" + fmt(b.m), signe(b.m - a.m) + fmt(Math.abs(b.m - a.m))]]
      .concat(dollars.map(([titre, cle]) => [titre, usd(a[cle]), usd(b[cle]), ecartArgent(a[cle], b[cle], usd)]));
    if (EUROS_ACTIFS) lignes.push([tr("🗓️ Par mois (€)"), eur(a.mois / t), eur(b.mois / t), ecartArgent(a.mois / t, b.mois / t, eur)]);
    $("#sim-resultat").innerHTML = "<div class='table-compacte'>" + tableau(["", tr("Actuel"), tr("Simulé"), tr("Écart")], lignes) + "</div>";
  };
  const remplirSim = () => {
    for (const k of Object.keys(TAUX)) $("#sim-" + k).value = valeurChamp(sim.n[k]);
    $("#sim-badges").value = valeurChamp(sim.badges);
    $("#sim-pays").value = sim.paysBoost;
    $("#sim-heures").value = sim.heures; $("#sim-hv").textContent = sim.heures;
  };
  for (const k of Object.keys(TAUX)) {
    const el = $("#sim-" + k);
    initChamp(el);
    el.addEventListener("input", () => { sim.n[k] = Math.min(1e7, Math.max(0, Math.floor(+el.value || 0))); afficherSim(); });
  }
  initChamp($("#sim-badges"));
  $("#sim-badges").addEventListener("input", e => { sim.badges = Math.min(10000, Math.max(0, Math.floor(+e.target.value || 0))); afficherSim(); });
  $("#sim-pays").innerHTML = optionsPays();
  $("#sim-pays").addEventListener("change", e => { if (e.target.value === ID_PERSO || IDS_PAYS.includes(e.target.value)) { sim.paysBoost = e.target.value; afficherSim(); } });
  $("#sim-heures").addEventListener("input", e => { sim.heures = +e.target.value; $("#sim-hv").textContent = e.target.value; afficherSim(); });
  $("#sim-reset").addEventListener("click", () => { sim = copieSimulation(etat); remplirSim(); afficherSim(); });
  remplirSim();
  afficherAchat();
  afficherSim();
}

// ===== Fond animé : billets et pièces qui tombent (thème normal) =====
// Désactivé par défaut. Dessiné derrière le contenu, net sur les écrans haute densité, en pause quand l'onglet est caché.
const argent = { cv: null, ctx: null, items: [], raf: 0, dpr: 1, w: 0, h: 0 };
const SYMBOLES = ["💵", "💵", "💵", "💸", "🪙", "🪙"];
function tailleCanvas(o) {
  o.dpr = Math.min(window.devicePixelRatio || 1, 2); o.w = window.innerWidth; o.h = window.innerHeight;
  o.cv.width = Math.round(o.w * o.dpr); o.cv.height = Math.round(o.h * o.dpr);
}
function effacerCanvas(o) {
  if (!o.ctx) return;
  o.ctx.setTransform(1, 0, 0, 1, 0, 0);
  o.ctx.clearRect(0, 0, o.cv.width, o.cv.height);
}
function initArgent() {
  const cv = document.createElement("canvas");
  cv.id = "fond-argent";
  cv.setAttribute("aria-hidden", "true");
  document.body.appendChild(cv);
  argent.cv = cv; argent.ctx = cv.getContext("2d");
  tailleCanvas(argent);
  window.addEventListener("resize", () => tailleCanvas(argent));
}
function boucleArgent() {
  const ctx = argent.ctx, w = argent.w, h = argent.h;
  ctx.setTransform(argent.dpr, 0, 0, argent.dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.globalAlpha = 0.55; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const f of argent.items) {
    f.y += f.vy; f.phase += 0.012; f.x += Math.sin(f.phase) * 0.7; f.rot += f.vr;
    if (f.y > h + 40) { f.y = -40; f.x = Math.random() * w; }
    ctx.save();
    ctx.translate(f.x, f.y); ctx.rotate(f.rot);
    ctx.font = f.s + "px sans-serif";
    ctx.fillText(f.sym, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  argent.raf = requestAnimationFrame(boucleArgent);
}
function demarrerArgent() {
  if (argent.raf || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const n = window.innerWidth < 700 ? 12 : 26;
  argent.items = Array.from({ length: n }, () => ({
    x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight,
    s: 22 + Math.random() * 16, vy: 0.7 + Math.random() * 1.1, vr: (Math.random() - 0.5) * 0.03,
    rot: Math.random() * 6.28, phase: Math.random() * 6.28, sym: SYMBOLES[Math.floor(Math.random() * SYMBOLES.length)]
  }));
  boucleArgent();
}
function arreterArgent() {
  cancelAnimationFrame(argent.raf);
  argent.raf = 0;
  effacerCanvas(argent);
}
// Un seul fond à la fois : neige en mode Noël, sinon billets (si activé)
function majFond() {
  if (etat.noel) { arreterArgent(); demarrerNeige(); }
  else { arreterNeige(); if (etat.argent) demarrerArgent(); else arreterArgent(); }
  const b = $("#btn-argent");
  if (b) {
    b.setAttribute("aria-pressed", etat.argent ? "true" : "false");
    b.title = etat.noel ? tr("En mode Noël, la neige remplace les billets") : (etat.argent ? tr("Fond animé activé : clique pour le couper") : tr("Activer le fond animé (billets et pièces)"));
  }
}

// ===== Mode Noël =====
const NOEL_EMOJIS = { stats: "🎅", revenus: "🎁", objectif: "🌟", achat: "🛷", evolution: "⛄", boost: "🔔", badges: "⭐", compte: "🧦", succes: "🏆", euros: "💶", faq: "🦌", infos: "📜" };

function construireNav() {
  $("#nav").innerHTML = LIENS.map(l => {
    const lab = etat.noel ? NOEL_EMOJIS[l[0]] + l[2].slice(l[2].indexOf(" ")) : l[2];
    return "<a href='" + l[1] + "'" + (l[0] === page ? " class='actif'" : "") + ">" + lab + "</a>";
  }).join("");
}
function majPied() {
  const p = $("#pied");
  if (!p) return;
  p.innerHTML = etat.noel
    ? tr("<div class='pied-logo'>🎄</div><div class='pied-titre'>Joyeux Noël !</div>") +
      tr("<div class='pied-texte'>Que tes loyers tombent aussi dru que les flocons ❄️</div>") +
      tr("<div class='pastilles'><span>🎁 Mode Noël</span><span>✨ v") + VERSION + "</span><span>📍 " + nomPays() + "</span><span>📅 " + msgBoost("Taux vérifiés le {0}", dateFr(DATE_DONNEES)) + tr("</span><span>💾 Données dans ton navigateur</span><span>⚠️ Non officiel</span></div>") +
      tr("<div class='pied-signature'>Fait avec ❤️💚 pour les propriétaires virtuels</div>")
    : tr("<div class='pied-logo'>🌍</div><div class='pied-titre'>Calculateur Atlas Earth</div>") +
      tr("<div class='pied-texte'>Suis ton empire de parcelles, ton loyer et tes boosts, seconde après seconde.</div>") +
      "<div class='pastilles'><span>✨ v" + VERSION + "</span><span>📍 " + nomPays() + "</span><span>📅 " + msgBoost("Taux vérifiés le {0}", dateFr(DATE_DONNEES)) + tr("</span><span>💾 Données dans ton navigateur</span><span>⚠️ Non officiel</span></div>") +
      tr("<div class='pied-signature'>Fait avec 💚 pour les propriétaires virtuels</div>");
}

// Neige : flocons dessinés sur un canvas plein écran (ne bloque pas la souris)
const neige = { cv: null, ctx: null, flocons: [], raf: 0, dpr: 1, w: 0, h: 0 };
function initNeige() {
  const cv = document.createElement("canvas");
  cv.id = "neige";
  document.body.appendChild(cv);
  cv.setAttribute("aria-hidden", "true");
  neige.cv = cv; neige.ctx = cv.getContext("2d");
  tailleCanvas(neige);
  window.addEventListener("resize", () => tailleCanvas(neige));
}
function boucleNeige() {
  const ctx = neige.ctx, w = neige.w, h = neige.h;
  ctx.setTransform(neige.dpr, 0, 0, neige.dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const f of neige.flocons) {
    f.y += f.vy; f.phase += 0.015; f.x += Math.sin(f.phase) * 0.6 + f.vx;
    if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
    if (f.x > w + 10) f.x = -10;
    if (f.x < -10) f.x = w + 10;
    if (f.glyphe) {
      ctx.font = (10 + f.r * 3) + "px sans-serif";
      ctx.fillStyle = "#9cc3ee";
      ctx.fillText("❄", f.x, f.y);
    } else {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, 6.283);
      ctx.fillStyle = "rgba(255,255,255,.95)";
      ctx.shadowColor = "rgba(70,110,160,.55)";
      ctx.shadowBlur = 5;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  neige.raf = requestAnimationFrame(boucleNeige);
}
function demarrerNeige() {
  if (neige.raf || document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const n = window.innerWidth < 700 ? 35 : 80;
  neige.flocons = Array.from({ length: n }, () => ({
    x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight,
    r: 1.5 + Math.random() * 3, vy: 0.6 + Math.random() * 1.4, vx: Math.random() * 0.4 - 0.2,
    phase: Math.random() * 6.28, glyphe: Math.random() < 0.35
  }));
  boucleNeige();
}
function arreterNeige() {
  cancelAnimationFrame(neige.raf);
  neige.raf = 0;
  effacerCanvas(neige);
}
function appliquerNoel() {
  document.documentElement.classList.toggle("noel", !!etat.noel);
  const b = $("#btn-noel");
  if (b) {
    b.setAttribute("aria-pressed", etat.noel ? "true" : "false");
    b.title = etat.noel ? tr("Mode Noël activé : clique pour revenir au thème normal") : tr("Activer le mode Noël");
  }
  majFond();
  const h1 = $(".barre h1");
  if (h1) {
    const titre = etat.noel ? tr("🎄 Atlas Earth – Spécial Noël 🎅") : tr("🌍 Calculateur Atlas Earth"), i = titre.indexOf(" ");
    h1.innerHTML = "<span>" + titre.slice(0, i) + "</span><span class='h1-texte'>" + titre.slice(i) + "</span>";   // sur mobile : seul l'emoji reste visible
    h1.setAttribute("aria-label", titre);
  }
  const ic = document.querySelector("link[rel=icon]");
  if (ic) ic.href = "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>" + (etat.noel ? "🎄" : "🌍") + "</text></svg>";
  construireNav();
  majPied();
}

// Drapeau d'un succès à date (ex. image de bilan générée) : enregistré une fois, jamais retiré
function marquerDrapeau(nom) {
  synchroniser();
  if (etat.drapeaux[nom]) return;
  etat.drapeaux[nom] = true; sauver(); verifierSucces();
}

// ===== Étape 11 : hors ligne (PWA) et mises à jour =====
// Bandeau « nouvelle version » : le service worker a pris la main avec des fichiers plus récents ; la page affichée est encore l’ancienne jusqu’au rechargement.
function afficherBandeauMaj() {
  if (document.getElementById("bandeau-maj")) return;
  const r = document.createElement("div");
  r.id = "bandeau-maj"; r.className = "info rappel"; r.setAttribute("role", "status");
  r.innerHTML = "<span>🆕 " + tr("Nouvelle version disponible.") + "</span><button type='button' id='maj-recharger'>" + tr("Recharger") + "</button>";
  $("main").insertBefore(r, $("main").firstChild);
  $("#maj-recharger").addEventListener("click", () => location.reload());
}
// Le service worker est à la racine du site (service-worker.js) : chemin relatif et périmètre « ./ », donc limité au dossier du site sur GitHub Pages.
// Il ne fonctionne qu’en https (ou localhost) ; sans lui le site marche normalement.
function enregistrerServiceWorker() {
  if (!("serviceWorker" in navigator) || !(location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) return;
  const avaitUnControleur = !!navigator.serviceWorker.controller;       // faux à la toute première visite : pas de bandeau quand le service worker s’installe pour la première fois
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (avaitUnControleur) afficherBandeauMaj(); });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js", { scope: "./", updateViaCache: "none" }).then(reg => {
      reg.update().catch(() => {});                                      // cherche une nouvelle version à chaque ouverture…
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });   // …et quand on revient sur l’onglet
    }).catch(() => {});
  });
}

// ===== Étape 9 : FAQ, « d’où vient ce chiffre ? », bandeau de changement de données =====
// FAQ : le contenu (js/faq.js, sans aucun chiffre écrit en dur) est construit ici ; tous les textes viennent du site, jamais de l’utilisateur.
function initFaq() {
  const entrees = faqEntrees();
  $("#faq-contenu").innerHTML = "<div class='carte faq'><p class='gris'>" + tr("Définitions courtes des mots du jeu. Les chiffres viennent des données du calculateur (page Infos) et peuvent changer : vérifie toujours dans l’app.") + "</p><dl>" +
    entrees.map(f => "<dt id='faq-" + f.id + "'>" + f.titre + "</dt><dd><p>" + f.texte + "</p>" + (f.liste.length ? "<ul>" + f.liste.map(x => "<li>" + x + "</li>").join("") + "</ul>" : "") + (f.suite ? "<p>" + f.suite + "</p>" : "") + "</dd>").join("") +
    "</dl></div><div class='carte'><h2>" + tr("📚 Pour aller plus loin") + "</h2><ul><li><a href='infos.html'>" + tr("Sources et date de vérification des données (page Infos)") + "</a></li><li><a href='" + URL_AIDE + "' target='_blank' rel='noopener'>" + tr("Centre d’aide Atlas Earth") + "</a></li></ul></div>";
}
// « D’où vient ce chiffre ? » : une infobulle accessible (bouton ⓘ au clavier et au toucher) à côté du titre des cartes de résultat principales, avec la formule en une phrase.
const n2 = v => v.toLocaleString(loc(), { maximumFractionDigits: 2 });
function aidesDeLaPage() {
  return ({
    revenus: [["#t-base", "Loyer de base par seconde = somme, pour chaque rareté, du nombre de parcelles × son taux (page Infos), puis × (1 + le bonus de tes badges). Avec h heures de boost par jour : (24 − h) heures au loyer de base et h heures au loyer × le multiplicateur de ton palier."]],
    objectif: [["#but-equiv", "Ton objectif est converti en dollars par jour, puis on cherche le plus petit nombre de parcelles qui le rapporte avec ton mélange de raretés, tes badges, tes heures de boost et le multiplicateur de chaque palier du pays choisi."]],
    compte: [["#valeur", "Atlas Bucks investis = (parcelles − gratuites) × prix d’une parcelle + (badges − gratuits) × {0} AB + améliorations Légendaire × {1} AB. Valeur au loyer converti : {2} $ par AB ; valeur d’achat : environ {3} $ par AB.", n2(COUT_BADGE), n2(COUT_LEGENDAIRE), n2(AB_USD_BAS), n2(AB_USD_HAUT)],
      ["#obj-resultat", "Loyer estimé = loyer saisi + revenu par seconde (figé au moment de la saisie) × secondes écoulées depuis. Le temps restant = ce qu’il reste à gagner ÷ ton revenu par seconde actuel."]],
    euros: [["#eur", "Chaque montant en dollars est divisé par le taux de change saisi (1 € = … $). La valeur du compte compte les Atlas Bucks investis au prix d’achat d’environ {0} $ l’unité.", n2(AB_USD_HAUT)]],
    achat: [["#achat-budget", "Chaque achat est simulé sur une copie de ton compte : gain par jour = revenu après − revenu avant (boost et badges compris). Le classement trie par gain par jour pour 100 AB dépensés ; le remboursement = coût converti à environ {0} $ par AB ÷ gain par jour.", n2(AB_USD_HAUT)]]
  })[page] || [];
}
function initAides() {
  aidesDeLaPage().forEach(([sel, cle, ...v], i) => {
    const cible = $(sel), carte = cible && cible.closest(".carte"), titre = carte && carte.querySelector("h2");
    if (!titre) return;
    const id = "aide-" + page + "-" + i, nom = tr("D’où vient ce chiffre ?");
    titre.insertAdjacentHTML("beforeend", "<button type='button' class='aide' aria-expanded='false' aria-controls='" + id + "' aria-label='" + nom + "' title='" + nom + "'>ⓘ</button>");
    titre.insertAdjacentHTML("afterend", "<p class='aide-texte' id='" + id + "' hidden>" + msgBoost(cle, ...v) + "</p>");
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest(".aide");
  if (!b) return;
  const t = document.getElementById(b.getAttribute("aria-controls")), ouvrir = t.hidden;
  t.hidden = !ouvrir; b.setAttribute("aria-expanded", ouvrir ? "true" : "false");
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  document.querySelectorAll(".aide[aria-expanded=true]").forEach(b => { document.getElementById(b.getAttribute("aria-controls")).hidden = true; b.setAttribute("aria-expanded", "false"); });
});
// Bandeau « données mises à jour » : une seule fois, après un changement de VERSION_DONNEES entre deux visites (jamais pour un nouveau visiteur).
function afficherBandeauDonnees() {
  synchroniser();
  const d = donneesChangees();
  if (!d) return;
  etat.versionDonnees = VERSION_DONNEES; sauver();           // mémorisée tout de suite : le bandeau ne revient pas
  if (d === "premiere") return;
  const r = document.createElement("div");
  r.id = "bandeau-donnees"; r.className = "info rappel"; r.setAttribute("role", "status");
  r.innerHTML = "<span>🔄 " + msgBoost("Les taux ou paliers ont été mis à jour ({0}). Tes résultats ont pu changer.", dateFr(DATE_DONNEES)) + "</span><a href='infos.html'>" + tr("Voir la page Infos") + "</a><button type='button' id='donnees-fermer' aria-label='" + tr("Fermer le rappel") + "'>✕</button>";
  $("main").insertBefore(r, $("main").firstChild);
  $("#donnees-fermer").addEventListener("click", () => r.remove());
}

// ===== Étape 8 : thème sombre, bandeau de Noël, rappel de retrait =====
const requeteSombre = window.matchMedia("(prefers-color-scheme: dark)");
function appliquerTheme() {
  document.documentElement.classList.toggle("sombre", themeSombre(etat.theme, requeteSombre.matches));
  const b = $("#btn-theme");
  if (b) {
    const titre = tr({ auto: "Thème automatique (suit ton appareil) : clique pour choisir le thème clair", clair: "Thème clair : clique pour choisir le thème sombre", sombre: "Thème sombre : clique pour revenir au thème automatique" }[etat.theme]);
    b.title = titre; b.setAttribute("aria-label", titre); b.setAttribute("aria-pressed", etat.theme === "auto" ? "false" : "true");
    b.firstChild.nodeValue = { auto: "🌓", clair: "☀️", sombre: "🌙" }[etat.theme] + " ";
  }
}
// Bandeau de Noël (1–26 décembre) : il reste affiché tant que tu n’as pas répondu ; la réponse est mémorisée pour l’année. Rien n’est activé sans ton clic.
function afficherBandeauNoel() {
  if (!noelProposable()) return;
  const r = document.createElement("div");
  r.id = "bandeau-noel"; r.className = "info rappel"; r.setAttribute("role", "status");
  r.innerHTML = "<span>🎄 " + tr("C’est le mois de Noël ! Veux-tu activer le mode Noël ?") + "</span><button type='button' id='noel-oui'>" + tr("Activer le mode Noël") + "</button><button type='button' id='noel-non'>" + tr("Non merci") + "</button>";
  $("main").insertBefore(r, $("main").firstChild);
  const repondre = oui => { synchroniser(); etat.noelPropose = new Date().getFullYear(); if (oui) etat.noel = true; sauver(); r.remove(); if (oui) appliquerNoel(); };
  $("#noel-oui").addEventListener("click", () => repondre(true));
  $("#noel-non").addEventListener("click", () => repondre(false));
}
// Rappel de retrait : pas de serveur, donc la vérification se fait seulement quand une page du site est ouverte (toutes les 30 s).
function afficherToast(emoji, titre, corps) {
  let zone = document.getElementById("toasts");
  if (!zone) { zone = document.createElement("div"); zone.id = "toasts"; document.body.appendChild(zone); }
  const d = document.createElement("div");
  d.className = "toast"; d.setAttribute("role", "status");
  d.innerHTML = "<span class='toast-emoji'>" + emoji + "</span><div><b>" + titre + "</b><div class='gris'>" + corps + "</div></div>";   // textes du site et montants formatés seulement
  zone.appendChild(d);
  setTimeout(() => d.remove(), 9000);
}
function verifierRappelRetrait() {
  synchroniser();                                   // un autre onglet a peut-être déjà prévenu
  if (!rappelRetraitDu()) return;
  etat.rappelFait = signatureRappel(); sauver();
  const titre = tr("🎉 Objectif de retrait atteint !"), corps = msgBoost("Ton loyer estimé atteint {0} : tu peux passer à l’action dans l’app.", usd(+etat.objectif || 0));
  if (typeof Notification !== "undefined" && Notification.permission === "granted") { try { new Notification(titre, { body: corps, tag: "ae-retrait" }); } catch (e) {} }   // certains navigateurs mobiles refusent : le message dans la page reste
  afficherToast("🔔", titre, corps);
}
function initRappelRetrait() {
  const carte = document.createElement("div");
  carte.className = "carte"; carte.id = "carte-rappel";
  carte.innerHTML = "<h2>" + tr("🔔 Rappel de retrait") + "</h2><p class='gris'>" + tr("Le site peut te prévenir quand ton loyer estimé atteint ton objectif de retrait. Il n’y a pas de serveur : la notification ne part que si une page du site est ouverte dans ton navigateur (même en arrière-plan). Tu es prévenu une seule fois par objectif.") +
    "</p><p><button type='button' id='rappel-bascule'></button></p><p class='gris' id='rappel-statut' role='status' aria-live='polite'></p>";
  $("#obj-resultat").closest(".carte").insertAdjacentElement("afterend", carte);
  const permission = () => typeof Notification !== "undefined" ? Notification.permission : "indisponible";
  const maj = () => {
    $("#rappel-bascule").textContent = etat.rappelRetrait ? tr("Désactiver le rappel") : tr("Activer le rappel");
    const p = permission();
    $("#rappel-statut").textContent = !etat.rappelRetrait ? tr("Rappel désactivé.")
      : p === "denied" ? tr("Notifications bloquées dans ton navigateur : le rappel s’affichera seulement dans la page.")
      : p === "indisponible" ? tr("Ce navigateur ne gère pas les notifications : le rappel s’affichera seulement dans la page.") : tr("Rappel activé.");
  };
  $("#rappel-bascule").addEventListener("click", async () => {
    const activer = !etat.rappelRetrait;
    if (activer && permission() === "default") { try { await Notification.requestPermission(); } catch (e) {} }   // la demande n’a lieu qu’à ce clic
    synchroniser(); etat.rappelRetrait = activer; sauver(); maj(); verifierRappelRetrait();
  });
  maj();
}

// ===== Étape 7 : téléchargement, rappel de sauvegarde, taux du jour =====
function telecharger(nom, blob) {
  const url = URL.createObjectURL(blob), lien = document.createElement("a");
  lien.href = url; lien.download = nom;
  document.body.appendChild(lien); lien.click(); lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const datePourNom = () => { const d = new Date(); return zero(d.getDate()) + "-" + zero(d.getMonth() + 1) + "-" + d.getFullYear(); };
function masquerRappel() { const r = $("#rappel"); if (r) r.remove(); }
// Bandeau discret et fermable en haut de la page (textes fixes du site, aucune donnée de l'utilisateur)
function afficherRappel() {
  masquerRappel();
  if (!rappelSauvegardeDu()) return;
  const r = document.createElement("div");
  r.id = "rappel"; r.className = "info rappel"; r.setAttribute("role", "status");
  r.innerHTML = "<span>💾 " + tr("Pense à sauvegarder tes données") + "</span><button type='button' id='rappel-sauver'>" + tr("Sauvegarder maintenant") + "</button><button type='button' id='rappel-fermer' aria-label='" + tr("Fermer le rappel") + "'>✕</button>";
  $("main").insertBefore(r, $("main").firstChild);
  $("#rappel-sauver").addEventListener("click", exporter);
  $("#rappel-fermer").addEventListener("click", () => { synchroniser(); etat.rappelFerme = new Date().toISOString(); sauver(); masquerRappel(); });
}
// Page Euros : taux du jour, uniquement quand on clique (aucun appel au chargement ; aucune donnée envoyée, simple requête GET)
function initTaux(apres) {
  const bouton = $("#btn-taux"), statut = $("#taux-statut"), champ = $("#eur");
  const montrer = (msg, erreur) => { statut.textContent = msg; statut.className = erreur ? "alerte" : "gris"; };
  const majStatut = () => montrer(etat.eurDate
    ? msgBoost("Taux du {0} : 1 € = {1} $ (source : Frankfurter, taux de référence de la Banque centrale européenne).", dateFr(etat.eurDate + "T12:00:00"), fmt(+etat.eur))
    : tr("Taux saisi à la main (ou valeur de départ). Rien n’est envoyé ni demandé tant que tu ne cliques pas sur le bouton."));
  champ.addEventListener("input", () => { etat.eurDate = null; sauver(); majStatut(); });
  bouton.addEventListener("click", async () => {
    bouton.disabled = true; montrer(tr("Récupération du taux…"));
    const ctrl = new AbortController(), minuterie = setTimeout(() => ctrl.abort(), 8000);
    try {
      const rep = await fetch(API_TAUX_EUR, { signal: ctrl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!rep.ok) throw new Error("http " + rep.status);
      const r = lireTauxFrankfurter(await rep.json());
      if (!r) throw new Error("format");
      synchroniser(); etat.eur = r.taux; etat.eurDate = r.date; sauver();
      champ.value = valeurChamp(etat.eur); apres(); majStatut();
    } catch (e) {
      montrer(tr("Impossible de récupérer le taux (hors ligne ou service indisponible). Ton taux actuel est conservé : tu peux le saisir à la main."), true);
    } finally { clearTimeout(minuterie); bouton.disabled = false; }
  });
  majStatut();
}

// ===== Sauvegarde et import =====
function exporter() {
  const d = new Date(), j = String(d.getDate()).padStart(2, "0"), m = String(d.getMonth() + 1).padStart(2, "0");
  const nom = "sauvegarde-atlas-earth-du-" + j + "-" + m + "-" + d.getFullYear() + ".json";
  synchroniser();
  etat.nbSauvegardes = (etat.nbSauvegardes || 0) + 1;
  etat.derniereSauvegarde = d.toISOString();
  sauver();
  const copie = Object.assign({}, etat);
  delete copie.menu;
  const contenu = JSON.stringify({ appli: "atlas-earth-calculateur", version: VERSION, date: d.toISOString(), donnees: copie }, null, 2);
  const lien = document.createElement("a");
  lien.href = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
  masquerRappel();
}
function importer(texte) {
  try {
    const obj = JSON.parse(texte);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error("format");
    const d = obj.donnees && typeof obj.donnees === "object" && !Array.isArray(obj.donnees) ? obj.donnees : obj;
    if (!d.n || typeof d.n !== "object") throw new Error("format");
    if (!confirm(tr("Remplacer tes données actuelles par celles de la sauvegarde ?"))) return;
    const rapport = { rejets: 0 };
    Object.assign(etat, etatDepuisSauvegarde(d, etat, rapport));   // valeurs valides seulement, défauts pour le reste, migration au schéma actuel
    sauver();
    if (rapport.rejets) alert(tr("Import terminé : {0} valeur(s) invalide(s) ignorée(s).").replace("{0}", () => String(rapport.rejets)));
    location.reload();
  } catch (e) {
    alert(tr("Ce fichier n’est pas une sauvegarde valide du calculateur."));
  }
}

// Bouton de langue (le texte du bouton indique la langue vers laquelle on bascule)
function boutonLangue() {
  return LANG === "en"
    ? "<button id='btn-langue' title='Passer en français'>🌐 <span class='txt'>Français</span></button>"
    : "<button id='btn-langue' title='Switch to English'>🌐 <span class='txt'>English</span></button>";
}

// ===== Démarrage : menu + page courante =====
// LIENS (les pages du menu) est défini dans data.js
const page = document.body.dataset.page;
traduirePage();
construireNav();

// Menu de gauche : sur ordinateur il est ouvert par défaut et le choix est mémorisé ;
// sur mobile (≤ 700 px) il est toujours fermé au chargement, sans lire ni écrire etat.menu.
const petitEcran = window.matchMedia("(max-width: 700px)");
document.body.insertAdjacentHTML("beforeend", "<div id='fond-menu'></div>");
function ouvrirMenu(ouvert) {
  document.body.classList.toggle("menu-ouvert", ouvert);
  $("#btn-menu").setAttribute("aria-expanded", ouvert ? "true" : "false");
}
function menuParDefaut() { return petitEcran.matches ? false : (etat.menu === null || etat.menu === undefined ? true : !!etat.menu); }
function basculerOutils(ouvrir) {
  const o = $("#outils"), v = ouvrir === undefined ? !o.classList.contains("ouvert") : ouvrir;
  o.classList.toggle("ouvert", v);
  $("#btn-outils").setAttribute("aria-expanded", v ? "true" : "false");
}
$("#btn-menu").setAttribute("aria-controls", "menu");
ouvrirMenu(menuParDefaut());
$("#btn-menu").addEventListener("click", e => {
  e.stopPropagation();
  const ouvert = !document.body.classList.contains("menu-ouvert");
  ouvrirMenu(ouvert);
  if (!petitEcran.matches) { etat.menu = ouvert; sauver(); }
});
$("#nav").addEventListener("click", e => { if (petitEcran.matches && e.target.closest("a")) ouvrirMenu(false); });
$("#fond-menu").addEventListener("click", () => ouvrirMenu(false));
document.addEventListener("click", e => {          // clic à côté : ferme le menu (mobile) et le panneau des boutons
  if (petitEcran.matches && document.body.classList.contains("menu-ouvert") && !e.target.closest("#menu, #btn-menu")) ouvrirMenu(false);
  if (!e.target.closest("#outils")) basculerOutils(false);
});
document.addEventListener("keydown", e => { if (e.key === "Escape") { if (petitEcran.matches) ouvrirMenu(false); basculerOutils(false); } });
petitEcran.addEventListener("change", () => ouvrirMenu(menuParDefaut()));

// Boutons en haut à droite (sur mobile : regroupés derrière ⚙️)
$("#outils").innerHTML =
  "<button id='btn-outils' aria-expanded='false' aria-controls='outils-panneau' aria-label='" + tr("Réglages et options") + "' title='" + tr("Réglages et options") + "'>⚙️</button>" +
  "<div id='outils-panneau'>" + boutonLangue() +
  tr("<button id='btn-theme'>🌓 <span class='txt'>Thème</span></button>") +
  tr("<button id='btn-noel'>🎄 <span class='txt'>Noël</span></button>") +
  tr("<button id='btn-argent'>💸 <span class='txt'>Fond</span></button>") +
  tr("<button id='btn-curseur'>🌍 <span class='txt'>Curseur</span></button>") +
  tr("<button id='btn-sauver' title='Télécharger une sauvegarde'>💾 <span class='txt'>Sauvegarder</span></button>") +
  tr("<button id='btn-importer' title='Importer une sauvegarde'>📂 <span class='txt'>Importer</span></button>") +
  "<input type='file' id='fichier' accept='.json,application/json' hidden></div>";
$("#btn-outils").addEventListener("click", () => basculerOutils());
$("#btn-curseur").addEventListener("click", () => { etat.curseur = !etat.curseur; sauver(); appliquerCurseur(); });
appliquerCurseur();
window.addEventListener("pagehide", () => enregistrerPoint());
$("#btn-theme").addEventListener("click", () => { etat.theme = themeSuivant(etat.theme); sauver(); appliquerTheme(); verifierSucces(); });
requeteSombre.addEventListener("change", appliquerTheme);
$("#btn-noel").addEventListener("click", () => { etat.noel = !etat.noel; sauver(); appliquerNoel(); });
$("#btn-argent").addEventListener("click", () => { etat.argent = !etat.argent; sauver(); majFond(); });
$("#btn-langue").addEventListener("click", () => { synchroniser(); etat.changementsLangue = (etat.changementsLangue || 0) + 1; etat.lang = LANG === "en" ? "fr" : "en"; sauver(); location.reload(); });   // le succès « Polyglotte » est vérifié au rechargement
$("#btn-sauver").addEventListener("click", exporter);
$("#btn-importer").addEventListener("click", () => $("#fichier").click());
$("#fichier").addEventListener("change", e => {
  const f = e.target.files[0];
  if (f) { const r = new FileReader(); r.onload = () => importer(r.result); r.readAsText(f); }
  e.target.value = "";
});

$("main").insertAdjacentHTML("beforeend", "<footer class='pied' id='pied'></footer>");
// Suivi pour les succès
synchroniser();
const aujourdhui = jourLocal();
if (!etat.jours.includes(aujourdhui)) etat.jours = etat.jours.concat(aujourdhui).slice(-60);
if (!etat.pagesVues.includes(page)) etat.pagesVues.push(page);
if (new Date().getHours() < 5) etat.nuit = true;
if (jourNoel25()) etat.drapeaux.noel = true;               // succès secret « Père Noël » : le drapeau est enregistré à l’ouverture du site
sauver();

// Plusieurs onglets : on suit les modifications faites ailleurs, sans jamais écraser les données des autres
let donneesPerimees = false;
window.addEventListener("storage", e => {
  if (e.key !== CLE_STOCKAGE && e.key !== null) return;
  synchroniser();
  const edition = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (document.hidden) donneesPerimees = true;           // onglet en arrière-plan : rechargé quand on y revient
  else if (!edition) location.reload();                  // onglet visible : rechargé pour afficher les nouvelles données
});
// Animations en pause quand l'onglet est caché
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { arreterArgent(); arreterNeige(); }
  else if (donneesPerimees) location.reload();
  else majFond();
});

initNeige();
initArgent();
appliquerTheme();
appliquerNoel();
({ stats: initStats, revenus: initRevenus, boost: initBoost, badges: initBadges, compte: initCompte, evolution: initEvolution, objectif: initObjectif, achat: initAchat, succes: initSucces, euros: initEuros, faq: initFaq, infos: initInfos })[page]();
initAides();
verifierSucces();
afficherRappel();
afficherBandeauNoel();
afficherBandeauDonnees();
verifierRappelRetrait();
setInterval(() => { verifierRappelRetrait(); verifierSucces(); }, 30000);
enregistrerServiceWorker();   // le loyer estimé grandit sans sauvegarde : « Prêt à retirer » est revérifié toutes les 30 s
