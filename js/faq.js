// ===== FAQ / glossaire (page faq.html) =====
// Règle : AUCUN chiffre écrit en dur dans les textes. Tout nombre vient de data.js par un marqueur nommé {NOM} (voir FAQ_VALEURS)
// ou par les gabarits de liste (GAB_RARETE, GAB_BADGE, GAB_BOOST), qui reçoivent des valeurs calculées depuis data.js. tests/etape9.js le vérifie.
const nbFaq = (v, max) => v.toLocaleString(loc(), { maximumFractionDigits: max === undefined ? 2 : max });
const usdFaq = x => LANG === "en" ? "$" + x : x + " $";
const FAQ_VALEURS = {
  AB_PAR_USD: () => nbFaq(AB_PAR_USD),
  AB_USD_BAS: () => nbFaq(AB_USD_BAS),
  AB_USD_HAUT: () => nbFaq(AB_USD_HAUT),
  COUT_BADGE: () => nbFaq(COUT_BADGE),
  COUT_LEGENDAIRE: () => nbFaq(COUT_LEGENDAIRE)
};
const GAB_RARETE = "{0} : {1} par seconde, soit {2} par jour";
const GAB_BADGE = "à partir de {0} badge(s) : bonus de +{1} %";
const GAB_BOOST = "{0} : de ×{1} (jusqu’à {2} parcelles) à ×{3} (à partir de {4} parcelles)";
const FAQ_ENTREES = [
  { id: "ab", titre: "🪙 Atlas Bucks (AB)",
    texte: "La monnaie du jeu. Ton loyer peut être converti en AB à raison de {AB_PAR_USD} AB pour un dollar, donc un AB vaut {AB_USD_BAS} $ de loyer converti. À l’achat, un AB coûte environ {AB_USD_HAUT} $ (valeur approximative, à vérifier dans l’app). Un badge coûte {COUT_BADGE} AB et l’amélioration d’une parcelle en Légendaire {COUT_LEGENDAIRE} AB." },
  { id: "parcelle", titre: "🌍 Parcelle et raretés",
    texte: "Une parcelle est un terrain du jeu qui te rapporte un loyer à chaque seconde. Il existe quatre raretés : plus elle est rare, plus le loyer de base est élevé. Il ne change pas selon le pays.",
    liste: () => Object.keys(TAUX).map(k => msgBoost(GAB_RARETE, NOMS[k], usdFaq(nbFaq(TAUX[k], 10)), usdFaq(nbFaq(TAUX[k] * 86400, 6)))) },
  { id: "badges", titre: "🏅 Badges et paliers",
    texte: "Un badge s’obtient en jouant (ou en l’achetant). Le nombre de badges donne un bonus de loyer par palier, appliqué à tout ton loyer de base :",
    liste: () => PALIERS_BADGES.map(p => msgBoost(GAB_BADGE, nbFaq(p[0]), nbFaq(Math.round(p[1] * 100)))) },
  { id: "boost", titre: "🎬 Boost vidéo et paliers par pays",
    texte: "En regardant une publicité, tu boostes ton loyer : il est multiplié tant que le boost est actif. Le multiplicateur dépend du nombre de parcelles que tu possèdes (il baisse par palier quand tu en as plus) et du pays du joueur. Tableaux utilisés par le calculateur :",
    liste: () => Object.keys(TABLES_BOOST).map(g => {
      const t = TABLES_BOOST[g], pays = BOOST_PAYS.filter(p => p.groupe === g).map(p => p.drapeau + " " + p.nom).join(", ");
      return msgBoost(GAB_BOOST, pays, nbFaq(t[0][2]), nbFaq(t[0][1]), nbFaq(t[t.length - 1][2]), nbFaq(t[t.length - 1][0]));
    }),
    suite: "Les tableaux complets, avec leur statut (vérifié ou communautaire), sont sur la page Boost vidéo." },
  { id: "srb", titre: "⚡ Super Rent Boost",
    texte: "Un événement pendant lequel le boost vidéo est fortement multiplié pour tous, quel que soit le nombre de parcelles. L’aide officielle ne donne ni durée ni fréquence fixes : le calculateur te laisse régler ton scénario sur la page Revenus. Il ne s’applique que dans le pays où le compte a été créé." },
  { id: "loyer", titre: "💰 Loyer",
    texte: "L’argent que rapportent tes parcelles, seconde après seconde, en dollars. Le loyer de base dépend de la rareté ; il est augmenté par le bonus des badges, puis multiplié pendant les boosts. Les heures de boost par jour sont ton réglage : le site ne les mesure pas." },
  { id: "retrait", titre: "💸 Retrait et conversion",
    texte: "Le loyer s’accumule dans l’app. Tu peux le convertir en Atlas Bucks, à raison de {AB_PAR_USD} AB pour un dollar, ou le retirer en argent réel. Les montants minimums sont indiqués sur la page Mon compte avec leur source : vérifie-les dans l’app." }
];
// Tous les gabarits (français) : sert aux tests (aucun chiffre écrit en dur)
const FAQ_GABARITS = [GAB_RARETE, GAB_BADGE, GAB_BOOST].concat(...FAQ_ENTREES.map(f => [f.titre, f.texte].concat(f.suite ? [f.suite] : [])));
const faqTexte = gab => tr(gab).replace(/\{([A-Z_]+)\}/g, (m, nom) => FAQ_VALEURS[nom] ? FAQ_VALEURS[nom]() : m);
// Entrées prêtes à afficher : { id, titre, texte, liste: [texte], suite }
function faqEntrees() {
  return FAQ_ENTREES.map(f => ({ id: f.id, titre: tr(f.titre), texte: faqTexte(f.texte), liste: f.liste ? f.liste() : [], suite: f.suite ? tr(f.suite) : "" }));
}
