// ===== Mes stats : tableau de bord (étape 6) =====
// Les calculs sont dans calcul.js (tableauDeBord) ; ici : affichage seulement. 4 tuiles-liens, recalculées à chaque modification de la page.
function initBord() {
  const bord = document.createElement("div");
  bord.className = "carte"; bord.id = "bord";
  $("main").insertBefore(bord, $("main").firstChild);
  const tuileLien = (href, titre, gros, detail) => "<a class='tuile tuile-lien' href='" + href + "'><div class='gris'>" + titre + "</div><div class='gros'>" + gros + "</div><div class='gris'>" + detail + "</div></a>";
  const raisons = { manuel: "le multiplicateur est saisi à la main (Mes stats) : il n’y a pas de palier", vide: "tu n’as pas encore de parcelle", aucun: "pas de palier de boost suivant" };
  const rendre = () => {
    const d = tableauDeBord(), t = +etat.eur || 1.11, o = d.objectif, b = d.badges, x = d.boost;
    const t1 = tuileLien("revenus.html", tr("💰 Par jour (avec boost)"), usd(d.jour), msgBoost("{0} h de boost par jour", n1(d.heures)) + (EUROS_ACTIFS ? " · " + eur(d.jour / t) : ""));
    const t2 = tuileLien("compte.html", tr("🎯 Objectif de retrait"), n1(o.pct) + " %", o.obj ? usd(o.est) + " / " + usd(o.obj) : tr("Choisis un objectif."));
    const t3 = tuileLien("badges.html", tr("🏅 Prochain palier de badges"), b.max ? "✅" : "+" + n1(b.gainPct) + " %",
      b.max ? tr("Palier maximum atteint (+25 %).") : msgBoost("{0} badge(s) de plus pour atteindre {1} badges (bonus {2} %) : {3} Atlas Bucks", n1(b.manque), n1(b.palier), Math.round(b.bonusApres * 100), n1(b.ab)));
    const t4 = tuileLien("boost-video.html", tr("🎬 Prochain palier de boost"), x.raison ? "—" : "×" + fmt(x.mApres),
      x.raison ? tr(raisons[x.raison]) : msgBoost("{0} parcelle(s) de plus : ×{1} (au lieu de ×{2})", n1(x.k), fmt(x.mApres), fmt(x.mAvant)) +
        (x.baisse ? " " + msgBoost("⚠️ Le passage fait baisser ton revenu de {0} par jour.", usd(-x.gainJour)) : ""));
    bord.innerHTML = "<h2>" + tr("📊 Tableau de bord") + "</h2><div class='grille'>" + t1 + t2 + t3 + t4 + "</div>";
  };
  document.addEventListener("input", rendre);     // après les gestionnaires des champs : etat est déjà à jour
  document.addEventListener("change", rendre);
  rendre();
}
