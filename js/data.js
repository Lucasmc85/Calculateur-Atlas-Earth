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

const VERSION = "5.1";

// Boost vidéo (localisation France) : [de X parcelles, à Y parcelles (null = sans limite), multiplicateur, taille du palier]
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
const AB_USD_BAS = 1 / 25;     // conversion du loyer : 25 AB pour 1 $
const AB_USD_HAUT = 0.05;      // prix d’achat approximatif : 100 AB ≈ 5 $

// Boost vidéo (États-Unis) : même format. Utilisé quand le site est en anglais.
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
// Tableau utilisé par tout le site : France en français, États-Unis en anglais
const PALIERS_BOOST = LANG === "en" ? PALIERS_BOOST_US : PALIERS_BOOST_FR;
