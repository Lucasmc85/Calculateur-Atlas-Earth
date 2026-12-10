// Tests du tableau de bord de Mes stats (étape 6). Appelé par tests/run.js avec les outils de test.
module.exports = function (h) {
  const { g, test, egal, proche, charger, compte, calc } = h;
  const jourDirect = e => calc.jourMoyen(calc.loyerBase(e), calc.multiplicateur(e), e.heures, e);
  g("tableau de bord", () => {
    const t0 = Date.parse("2026-12-10T12:00:00Z");
    const base = { badges: 12, heures: 6, prix: 100, objectif: 5, loyerActuel: 2, loyerDate: "2026-12-10T12:00:00.000Z", loyerRythme: 0 };
    const e = compte({ commune: 40 }, base), d = calc.tableauDeBord(e, t0);
    test("revenu par jour = bilan (avec boost)", () => { proche(d.jour, calc.bilan(e).jour); egal(d.heures, 6); });
    test("objectif : 2 $ sur 5 $ = 40 %", () => { egal(d.objectif.est, 2); egal(d.objectif.obj, 5); proche(d.objectif.pct, 40); proche(d.objectif.reste, 3); });
    test("le loyer estimé avance avec le rythme mémorisé", () => proche(calc.tableauDeBord(compte({ commune: 40 }, Object.assign({}, base, { loyerRythme: 1e-5 })), t0 + 100000).objectif.est, 2.001));
    test("sans loyer saisi, l'estimation vaut 0", () => egal(calc.tableauDeBord(compte({ commune: 40 }, { objectif: 5 }), t0).objectif.est, 0));
    test("objectif dépassé : 100 % et rien à attendre", () => { const x = calc.tableauDeBord(compte({ commune: 40 }, Object.assign({}, base, { loyerActuel: 9 })), t0).objectif; egal(x.pct, 100); egal(x.reste, 0); });
    test("objectif à 0 : 0 %", () => egal(calc.tableauDeBord(compte({ commune: 40 }, Object.assign({}, base, { objectif: 0 })), t0).objectif.pct, 0));
    test("badges : 12 → palier 31 (manque 19, bonus 15 %, 3 800 AB, gain de revenu +4,545 %)", () => {
      const b = d.badges; egal(b.max, false); egal(b.manque, 19); egal(b.palier, 31); egal(b.bonusApres, 0.15); egal(b.ab, 3800); proche(b.gainPct, (1.15 / 1.10 - 1) * 100);
    });
    test("badges : 0 → palier 1 (+5 %) ; 101 → maximum", () => {
      const b0 = calc.tableauDeBord(compte({ commune: 40 }, { badges: 0 }), t0).badges; egal(b0.manque, 1); proche(b0.gainPct, 5);
      egal(calc.tableauDeBord(compte({ commune: 40 }, { badges: 101 }), t0).badges.max, true);
    });
    test("boost (France, 40 parcelles) : 31 de plus pour ×15 au lieu de ×20", () => { egal(d.boost.k, 31); egal(d.boost.mApres, 15); egal(d.boost.mAvant, 20); });
    test("boost : le gain est recalculé indépendamment", () => {
      const e2 = JSON.parse(JSON.stringify(e)); e2.n.commune += 31;
      proche(d.boost.gainJour, jourDirect(e2) - jourDirect(e)); egal(d.boost.baisse, d.boost.gainJour < -1e-15);
    });
    test("70 parcelles, 12 h : passer à 71 fait baisser le revenu (avertissement)", () => {
      const x = calc.tableauDeBord(compte({ commune: 70 }, { heures: 12, prix: 100 }), t0).boost;
      egal(x.k, 1); egal(x.baisse, true); if (!(x.gainJour < 0)) throw new Error("gain négatif attendu");
    });
    test("70 parcelles, 0 h : le palier ne fait pas baisser le revenu", () => egal(calc.tableauDeBord(compte({ commune: 70 }, { heures: 0 }), t0).boost.baisse, false));
    test("le tableau du pays choisi est utilisé (60 parcelles : 1 de plus au Royaume-Uni, 11 en France)", () => {
      egal(calc.tableauDeBord(compte({ commune: 60 }, { paysBoost: "gb" }), t0).boost.k, 1);
      egal(calc.tableauDeBord(compte({ commune: 60 }, { paysBoost: "fr" }), t0).boost.k, 11);
    });
    test("pas de palier : manuel, compte vide, dernier palier", () => {
      egal(calc.tableauDeBord(compte({ commune: 40 }, { auto: false }), t0).boost.raison, "manuel");
      egal(calc.tableauDeBord(compte({}), t0).boost.raison, "vide");
      egal(calc.tableauDeBord(compte({ commune: 500 }), t0).boost.raison, "aucun");
    });
    test("compte vide : aucun plantage, 0 partout", () => { const x = calc.tableauDeBord(compte({}), t0); egal(x.jour, 0); egal(x.objectif.pct, 0); });
    test("l'état reçu n'est pas modifié", () => { const avant = JSON.stringify(e); calc.tableauDeBord(e, t0); egal(JSON.stringify(e), avant); });
  });
  g("textes anglais du tableau de bord", () => {
    test("chaque nouvelle clé a une traduction", () => {
      const s = charger(JSON.stringify({ lang: "en" }));
      for (const k of ["📊 Tableau de bord", "💰 Par jour (avec boost)", "{0} h de boost par jour", "🏅 Prochain palier de badges", "🎬 Prochain palier de boost",
        "{0} badge(s) de plus pour atteindre {1} badges (bonus {2} %) : {3} Atlas Bucks", "{0} parcelle(s) de plus : ×{1} (au lieu de ×{2})", "⚠️ Le passage fait baisser ton revenu de {0} par jour.",
        "Les pubs regardées pendant un event prolongent le boost. Le Super Rent Boost ne s’applique que dans le pays où le compte a été créé."])
        if (s.run("tr(" + JSON.stringify(k) + ")") === k) throw new Error("pas de traduction : " + k);
    });
  });
};
