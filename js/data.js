// Données du jeu : modifie ici si Atlas Earth change ses taux.
// Loyer de base en dollars PAR SECONDE pour une parcelle.
const TAUX = {
  commune: 0.0000000011,
  rare: 0.0000000016,
  epique: 0.0000000022,
  legendaire: 0.0000000044
};
const NOMS = { commune: "⚪ Communes", rare: "🔵 Rares", epique: "🟣 Épiques", legendaire: "🟡 Légendaires" };

// Paliers de badges : [à partir de X badges, bonus de loyer]
const PALIERS_BADGES = [[1, 0.05], [11, 0.10], [31, 0.15], [61, 0.20], [101, 0.25]];

const VERSION = "4.0";

// Boost vidéo (localisation France) : [de X parcelles, à Y parcelles (null = sans limite), multiplicateur, taille du palier]
const PALIERS_BOOST = [
  [1, 70, 20, "70 parcelles"],
  [71, 100, 15, "30 parcelles"],
  [101, 135, 10, "35 parcelles"],
  [136, 170, 8, "35 parcelles"],
  [171, 200, 7, "30 parcelles"],
  [201, 250, 6, "50 parcelles"],
  [251, 300, 5, "50 parcelles"],
  [301, 350, 4, "50 parcelles"],
  [351, 400, 3, "50 parcelles"],
  [401, null, 2, "Illimité"]
];

// Coûts en Atlas Bucks (AB) – modifie ici si le jeu change
const COUT_BADGE = 200;        // un badge
const COUT_LEGENDAIRE = 2500;  // améliorer une parcelle en Légendaire
const AB_USD_BAS = 1 / 25;     // conversion du loyer : 25 AB pour 1 $
const AB_USD_HAUT = 0.05;      // prix d’achat approximatif : 100 AB ≈ 5 $
