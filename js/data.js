// Données du jeu : modifie ici si Atlas Earth change ses taux.
// Loyer de base en dollars PAR SECONDE pour une parcelle.
const TAUX = {
  commune: 0.0000000011,
  rare: 0.0000000016,
  epique: 0.0000000022,
  legendaire: 0.0000000044
};
const NOMS = { commune: tr("⚪ Communes"), rare: tr("🔵 Rares"), epique: tr("🟣 Épiques"), legendaire: tr("🟡 Légendaires") };

// Paliers de badges : [à partir de X badges, bonus de loyer]
const PALIERS_BADGES = [[1, 0.05], [11, 0.10], [31, 0.15], [61, 0.20], [101, 0.25]];

const VERSION = "5.7";

// Date de la dernière vérification des taux, paliers et coûts dans le centre d’aide officiel : affichée dans le pied de page de chaque page et sur la page Infos.
const DATE_DONNEES = "2026-12-02T12:00:00Z";
// Version des DONNÉES du jeu (pas du site) : à changer, avec DATE_DONNEES, dès que TAUX, PALIERS_BADGES, les coûts ou un tableau de boost changent.
// Quand elle change entre deux visites, un bandeau prévient une seule fois que les résultats ont pu changer.
const VERSION_DONNEES = "2026-12-02";
const URL_AIDE = "https://atlasreality.helpshift.com/hc/en/3-atlas-earth/";   // centre d’aide officiel (page Infos et FAQ)

// API publique et gratuite (sans clé) du taux EUR/USD : Frankfurter, taux de référence de la Banque centrale européenne. Appelée seulement au clic sur la page Euros (français).
const API_TAUX_EUR = "https://api.frankfurter.dev/v1/latest?from=EUR&to=USD";

// Boost vidéo, groupe « eu » (France, Allemagne, Pays-Bas, Espagne, Italie) : [de X parcelles, à Y parcelles (null = sans limite), multiplicateur, taille du palier]
const PALIERS_BOOST_FR = [
  [1, 70, 20, tr("70 parcelles")],
  [71, 100, 15, tr("30 parcelles")],
  [101, 135, 10, tr("35 parcelles")],
  [136, 170, 8, tr("35 parcelles")],
  [171, 200, 7, tr("30 parcelles")],
  [201, 250, 6, tr("50 parcelles")],
  [251, 300, 5, tr("50 parcelles")],
  [301, 350, 4, tr("50 parcelles")],
  [351, 400, 3, tr("50 parcelles")],
  [401, null, 2, tr("Illimité")]
];

// Coûts en Atlas Bucks (AB) – modifie ici si le jeu change
const COUT_BADGE = 200;        // un badge
const COUT_LEGENDAIRE = 2500;  // améliorer une parcelle en Légendaire
const AB_PAR_USD = 25;         // conversion du loyer : 25 AB pour 1 $
const AB_USD_BAS = 1 / AB_PAR_USD;
const AB_USD_HAUT = 0.05;      // prix d’achat approximatif : 100 AB ≈ 5 $

// Boost vidéo, groupe « us » (États-Unis) : même format.
const PALIERS_BOOST_US = [
  [1, 150, 30, "150 parcels"],
  [151, 220, 20, "70 parcels"],
  [221, 290, 15, "70 parcels"],
  [291, 365, 12, "75 parcels"],
  [366, 435, 10, "70 parcels"],
  [436, 545, 8, "110 parcels"],
  [546, 625, 7, "80 parcels"],
  [626, 730, 6, "105 parcels"],
  [731, 875, 5, "145 parcels"],
  [876, 1100, 4, "225 parcels"],
  [1101, 1500, 3, "400 parcels"],
  [1501, null, 2, "Unlimited"]
];

// ===== Pays du boost : 20 pays répartis en 7 groupes de tableaux (réglage indépendant de la langue) =====
// Les tableaux des autres groupes sont des données communautaires fournies par l’auteur du site, à confirmer dans l’app.
// Pour changer une tranche : modifie le tableau du groupe. Pour ajouter un pays : une ligne dans BOOST_PAYS (un pays = un seul groupe).
// Libellé de la taille d’un palier (4e valeur de chaque ligne), calculé comme pour PALIERS_BOOST_FR
const palierBoost = (de, a, m) => [de, a, m, a === null ? tr("Illimité") : tr("{0} parcelles").replace("{0}", () => String(a - de + 1))];
const TABLES_BOOST = {
  eu: PALIERS_BOOST_FR,   // France, Allemagne, Pays-Bas, Espagne, Italie (alias : le même tableau)
  intl: [palierBoost(1, 60, 20), palierBoost(61, 100, 15), palierBoost(101, 150, 10), palierBoost(151, 180, 8), palierBoost(181, 220, 7), palierBoost(221, 250, 6), palierBoost(251, 300, 5), palierBoost(301, 350, 4), palierBoost(351, 450, 3), palierBoost(451, null, 2)],   // Canada, Australie, Royaume-Uni, Irlande, Nouvelle-Zélande, Afrique du Sud
  mx: [palierBoost(1, 50, 20), palierBoost(51, 85, 15), palierBoost(86, 100, 12), palierBoost(101, 140, 8), palierBoost(141, 175, 7), palierBoost(176, 225, 5), palierBoost(226, 300, 4), palierBoost(301, 400, 3), palierBoost(401, null, 2)],   // Mexique
  asie: [palierBoost(1, 50, 20), palierBoost(51, 70, 15), palierBoost(71, 105, 12), palierBoost(106, 130, 8), palierBoost(131, 150, 7), palierBoost(151, 175, 6), palierBoost(176, 200, 5), palierBoost(201, 225, 4), palierBoost(226, 300, 3), palierBoost(301, null, 2)],   // Japon, Corée du Sud
  br: [palierBoost(1, 60, 20), palierBoost(61, 75, 15), palierBoost(76, 100, 12), palierBoost(101, 120, 10), palierBoost(121, 150, 8), palierBoost(151, 200, 6), palierBoost(201, 250, 5), palierBoost(251, 300, 4), palierBoost(301, 400, 3), palierBoost(401, null, 2)],   // Brésil
  nord: [palierBoost(1, 30, 15), palierBoost(31, 50, 12), palierBoost(51, 70, 8), palierBoost(71, 105, 5), palierBoost(106, 130, 4), palierBoost(131, 150, 3), palierBoost(151, null, 2)],   // Suède, Finlande, Norvège, Danemark
  us: PALIERS_BOOST_US    // États-Unis (alias : le même tableau)
};
// statut : "verifie" = vérifié dans le centre d’aide officiel (le 2 décembre 2026) ; "communaute" = à confirmer dans l’app
const BOOST_VERIFIE_LE = DATE_DONNEES;
const BOOST_PAYS = [
  { id: "fr", nom: tr("France"), drapeau: "🇫🇷", groupe: "eu", statut: "verifie", verifie: BOOST_VERIFIE_LE },
  { id: "de", nom: tr("Allemagne"), drapeau: "🇩🇪", groupe: "eu", statut: "communaute" },
  { id: "nl", nom: tr("Pays-Bas"), drapeau: "🇳🇱", groupe: "eu", statut: "communaute" },
  { id: "es", nom: tr("Espagne"), drapeau: "🇪🇸", groupe: "eu", statut: "communaute" },
  { id: "it", nom: tr("Italie"), drapeau: "🇮🇹", groupe: "eu", statut: "communaute" },
  { id: "ca", nom: tr("Canada"), drapeau: "🇨🇦", groupe: "intl", statut: "communaute" },
  { id: "au", nom: tr("Australie"), drapeau: "🇦🇺", groupe: "intl", statut: "communaute" },
  { id: "gb", nom: tr("Royaume-Uni"), drapeau: "🇬🇧", groupe: "intl", statut: "communaute" },
  { id: "ie", nom: tr("Irlande"), drapeau: "🇮🇪", groupe: "intl", statut: "communaute" },
  { id: "nz", nom: tr("Nouvelle-Zélande"), drapeau: "🇳🇿", groupe: "intl", statut: "communaute" },
  { id: "za", nom: tr("Afrique du Sud"), drapeau: "🇿🇦", groupe: "intl", statut: "communaute" },
  { id: "mx", nom: tr("Mexique"), drapeau: "🇲🇽", groupe: "mx", statut: "communaute" },
  { id: "jp", nom: tr("Japon"), drapeau: "🇯🇵", groupe: "asie", statut: "communaute" },
  { id: "kr", nom: tr("Corée du Sud"), drapeau: "🇰🇷", groupe: "asie", statut: "communaute", note: tr("Pays absent de la liste officielle consultée : tableau communautaire, à confirmer dans ton app.") },
  { id: "br", nom: tr("Brésil"), drapeau: "🇧🇷", groupe: "br", statut: "communaute" },
  { id: "se", nom: tr("Suède"), drapeau: "🇸🇪", groupe: "nord", statut: "communaute" },
  { id: "fi", nom: tr("Finlande"), drapeau: "🇫🇮", groupe: "nord", statut: "communaute" },
  { id: "no", nom: tr("Norvège"), drapeau: "🇳🇴", groupe: "nord", statut: "communaute" },
  { id: "dk", nom: tr("Danemark"), drapeau: "🇩🇰", groupe: "nord", statut: "communaute" },
  { id: "us", nom: tr("États-Unis"), drapeau: "🇺🇸", groupe: "us", statut: "verifie", verifie: BOOST_VERIFIE_LE }
];
const IDS_PAYS = BOOST_PAYS.map(p => p.id);
const ID_PERSO = "perso";        // valeur de paysBoost quand on utilise « Mon tableau » (etat.boostPerso)
const MAX_LIGNES_BOOST = 30;     // nombre maximum de lignes de « Mon tableau »

// ===== Pages du menu : [identifiant, fichier, titre] =====
// Pour ajouter une page : une entrée ici (et dans NOEL_EMOJIS et la table d'init de app.js).
// En anglais la page Euros n'existe pas (EUROS_ACTIFS, voir langue.js) : LIENS ne contient que les pages visibles dans la langue active.
const LIENS_TOUS = [["stats", "index.html", tr("🏠 Mes stats")], ["revenus", "revenus.html", tr("💰 Revenus")], ["objectif", "objectif.html", tr("🎯 Objectif revenu")], ["achat", "achat.html", tr("🛒 Achat et simulateur")], ["evolution", "evolution.html", tr("📈 Évolution")], ["boost", "boost-video.html", tr("🎬 Boost vidéo")], ["badges", "badges.html", "🏅 Badges"], ["compte", "compte.html", tr("🧾 Mon compte")], ["euros", "euros.html", "💶 Euros"], ["succes", "succes.html", tr("🏆 Succès")], ["faq", "faq.html", "❓ FAQ"], ["infos", "infos.html", tr("ℹ️ Infos")]];
const LIENS = LIENS_TOUS.filter(l => l[0] !== "euros" || EUROS_ACTIFS);
