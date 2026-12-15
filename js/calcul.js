// ===== Calculs du site : aucune dépendance au DOM, donc testables avec Node (voir tests/) =====
// Chaque fonction reçoit l'état « e » (par défaut : l'état global etat de app.js) et, quand il compte,
// le tableau de boost « paliers » (par défaut : celui du pays choisi). Les étapes suivantes (simulateur,
// projection…) peuvent donc les appeler avec un autre état, sans toucher à celui de l'écran.
// Elles utilisent les données de data.js (TAUX, PALIERS_BADGES, TABLES_BOOST, BOOST_PAYS, COUT_BADGE, COUT_LEGENDAIRE).

const nombreSur = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };   // nombre fini, ou 0

// ----- Pays du boost : le tableau dépend du pays choisi (paysBoost), jamais de la langue du site -----
function paysParId(id) { return BOOST_PAYS.find(p => p.id === id) || null; }

// Pays proposé au premier chargement, d'après la région de navigator.language (« es-ES » → Espagne).
// Sans région connue : certaines langues désignent un pays (sv → Suède, ja → Japon…), sinon fr → France, en → États-Unis ;
// pour les autres langues, on prend la langue du site (« fr » ou « en »). Un choix enregistré n'est jamais remplacé.
const REGIONS_PAYS = { FR: "fr", DE: "de", NL: "nl", ES: "es", IT: "it", CA: "ca", AU: "au", GB: "gb", IE: "ie", NZ: "nz", ZA: "za", MX: "mx", JP: "jp", KR: "kr", BR: "br", SE: "se", FI: "fi", NO: "no", DK: "dk", US: "us" };
const LANGUES_PAYS = { de: "de", nl: "nl", it: "it", es: "es", sv: "se", fi: "fi", nb: "no", nn: "no", no: "no", da: "dk", ja: "jp", ko: "kr" };
function paysParDefaut(navLangue, langueSite) {
  const morceaux = String(navLangue || "").replace("_", "-").split("-"), langue = (morceaux[0] || "").toLowerCase();
  const region = (morceaux.slice(1).find(x => /^[A-Za-z]{2}$/.test(x)) || "").toUpperCase();
  if (REGIONS_PAYS[region]) return REGIONS_PAYS[region];
  if (LANGUES_PAYS[langue]) return LANGUES_PAYS[langue];
  if (langue === "fr") return "fr";
  if (langue === "en") return "us";
  return langueSite === "fr" ? "fr" : "us";
}

// Messages avec marqueurs {0}, {1}… (les valeurs sont toujours des nombres)
const msgBoost = (cle, ...v) => v.reduce((s, x, i) => s.replace("{" + i + "}", () => String(x)), tr(cle));

// Valide un tableau de boost saisi à la main (lignes { de, a, m } ; a = null pour « sans limite »).
// Règles : au moins une ligne, commence à 1, tranches contiguës, seule la dernière est sans limite,
// multiplicateurs > 0 et strictement décroissants. Renvoie { ok, erreurs: [texte], tableau: [{ de, a, m }] }.
function validerTableauBoost(lignes) {
  const erreurs = [];
  if (!Array.isArray(lignes) || !lignes.length) return { ok: false, erreurs: [tr("Ajoute au moins une ligne.")], tableau: [] };
  if (lignes.length > MAX_LIGNES_BOOST) return { ok: false, erreurs: [msgBoost("Trop de lignes (maximum {0}).", MAX_LIGNES_BOOST)], tableau: [] };
  const entier = x => typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 1e6;
  const t = [];
  lignes.forEach((l, i) => {
    const k = i + 1, dernier = i === lignes.length - 1;
    const de = l && l.de !== null && l.de !== "" ? Number(l.de) : NaN, a = l && l.a === null ? null : (l && l.a !== "" && l.a !== undefined ? Number(l.a) : NaN), m = l && l.m !== null && l.m !== "" ? Number(l.m) : NaN;
    let ok = true;
    if (!entier(de)) { erreurs.push(msgBoost("Ligne {0} : « de » doit être un nombre entier d’au moins 1.", k)); ok = false; }
    if (a !== null && !entier(a)) { erreurs.push(msgBoost("Ligne {0} : « à » doit être un nombre entier d’au moins 1.", k)); ok = false; }
    if (!(Number.isFinite(m) && m > 0 && m <= 1000)) { erreurs.push(msgBoost("Ligne {0} : le multiplicateur doit être un nombre supérieur à 0 (maximum 1 000).", k)); ok = false; }
    if (ok && a !== null && a < de) { erreurs.push(msgBoost("Ligne {0} : « à » doit être supérieur ou égal à « de ».", k)); ok = false; }
    if (a === null && !dernier) { erreurs.push(msgBoost("Ligne {0} : seule la dernière ligne peut être sans limite.", k)); ok = false; }
    if (a !== null && dernier) { erreurs.push(msgBoost("La dernière ligne doit être sans limite (« + »).", k)); ok = false; }
    t.push({ de, a, m: Math.round(m * 100) / 100, ok });
  });
  t.forEach((l, i) => {
    if (!l.ok) return;
    const k = i + 1;
    if (i === 0 && l.de !== 1) erreurs.push(tr("Le premier palier doit commencer à 1."));
    const p = t[i - 1];
    if (p && p.ok) {
      if (p.a !== null && l.de !== p.a + 1) erreurs.push(msgBoost("Ligne {0} : « de » doit être {1} (la ligne {2} finit à {3}).", k, p.a + 1, k - 1, p.a));
      if (!(l.m < p.m)) erreurs.push(msgBoost("Ligne {0} : le multiplicateur doit être inférieur à celui de la ligne {1}.", k, k - 1));
    }
  });
  return { ok: !erreurs.length, erreurs, tableau: erreurs.length ? [] : t.map(l => ({ de: l.de, a: l.a, m: l.m })) };
}
// « Mon tableau » (lignes { de, a, m }) → format des tableaux de data.js : [de, a, m, libellé de taille]
const paliersDepuisLignes = lignes => (Array.isArray(lignes) ? lignes : []).map(l => palierBoost(l.de, l.a, l.m));
// Format des tableaux de data.js → lignes { de, a, m } (pour copier un pays dans « Mon tableau »)
const lignesDepuisPaliers = paliers => paliers.map(p => ({ de: p[0], a: p[1], m: p[2] }));

// Tableau de boost du pays choisi : « Mon tableau » (paysBoost = "perso"), sinon le tableau du groupe du pays
function paliersActifs(e = etat) {
  if (e.paysBoost === ID_PERSO) return paliersDepuisLignes(e.boostPerso);
  const pays = paysParId(e.paysBoost);
  return TABLES_BOOST[pays ? pays.groupe : "eu"];
}

function nbParcelles(e = etat) { return Object.values(e.n).reduce((a, b) => a + (+b || 0), 0); }

// Bonus de loyer pour b badges (0 si aucun palier atteint)
function bonusBadges(b, paliers = PALIERS_BADGES) {
  let r = 0;
  for (const [seuil, bonus] of paliers) if (b >= seuil) r = bonus;
  return r;
}

// Multiplicateur de boost : tableau "Boost vidéo" du pays choisi, ou valeur saisie à la main
function multiplicateur(e = etat, paliers = paliersActifs(e)) {
  if (e.auto) {
    const n = nbParcelles(e);
    for (const p of paliers)
      if (n >= p[0] && (p[1] === null || n <= p[1])) return p[2];
  }
  return +e.mult || 1;
}

// Loyer de base par seconde (avec bonus des badges), sans boost
function loyerBase(e = etat) {
  let somme = 0;
  for (const k in TAUX) somme += (+e.n[k] || 0) * TAUX[k];
  return somme * (1 + bonusBadges(+e.badges || 0));
}

// Revenu sur 24 h avec h heures de boost
function parJour(base, m, h) { return base * (86400 - 3600 * h) + base * m * 3600 * h; }

// Super Rent Boost : jours d’event par mois, et revenu moyen d’une journée avec les events
function srbJoursBrut(e = etat) { return Math.min(30, (+e.srbEvents || 0) * (+e.srbDuree || 0) / 24); }
function jourMoyen(base, m, h, e = etat) {
  const dj = e.srbActif ? srbJoursBrut(e) : 0;
  if (!dj) return parJour(base, m, h);
  const srb = parJour(base, +e.srbMult || 50, Math.min(24, +e.srbHeures || 0));
  return ((30 - dj) * parJour(base, m, h) + dj * srb) / 30;
}

// Bilan du compte : revenus, Atlas Bucks dépensés, gains du boost et des badges
function bilan(e = etat, paliers = paliersActifs(e)) {
  const n = nbParcelles(e), base = loyerBase(e), m = multiplicateur(e, paliers), h = nombreSur(e.heures);
  const jour = jourMoyen(base, m, h, e);
  let brut = 0;
  for (const k in TAUX) brut += (+e.n[k] || 0) * TAUX[k];
  const nbParc = Math.max(0, n - (+e.gratuites || 0));
  const nbBadg = Math.max(0, (+e.badges || 0) - (+e.badgesGratuits || 0));
  const abParcelles = nbParc * (+e.prix || 0);
  const abBadges = nbBadg * COUT_BADGE;
  const abUp = (+e.ameliorees || 0) * COUT_LEGENDAIRE;
  const ab = abParcelles + abBadges + abUp;
  const gainBoost = (jour - base * 86400) * 365;
  const gainBadges = (base - brut) * 86400 * 365;
  return { n, base, m, h, jour, brut, nbParc, nbBadg, abParcelles, abBadges, abUp, ab, gainBoost, gainBadges };
}

// Objectif de revenu converti en dollars PAR JOUR (monnaie et période choisies sur la page Objectif)
// Les euros n'existent qu'en français : si eurosActifs est faux, « eur » compte comme « usd » (la valeur enregistrée n'est pas modifiée)
function cibleParJour(e = etat, eurosActifs = EUROS_ACTIFS) {
  const t = +e.eur || 1.11;
  return (+e.butMontant || 0) * (e.butDevise === "eur" && eurosActifs ? t : 1) / ({ jour: 1, semaine: 7, mois: 30, an: 365 }[e.butPeriode] || 1);
}

// Paliers de boost utilisés pour l'objectif (tableau du pays, ou multiplicateur manuel)
function paliersBoost(e = etat, paliers = paliersActifs(e)) {
  if (e.auto) return paliers.map(p => ({ lo: p[0], hi: p[1], m: p[2] }));
  return [{ lo: 1, hi: null, m: +e.mult || 1 }];
}

// Revenu moyen par parcelle (et par seconde) de ton mélange actuel ; communes si le compte est vide
function rendementMoyen(e = etat) {
  const tot = nbParcelles(e);
  if (!tot) return TAUX.commune;
  let somme = 0;
  for (const k in TAUX) somme += (+e.n[k] || 0) * TAUX[k];
  return somme / tot;
}

// Combien de parcelles pour gagner "cible" $ par jour ? (en tenant compte du changement de multiplicateur à chaque palier)
function besoinParcelles(cible, rBar, bonus, h, e = etat, paliers = paliersActifs(e)) {
  const T = paliersBoost(e, paliers), S = [], plein = [];
  T.forEach((t, i) => {
    const c = jourMoyen(rBar * (1 + bonus), t.m, h, e);   // revenu par jour d’une parcelle dans ce palier
    const need = c > 0 ? Math.ceil(cible / c) : Infinity;
    const s = Math.max(t.lo, need);
    S[i] = (isFinite(s) && (t.hi === null || s <= t.hi)) ? s : null;
    plein[i] = need <= t.lo;
  });
  const i0 = S.findIndex(x => x !== null);
  if (i0 < 0) return { min: null, sur: null, mMin: 1 };
  let sur = null;
  for (let i = T.length - 1; i >= 0; i--) {
    if (S[i] === null) break;
    sur = S[i];
    if (!plein[i]) break;
  }
  return { min: S[i0], sur, mMin: T[i0].m };
}

// ===== Meilleur prochain achat et simulateur « Et si… » =====
// Rien ici ne modifie l'état reçu : chaque achat ou simulation travaille sur une copie.
const copieEtat = e => JSON.parse(JSON.stringify(e));
const copieSimulation = copieEtat;   // le simulateur modifie une copie, jamais l'état réel

// Revenu par jour du compte e (Super Rent Boost inclus s'il est coché) : jourMoyen() avec le tableau du pays de e
function revenuJour(e = etat) { return jourMoyen(loyerBase(e), multiplicateur(e), nombreSur(e.heures), e); }

// Copie de e après un achat : { type: "parcelle", rarete, quantite } | { type: "badge", quantite } | { type: "amelioration", rarete, quantite }
function etatApresAchat(e, achat) {
  const c = copieEtat(e), q = achat.quantite;
  if (achat.type === "parcelle") c.n[achat.rarete] = (+c.n[achat.rarete] || 0) + q;
  else if (achat.type === "badge") c.badges = (+c.badges || 0) + q;
  else if (achat.type === "amelioration") { c.n[achat.rarete] = (+c.n[achat.rarete] || 0) - q; c.n.legendaire = (+c.n.legendaire || 0) + q; }
  return c;
}

// Parcelles à acheter pour entrer dans le palier de boost suivant : { k, mAvant, mApres } ou { raison } (« manuel », « vide », « aucun »)
function prochainPalier(e = etat) {
  if (!e.auto) return { raison: "manuel" };
  const n = nbParcelles(e);
  if (n < 1) return { raison: "vide" };
  const T = paliersBoost(e), i = T.findIndex(t => n >= t.lo && (t.hi === null || n <= t.hi));
  if (i < 0 || i >= T.length - 1) return { raison: "aucun" };
  return { k: Math.ceil(T[i + 1].lo - n), mAvant: T[i].m, mApres: T[i + 1].m };
}

// Compare 4 achats pour une somme de « budget » Atlas Bucks : parcelles (etat.prix), badges (COUT_BADGE),
// amélioration Légendaire (COUT_LEGENDAIRE) et parcelles pour franchir le palier de boost suivant.
// Chaque gain est recalculé avec revenuJour() avant / après l'achat (aucune approximation).
// Les achats possibles sont classés par gain par 100 AB (le meilleur d'abord), puis les impossibles.
// Renvoie { options, meilleur (ou null si aucun achat possible ne rapporte), avant, budget, prix, n }.
function analyserAchats(e = etat, budget = 100, opt = {}) {
  budget = Math.max(0, nombreSur(budget));
  const rarete = TAUX[opt.rarete] !== undefined ? opt.rarete : "commune";
  const rareteUp = ["commune", "rare", "epique"].includes(opt.rareteUp) ? opt.rareteUp : "commune";
  const prix = nombreSur(e.prix) > 0 ? nombreSur(e.prix) : 0;
  const avant = revenuJour(e), n0 = nbParcelles(e), b0 = +e.badges || 0, m0 = multiplicateur(e);
  const quantite = (coutUnit, plafond = Infinity) => Math.max(1, Math.min(plafond, Math.floor(budget / coutUnit)));   // au moins 1 pour pouvoir chiffrer l'achat même si le budget ne suffit pas
  const evaluer = (id, achat, coutUnit, extra) => {
    const cout = achat.quantite * coutUnit, e2 = etatApresAchat(e, achat), apres = revenuJour(e2), gainJour = apres - avant, m1 = multiplicateur(e2);
    return Object.assign({
      id, achat, cout, coutUnit, possible: cout > 0 && cout <= budget, manque: Math.max(0, cout - budget),
      avant, apres, gainJour, gainPar100: cout > 0 ? gainJour / cout * 100 : 0,
      remboursementSec: gainJour > 0 ? cout * AB_USD_HAUT / gainJour * 86400 : Infinity,     // coût converti en dollars avec AB_USD_HAUT
      mAvant: m0, mApres: m1, palier: m1 !== m0, baisse: apres < avant - 1e-15
    }, extra);
  };
  const impossible = (id, raison, extra) => Object.assign({ id, achat: null, cout: 0, possible: false, raison, sansMetriques: true, gainJour: 0, gainPar100: 0, remboursementSec: Infinity, palier: false, baisse: false, manque: 0 }, extra);
  const liste = [];
  // a) parcelle
  liste.push(prix <= 0 ? impossible("parcelle", "prix") : evaluer("parcelle", { type: "parcelle", rarete, quantite: quantite(prix) }, prix));
  // b) badge (sansLoyer : sans parcelle, un badge ne rapporte rien)
  liste.push(evaluer("badge", { type: "badge", quantite: quantite(COUT_BADGE) }, COUT_BADGE, { sansLoyer: n0 < 1 }));
  // c) amélioration Légendaire d'une parcelle de la rareté choisie (gainSec = gain par seconde de la parcelle améliorée, hors boost)
  const dispo = Math.floor(+e.n[rareteUp] || 0);
  liste.push(dispo < 1 ? impossible("amelioration", "aucune", { rareteUp })
    : evaluer("amelioration", { type: "amelioration", rarete: rareteUp, quantite: quantite(COUT_LEGENDAIRE, dispo) }, COUT_LEGENDAIRE, { rareteUp, gainSec: (TAUX.legendaire - TAUX[rareteUp]) * (1 + bonusBadges(b0)) }));
  // d) parcelles pour franchir le palier de boost suivant
  const pp = prochainPalier(e);
  liste.push(pp.raison ? impossible("palier", pp.raison) : prix <= 0 ? impossible("palier", "prix")
    : evaluer("palier", { type: "parcelle", rarete, quantite: pp.k }, prix, { k: pp.k }));
  const possibles = liste.filter(o => o.possible).sort((a, b) => b.gainPar100 - a.gainPar100);
  const autres = liste.filter(o => !o.possible).sort((a, b) => b.gainPar100 - a.gainPar100);
  return { options: possibles.concat(autres), meilleur: possibles.length && possibles[0].gainJour > 0 ? possibles[0] : null, avant, budget, prix, n: n0 };
}

// Résumé d'un compte pour le simulateur
function resumeEtat(e) {
  const jour = revenuJour(e);
  return { n: nbParcelles(e), badges: +e.badges || 0, heures: nombreSur(e.heures), m: multiplicateur(e), jour, mois: jour * 30, an: jour * 365 };
}
// Compare le compte réel et le compte simulé (côte à côte) ; ecartPct = null si le revenu réel est nul
function comparerSimulation(reel, sim) {
  const a = resumeEtat(reel), b = resumeEtat(sim);
  return { actuel: a, simule: b, ecartJour: b.jour - a.jour, ecartPct: a.jour > 0 ? (b.jour / a.jour - 1) * 100 : null };
}

// ===== Tableau de bord de Mes stats =====
// Loyer estimé de l'app (même logique que l'objectif de retrait de Mon compte) : { est, rythme } ; now = Date.now() par défaut
function loyerEstime(e = etat, now = Date.now()) {
  const moy = bilan(e).jour / 86400;
  const rythme = e.loyerDate ? (+e.loyerRythme || 0) : moy;
  const depuis = e.loyerDate ? Math.max(0, (now - new Date(e.loyerDate).getTime()) / 1000) : 0;
  return { est: (+e.loyerActuel || 0) + rythme * depuis, rythme };
}
// Les 4 tuiles du tableau de bord. Palier de boost : le gain est calculé en achetant des parcelles communes (comme analyserAchats).
function tableauDeBord(e = etat, now = Date.now()) {
  const b = bilan(e), obj = +e.objectif || 0, est = loyerEstime(e, now).est;
  const badges = +e.badges || 0, bonus = bonusBadges(badges), suiv = PALIERS_BADGES.find(p => p[0] > badges);
  const pp = prochainPalier(e);
  let boost = pp;
  if (!pp.raison) {
    const e2 = etatApresAchat(e, { type: "parcelle", rarete: "commune", quantite: pp.k });
    const gainJour = revenuJour(e2) - revenuJour(e);
    boost = Object.assign({}, pp, { gainJour, baisse: gainJour < -1e-15 });
  }
  return {
    jour: b.jour, heures: b.h,
    objectif: { obj, est, pct: obj ? Math.min(100, est / obj * 100) : 0, reste: Math.max(0, obj - est) },
    badges: suiv ? { max: false, manque: suiv[0] - badges, palier: suiv[0], bonusApres: suiv[1], gainPct: ((1 + suiv[1]) / (1 + bonus) - 1) * 100, ab: (suiv[0] - badges) * COUT_BADGE } : { max: true },
    boost
  };
}

// ===== Étape 7 : rappel de sauvegarde, taux du jour, CSV, bilan partagé =====
const JOURS_RAPPEL_SAUVEGARDE = 30, MS_PAR_JOUR = 86400000;
// Faut-il afficher le rappel ? Oui si l'utilisateur a des données, que sa dernière sauvegarde (ou, à défaut, son premier point
// d'historique) date de plus de 30 jours, et qu'il n'a pas fermé le rappel depuis moins de 30 jours.
function rappelSauvegardeDu(e = etat, now = Date.now()) {
  const h = Array.isArray(e.historique) ? e.historique : [];
  if (!(nbParcelles(e) > 0 || (+e.badges || 0) > 0 || h.length > 0)) return false;
  const depart = Date.parse(e.derniereSauvegarde || (h[0] && h[0].d) || (e.jours || [])[0] || "");
  if (!Number.isFinite(depart) || now - depart <= JOURS_RAPPEL_SAUVEGARDE * MS_PAR_JOUR) return false;
  const ferme = Date.parse(e.rappelFerme || "");
  return !(Number.isFinite(ferme) && now - ferme < JOURS_RAPPEL_SAUVEGARDE * MS_PAR_JOUR);
}
// Lit la réponse de l'API Frankfurter (v1 : { date, rates: { USD } } ou v2 : { date, rate }) ; null si elle n'a pas la forme attendue
function lireTauxFrankfurter(j) {
  if (!j || typeof j !== "object") return null;
  const taux = j.rates && typeof j.rates === "object" ? j.rates.USD : j.rate;
  const date = typeof j.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : null;
  return typeof taux === "number" && Number.isFinite(taux) && taux >= 0.01 && taux <= 1000 && date ? { taux: Math.round(taux * 1e6) / 1e6, date } : null;
}
// CSV de l'historique : BOM UTF-8, séparateur « ; » (décimale « , ») en français, « , » (décimale « . ») en anglais, lignes en CRLF
function csvHistorique(historique, lang = "fr") {
  const en = lang === "en", sep = en ? "," : ";", dec = en ? "." : ",";
  const entete = en ? ["date", "parcels", "monthly_income_without_boost_usd"] : ["date", "parcelles", "revenu_mensuel_sans_boost_usd"];
  const lignes = (Array.isArray(historique) ? historique : []).map(p => [String(p.d), String(Math.floor(nombreSur(p.n))), nombreSur(p.m).toFixed(6).replace(".", dec)].join(sep));
  return "\uFEFF" + [entete.join(sep)].concat(lignes).join("\r\n") + "\r\n";
}
// Lignes de l'image « Mon bilan » : o = cases cochées (badges, multiplicateur, jour, mois : oui par défaut ; investi, retire, date : non par défaut).
// Les euros n'existent que si eurosActifs ; sinon l'argent investi ou retiré est lu en dollars.
function lignesBilan(e = etat, o = {}, eurosActifs = EUROS_ACTIFS, now = Date.now()) {
  const b = bilan(e), t = +e.eur || 1.11, badges = +e.badges || 0, monnaie = eurosActifs ? "eur" : "usd";
  const l = [{ cle: "parcelles", valeur: b.n }];
  if (o.badges !== false) l.push({ cle: "badges", valeur: bonusBadges(badges), nb: badges });
  if (o.multiplicateur !== false) l.push({ cle: "multiplicateur", valeur: b.m });
  if (o.jour !== false) l.push({ cle: "jour", valeur: b.jour, eur: eurosActifs ? b.jour / t : null });
  if (o.mois !== false) l.push({ cle: "mois", valeur: b.jour * 30, eur: eurosActifs ? b.jour * 30 / t : null });
  if (o.investi) l.push({ cle: "investi", valeur: +e[eurosActifs ? "investi" : "investiUsd"] || 0, monnaie });
  if (o.retire) l.push({ cle: "retire", valeur: +e[eurosActifs ? "retire" : "retireUsd"] || 0, monnaie });
  if (o.date) l.push({ cle: "date", valeur: new Date(now).toISOString() });
  // Équivalence rigolote : temps pour gagner une pizza à 10 (€ en français, $ en anglais : même repère que le succès « Une pizza par mois »)
  if (o.pizza !== false && b.jour > 0) l.push({ cle: "pizza", sec: 10 * (eurosActifs ? t : 1) / b.jour * 86400, prix: 10, monnaie });
  return l;
}

// ===== Étape 8 : thème sombre, bandeau de Noël, rappel de retrait =====
// Thème : « auto » suit l'appareil, « clair » et « sombre » forcent. Renvoie true si l'affichage doit être sombre.
function themeSombre(theme, systemeSombre) { return theme === "sombre" || (theme !== "clair" && !!systemeSombre); }
function themeSuivant(theme) { return theme === "auto" ? "clair" : theme === "clair" ? "sombre" : "auto"; }
// Faut-il proposer le mode Noël ? Du 1er au 26 décembre (date locale), si le mode n'est pas déjà activé et si la question n'a pas déjà reçu une réponse cette année.
// Le mode Noël n'est JAMAIS activé automatiquement : c'est l'utilisateur qui répond.
function noelProposable(e = etat, now = Date.now()) {
  const d = new Date(now);
  return d.getMonth() === 11 && d.getDate() <= 26 && !e.noel && (+e.noelPropose || 0) !== d.getFullYear();
}
// Rappel de retrait : une seule notification par objectif. La signature change quand l'objectif change ou quand le loyer est ressaisi / remis à zéro.
function signatureRappel(e = etat) { return (+e.objectif || 0) + "|" + (e.loyerDate || ""); }
function rappelRetraitDu(e = etat, now = Date.now()) {
  const obj = +e.objectif || 0;
  if (!e.rappelRetrait || obj <= 0 || e.rappelFait === signatureRappel(e)) return false;
  return loyerEstime(e, now).est >= obj;
}

// ===== Étape 9 : détecteur de changement des données du jeu =====
// « premiere » = aucune version mémorisée (nouveau visiteur : on mémorise sans rien afficher) ; « changee » = la version mémorisée diffère de la courante ; false = rien à faire.
function donneesChangees(e = etat, versionCourante = VERSION_DONNEES) {
  const v = typeof e.versionDonnees === "string" ? e.versionDonnees : "";
  return !v ? "premiere" : v !== versionCourante ? "changee" : false;
}

// ===== Étape 10 : aides pour les succès =====
// Début du 2e palier et du dernier palier du tableau de boost du pays choisi (null si le tableau a moins de 2 paliers : pas de succès de palier sans palier à franchir).
function seuilsPaliersBoost(e = etat, paliers = paliersActifs(e)) {
  return paliers.length >= 2 ? { deuxieme: paliers[1][0], dernier: paliers[paliers.length - 1][0] } : { deuxieme: null, dernier: null };
}
// Le 25 décembre (date locale) : sert au succès secret « Père Noël » (drapeau enregistré à l'ouverture du site)
function jourNoel25(now = Date.now()) { const d = new Date(now); return d.getMonth() === 11 && d.getDate() === 25; }

// Pour les tests Node : tests/run.js charge ce fichier et lit module.exports
if (typeof module !== "undefined") module.exports = { seuilsPaliersBoost, jourNoel25, donneesChangees, themeSombre, themeSuivant, noelProposable, signatureRappel, rappelRetraitDu, rappelSauvegardeDu, lireTauxFrankfurter, csvHistorique, lignesBilan, loyerEstime, tableauDeBord, nombreSur, paysParId, paysParDefaut, validerTableauBoost, paliersDepuisLignes, lignesDepuisPaliers, paliersActifs, nbParcelles, bonusBadges, multiplicateur, loyerBase, parJour, srbJoursBrut, jourMoyen, bilan, cibleParJour, paliersBoost, rendementMoyen, besoinParcelles, copieEtat, copieSimulation, revenuJour, etatApresAchat, prochainPalier, analyserAchats, resumeEtat, comparerSimulation };
