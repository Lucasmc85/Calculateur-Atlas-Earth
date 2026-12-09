// ===== Calculs du site : aucune dépendance au DOM, donc testables avec Node (voir tests/) =====
// Chaque fonction reçoit l'état « e » (par défaut : l'état global etat de app.js) et, quand il compte,
// le tableau de boost « paliers » (par défaut : celui du pays choisi). Les étapes suivantes (simulateur,
// projection…) peuvent donc les appeler avec un autre état, sans toucher à celui de l'écran.
// Elles utilisent les données de data.js (TAUX, PALIERS_BADGES, PALIERS_BOOST_FR/US, COUT_BADGE, COUT_LEGENDAIRE).

const nombreSur = v => { const x = Number(v); return Number.isFinite(x) ? x : 0; };   // nombre fini, ou 0

// Tableau de boost du pays choisi (France par défaut, États-Unis si paysBoost = "us")
function paliersActifs(e = etat) { return e.paysBoost === "us" ? PALIERS_BOOST_US : PALIERS_BOOST_FR; }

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
function cibleParJour(e = etat) {
  const t = +e.eur || 1.11;
  return (+e.butMontant || 0) * (e.butDevise === "eur" ? t : 1) / ({ jour: 1, semaine: 7, mois: 30, an: 365 }[e.butPeriode] || 1);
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

// Pour les tests Node : tests/run.js charge ce fichier et lit module.exports
if (typeof module !== "undefined") module.exports = { nombreSur, paliersActifs, nbParcelles, bonusBadges, multiplicateur, loyerBase, parJour, srbJoursBrut, jourMoyen, bilan, cibleParJour, paliersBoost, rendementMoyen, besoinParcelles };
