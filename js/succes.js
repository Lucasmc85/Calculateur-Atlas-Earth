// ===== Succès : définitions, vérification automatique, affichage =====
// Pour ajouter un succès : copie une ligne de SUCCES et change id, cat, emoji, titre, desc, test.
const CATEGORIES_SUCCES = [
  { id: "parcelles", titre: tr("🌍 Parcelles") },
  { id: "badges", titre: "🏅 Badges" },
  { id: "revenus", titre: tr("💰 Revenus") },
  { id: "argent", titre: tr("📈 Évolution et argent réel") },
  { id: "site", titre: tr("🎮 Fonctions du site") },
  { id: "secret", titre: "🤫 Secrets" }
];

// Paliers de parcelles ajoutés en v5.6 : [seuil, id, emoji, titre]. Les succès sont générés par succesParcelles() ; les seuils doivent croître (testé).
const SERIE_PARCELLES = [[150, "hameau", "🏡", "Hameau"], [250, "village", "🌾", "Village"], [2000, "province", "🏰", "Province"], [5000, "empire", "👑", "Empire"]];
function succesParcelles([seuil, id, emoji, titre]) {
  return { id, cat: "parcelles", emoji, titre: tr(titre), desc: tr("Avoir {0} parcelles.").replace("{0}", () => seuil.toLocaleString(loc())), test: c => c.n >= seuil, progress: c => [c.n, seuil] };
}

// c = contexte calculé une fois par vérification (voir contexteSucces)
const SUCCES = [
  // Parcelles
  { id: "premier-pas", cat: "parcelles", emoji: "🌱", titre: tr("Premier pas"), desc: tr("Saisir ta première parcelle."), test: c => c.n >= 1 },
  { id: "proprio-10", cat: "parcelles", emoji: "🏡", titre: tr("Propriétaire 🥉"), desc: tr("Avoir 10 parcelles."), test: c => c.n >= 10, progress: c => [c.n, 10] },
  { id: "proprio-50", cat: "parcelles", emoji: "🏡", titre: tr("Propriétaire 🥈"), desc: tr("Avoir 50 parcelles."), test: c => c.n >= 50, progress: c => [c.n, 50] },
  { id: "proprio-100", cat: "parcelles", emoji: "🏡", titre: tr("Propriétaire 🥇"), desc: tr("Avoir 100 parcelles."), test: c => c.n >= 100, progress: c => [c.n, 100] },
  ...SERIE_PARCELLES.filter(x => x[0] < 500).map(succesParcelles),
  { id: "magnat", cat: "parcelles", emoji: "🏙️", titre: tr("Magnat"), desc: tr("Avoir 500 parcelles."), test: c => c.n >= 500, progress: c => [c.n, 500] },
  { id: "roi", cat: "parcelles", emoji: "👑", titre: tr("Roi du terrain"), desc: tr("Avoir 1 000 parcelles."), test: c => c.n >= 1000, progress: c => [c.n, 1000] },
  ...SERIE_PARCELLES.filter(x => x[0] > 1000).map(succesParcelles),
  { id: "pepite", cat: "parcelles", emoji: "🟡", titre: tr("Pépite"), desc: tr("Avoir au moins une parcelle légendaire."), test: c => (+etat.n.legendaire || 0) >= 1 },
  { id: "chasseur-or", cat: "parcelles", emoji: "🟡", titre: tr("Chasseur d’or"), desc: tr("Avoir 10 parcelles légendaires."), test: c => (+etat.n.legendaire || 0) >= 10, progress: c => [+etat.n.legendaire || 0, 10] },
  { id: "collection", cat: "parcelles", emoji: "🌈", titre: tr("Collection complète"), desc: tr("Avoir les 4 raretés de parcelles."), test: c => Object.keys(TAUX).every(k => (+etat.n[k] || 0) > 0), progress: c => [Object.keys(TAUX).filter(k => (+etat.n[k] || 0) > 0).length, 4] },
  { id: "coup-de-pouce", cat: "parcelles", emoji: "✨", titre: tr("Coup de pouce doré"), desc: tr("Améliorer au moins une parcelle en Légendaire."), test: c => (+etat.ameliorees || 0) >= 1 },
  { id: "premier-palier", cat: "parcelles", emoji: "🚧", titre: tr("Premier palier franchi"), desc: tr("Atteindre le deuxième palier du tableau de boost de ton pays."), test: c => c.palier2 !== null && c.n >= c.palier2, progress: c => c.palier2 === null ? null : [c.n, c.palier2] },
  { id: "sans-limite", cat: "parcelles", emoji: "♾️", titre: tr("Sans limite"), desc: tr("Atteindre le dernier palier (sans limite) du tableau de boost de ton pays."), test: c => c.paliersFin !== null && c.n >= c.paliersFin, progress: c => c.paliersFin === null ? null : [c.n, c.paliersFin] },
  // Badges
  { id: "badge-1", cat: "badges", emoji: "🥉", titre: tr("Collectionneur"), desc: tr("Avoir 1 badge."), test: c => c.badges >= 1 },
  { id: "badge-31", cat: "badges", emoji: "🥈", titre: "Globe-trotter", desc: tr("Avoir 31 badges."), test: c => c.badges >= 31, progress: c => [c.badges, 31] },
  { id: "baroudeur", cat: "badges", emoji: "🧭", titre: tr("Baroudeur"), desc: tr("Avoir 61 badges."), test: c => c.badges >= 61, progress: c => [c.badges, 61] },
  { id: "badge-101", cat: "badges", emoji: "🥇", titre: tr("Passeport plein"), desc: tr("Avoir 101 badges : bonus maximum de +25 %."), test: c => c.badges >= 101, progress: c => [c.badges, 101] },
  // Revenus
  { id: "premier-dollar", cat: "revenus", emoji: "💵", titre: tr("Premier dollar"), desc: tr("Gagner 1 $ par mois."), test: c => c.mois >= 1, progress: c => [c.mois, 1] },
  { id: "pizza", cat: "revenus", emoji: "💸", titre: tr("Une pizza par mois"), desc: tr("Gagner l’équivalent de 10 € par mois."), test: c => c.mois / c.t >= 10, progress: c => [c.mois / c.t, 10] },
  { id: "complement", cat: "revenus", emoji: "💼", titre: tr("Un vrai complément"), desc: tr("Gagner l’équivalent de 100 € par mois."), test: c => c.mois / c.t >= 100, progress: c => [c.mois / c.t, 100] },
  { id: "objectif-atteint", cat: "revenus", emoji: "🎯", titre: tr("Objectif atteint"), desc: tr("Atteindre le revenu fixé sur la page Objectif revenu."), test: c => c.cibleJ > 0 && c.b.jour >= c.cibleJ, progress: c => c.cibleJ > 0 ? [c.b.jour, c.cibleJ] : null },
  { id: "boost-6", cat: "revenus", emoji: "🚀", titre: tr("Boost maîtrisé"), desc: tr("Régler 6 h de boost par jour."), test: c => etat.heures >= 6, progress: c => [etat.heures, 6] },
  { id: "boost-12", cat: "revenus", emoji: "🛰️", titre: tr("Boost extrême"), desc: tr("Régler 12 h de boost par jour."), test: c => etat.heures >= 12, progress: c => [etat.heures, 12] },
  // Évolution et argent réel
  { id: "premier-point", cat: "argent", emoji: "📍", titre: tr("Premier point"), desc: tr("Avoir un premier point sur le graphique d’évolution."), test: c => c.nHist >= 1 },
  { id: "croissance-10", cat: "argent", emoji: "📊", titre: tr("Croissance 🥉"), desc: tr("+10 % de revenu depuis ton premier point."), test: c => c.croissance >= 0.10, progress: c => [Math.max(0, c.croissance) * 100, 10] },
  { id: "croissance-50", cat: "argent", emoji: "📊", titre: tr("Croissance 🥈"), desc: tr("+50 % de revenu depuis ton premier point."), test: c => c.croissance >= 0.50, progress: c => [Math.max(0, c.croissance) * 100, 50] },
  { id: "croissance-x2", cat: "argent", emoji: "📊", titre: tr("Croissance 🥇"), desc: tr("Doubler ton revenu depuis ton premier point."), test: c => c.croissance >= 1, progress: c => [Math.max(0, c.croissance) * 100, 100] },
  { id: "premier-retrait", cat: "argent", emoji: "📤", titre: tr("Premier retrait"), desc: tr("Renseigner de l’argent retiré."), test: c => c.retire > 0 },
  { id: "dans-le-vert", cat: "argent", emoji: "🏆", titre: tr("Dans le vert"), desc: tr("Avoir un bénéfice positif (retiré supérieur à investi)."), test: c => c.retire > 0 && c.ben > 0 },
  { id: "rentable", cat: "argent", emoji: "🧮", titre: tr("Rentable"), desc: tr("Avoir plus de 20 € de bénéfice."), test: c => c.ben >= 20, progress: c => [Math.max(0, c.ben), 20] },
  { id: "pret-a-retirer", cat: "argent", emoji: "✅", titre: tr("Prêt à retirer"), desc: tr("Atteindre l’objectif de retrait fixé sur la page Mon compte."), test: c => c.objectif > 0 && c.loyerEst >= c.objectif, progress: c => c.objectif > 0 ? [c.loyerEst, c.objectif] : null },
  // Fonctions du site
  { id: "srb", cat: "site", emoji: "⚡", titre: tr("Chasseur de Super Rent Boost"), desc: tr("Activer les Super Rent Boost dans tes revenus."), test: c => !!etat.srbActif },
  { id: "noel", cat: "site", emoji: "🎄", titre: tr("Esprit de Noël"), desc: tr("Activer le mode Noël."), test: c => !!etat.noel },
  { id: "style-atlas", cat: "site", emoji: "🖱️", titre: tr("Style Atlas"), desc: tr("Faire 50 clics avec le curseur Atlas."), test: c => (etat.clics || 0) >= 50, progress: c => [etat.clics || 0, 50] },
  { id: "prevoyant", cat: "site", emoji: "💾", titre: tr("Prévoyant"), desc: tr("Faire une sauvegarde de tes données."), test: c => (etat.nbSauvegardes || 0) >= 1 },
  { id: "fidele", cat: "site", emoji: "📅", titre: tr("Fidèle"), desc: tr("Revenir sur le site 7 jours d’affilée."), test: c => c.serie >= 7, progress: c => [c.serie, 7] },
  { id: "curieux", cat: "site", emoji: "🕵️", titre: tr("Curieux"), desc: tr("Visiter toutes les pages du menu."), test: c => c.pagesVues >= LIENS.length, progress: c => [c.pagesVues, LIENS.length] },
  { id: "polyglotte", cat: "site", emoji: "🗣️", titre: tr("Polyglotte"), desc: tr("Changer trois fois de langue."), test: c => (etat.changementsLangue || 0) >= 3, progress: c => [etat.changementsLangue || 0, 3] },
  { id: "cote-obscur", cat: "site", emoji: "🌑", titre: tr("Côté obscur"), desc: tr("Activer le thème sombre."), test: c => etat.theme === "sombre" },
  { id: "grand-ecran", cat: "site", emoji: "🖼️", titre: tr("Sur le grand écran"), desc: tr("Générer une image de ton bilan."), test: c => !!(etat.drapeaux && etat.drapeaux.bilan) },
  // « Complétiste » : évalué en dernier (dernier: true), quand tous les autres succès non secrets sont débloqués
  { id: "completiste", cat: "site", dernier: true, emoji: "🏅", titre: tr("Complétiste"), desc: tr("Débloquer tous les succès non secrets."), test: c => c.ouverts.every(s => etat.succes[s.id]), progress: c => [c.ouverts.filter(s => etat.succes[s.id]).length, c.ouverts.length] },
  // Secrets
  { id: "jackpot", cat: "secret", secret: true, emoji: "🎰", titre: "Jackpot", desc: tr("Avoir exactement 777 parcelles."), test: c => c.n === 777 },
  { id: "calculateur-fou", cat: "secret", secret: true, emoji: "🧠", titre: tr("Calculateur fou"), desc: tr("Changer 20 fois le montant de l’objectif."), test: c => (etat.butChanges || 0) >= 20 },
  { id: "oiseau-de-nuit", cat: "secret", secret: true, emoji: "🌙", titre: tr("Oiseau de nuit"), desc: tr("Ouvrir le site entre minuit et 5 h."), test: c => !!etat.nuit },
  { id: "la-reponse", cat: "secret", secret: true, emoji: "🌌", titre: tr("La réponse"), desc: tr("Avoir exactement 42 parcelles."), test: c => c.n === 42 },
  { id: "pere-noel", cat: "secret", secret: true, emoji: "🎅", titre: tr("Père Noël"), desc: tr("Ouvrir le site le 25 décembre."), test: c => !!(etat.drapeaux && etat.drapeaux.noel) }
];

// ----- Suivi -----
function jourLocal() {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
// Plus longue série de jours consécutifs
function serieJours() {
  const j = [...new Set(etat.jours || [])].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of j) {
    cur = prev && (Date.parse(d) - Date.parse(prev)) === 86400000 ? cur + 1 : 1;
    best = Math.max(best, cur);
    prev = d;
  }
  return best;
}
// Tout ce dont les tests ont besoin, calculé une seule fois par vérification
function contexteSucces() {
  // En français : montants en euros (etat.eur = taux, investi, retire). En anglais : dollars directement (t = 1, investiUsd, retireUsd).
  const b = bilan(), t = EUROS_ACTIFS ? (+etat.eur || 1.11) : 1, h = etat.historique || [];
  const investi = +etat[EUROS_ACTIFS ? "investi" : "investiUsd"] || 0, retire = +etat[EUROS_ACTIFS ? "retire" : "retireUsd"] || 0;
  const cibleJ = cibleParJour(), sp = seuilsPaliersBoost(etat);
  return {
    b, n: b.n, t, badges: +etat.badges || 0, mois: b.jour * 30, cibleJ,
    ben: retire - investi, retire,
    croissance: h.length > 1 && h[0].m > 0 ? h[h.length - 1].m / h[0].m - 1 : 0,
    nHist: h.length, serie: serieJours(),
    pagesVues: LIENS.filter(l => (etat.pagesVues || []).includes(l[0])).length,
    palier2: sp.deuxieme, paliersFin: sp.dernier,                    // tableau de boost du pays choisi (null s'il a moins de 2 paliers)
    loyerEst: loyerEstime(etat).est, objectif: +etat.objectif || 0,  // loyer estimé de Mon compte et son objectif de retrait
    ouverts: SUCCES.filter(s => !s.secret && !s.dernier)             // succès à débloquer pour « Complétiste »
  };
}

// ----- Vérification (déclenchée à chaque sauvegarde, avec un léger délai) -----
let enVerif = false, minVerif = null;
function planifierVerif() {
  if (enVerif) return;
  clearTimeout(minVerif);
  minVerif = setTimeout(verifierSucces, 500);
}
function verifierSucces() {
  if (enVerif) return;
  if (typeof synchroniser === "function") synchroniser();   // données les plus récentes (autres onglets)
  enVerif = true;
  try {
    if (!etat.succes) etat.succes = {};
    const nouveaux = [];
    const passe = (liste, c) => { for (const s of liste) {
      if (etat.succes[s.id]) continue;
      let ok = false;
      try { ok = s.test(c); } catch (e) {}
      if (ok) { etat.succes[s.id] = new Date().toISOString(); nouveaux.push(s); }
    } };
    // Les succès normaux d'abord, puis « Complétiste » (dernier) ; s'il y a eu des déblocages, une seconde passe complète
    for (let i = 0; i < 2; i++) {
      const avant = nouveaux.length, c = contexteSucces();
      passe(SUCCES.filter(s => !s.dernier), c);
      passe(SUCCES.filter(s => s.dernier), c);
      if (nouveaux.length === avant) break;
    }
    if (nouveaux.length) { sauver(); annoncer(nouveaux); }
  } finally { enVerif = false; }
}

// ----- Notification « Succès débloqué ! » -----
function annoncer(liste) {
  let zone = document.getElementById("toasts");
  if (!zone) { zone = document.createElement("div"); zone.id = "toasts"; document.body.appendChild(zone); }
  const items = liste.length > 3
    ? [{ emoji: "🏆", titre: liste.length + tr(" succès débloqués !"), desc: tr("Va voir la page Succès.") }]
    : liste;
  items.forEach((s, i) => setTimeout(() => {
    const d = document.createElement("div");
    d.className = "toast";
    d.innerHTML = "<span class='toast-emoji'>" + s.emoji + tr("</span><div><div class='gris'>🏆 Succès débloqué !</div><b>") + s.titre + "</b><div class='gris'>" + s.desc + "</div></div>";
    zone.appendChild(d);
    setTimeout(() => d.remove(), 5000);
  }, i * 900));
  if (document.body.dataset.page === "succes") rendreSucces();
}

// ----- Page Succès -----
function carteSucces(s, c) {
  const date = etat.succes[s.id];
  if (date) {
    return "<div class='trophee ok'><span class='t-emoji'>" + s.emoji + "</span><b>" + s.titre + "</b><div class='gris'>" + s.desc + tr("</div><div class='gris'>✅ Débloqué le ") + dateFr(date) + "</div></div>";
  }
  if (s.secret) {
    return tr("<div class='trophee'><span class='t-emoji'>🔒</span><b>Succès secret</b><div class='gris'>???</div></div>");
  }
  let prog = "";
  const p = s.progress ? s.progress(c) : null;
  if (p) {
    const f = v => v.toLocaleString(loc(), { maximumFractionDigits: v < 10 ? 2 : 0 });
    prog = "<div class='jauge'><div style='width:" + Math.min(100, p[0] / p[1] * 100) + "%'></div></div><div class='gris'>" + f(p[0]) + " / " + f(p[1]) + "</div>";
  }
  return "<div class='trophee'><span class='t-emoji'>" + s.emoji + "</span><b>" + s.titre + "</b><div class='gris'>" + s.desc + "</div>" + prog + "</div>";
}
function rendreSucces() {
  const c = contexteSucces(), total = SUCCES.length, fait = SUCCES.filter(s => etat.succes[s.id]).length;
  let html = tr("<div class='carte'><h2>🏆 Mes succès</h2><div class='enorme'>") + fait + " / " + total + "</div>" +
    "<div class='jauge'><div style='width:" + fait / total * 100 + "%'></div></div>" +
    tr("<p class='gris'>Les succès se débloquent tout seuls pendant que tu utilises le site. Certains sont secrets 🤫.</p></div>");
  for (const cat of CATEGORIES_SUCCES) {
    const liste = SUCCES.filter(s => s.cat === cat.id);
    html += "<div class='carte'><h2>" + cat.titre + " (" + liste.filter(s => etat.succes[s.id]).length + "/" + liste.length + ")</h2>" +
      "<div class='trophees'>" + liste.map(s => carteSucces(s, c)).join("") + "</div></div>";
  }
  $("#liste-succes").innerHTML = html;
}
function initSucces() { rendreSucces(); }
