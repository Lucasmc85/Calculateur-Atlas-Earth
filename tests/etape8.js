// Tests de l'étape 8 : thème sombre, bandeau de Noël, rappel de retrait. Appelé par tests/run.js avec les outils de test.
module.exports = function (h) {
  const { g, test, egal, profond, charger, compte, calc } = h;
  const le = (a, m, j, hh) => new Date(a, m - 1, j, hh === undefined ? 12 : hh).getTime();   // date locale (comme le bandeau)

  g("thème sombre", () => {
    test("auto suit l'appareil, clair et sombre forcent", () => {
      egal(calc.themeSombre("auto", true), true); egal(calc.themeSombre("auto", false), false);
      egal(calc.themeSombre("clair", true), false); egal(calc.themeSombre("sombre", false), true);
    });
    test("valeur inconnue : se comporte comme auto", () => { egal(calc.themeSombre("x", true), true); egal(calc.themeSombre(undefined, false), false); });
    test("le bouton fait tourner auto → clair → sombre → auto", () => { egal(calc.themeSuivant("auto"), "clair"); egal(calc.themeSuivant("clair"), "sombre"); egal(calc.themeSuivant("sombre"), "auto"); egal(calc.themeSuivant("zz"), "auto"); });
  });

  g("bandeau de Noël", () => {
    const e = (extra) => Object.assign({ noel: false, noelPropose: 0 }, extra);
    test("du 1er au 26 décembre : proposé", () => { for (const j of [1, 12, 25, 26]) egal(calc.noelProposable(e(), le(2026, 12, j)), true, "jour " + j); });
    test("hors période : jamais (30 nov, 27 déc, janvier, juillet)", () => { for (const [m, j] of [[11, 30], [12, 27], [12, 31], [1, 1], [7, 14]]) egal(calc.noelProposable(e(), le(2026, m, j)), false, m + "/" + j); });
    test("1er décembre à 00:00 et 26 décembre à 23:00 comptent (heure locale)", () => { egal(calc.noelProposable(e(), le(2026, 12, 1, 0)), true); egal(calc.noelProposable(e(), le(2026, 12, 26, 23)), true); });
    test("déjà en mode Noël : pas de bandeau", () => egal(calc.noelProposable(e({ noel: true }), le(2026, 12, 10)), false));
    test("déjà répondu cette année : pas de bandeau ; l'année suivante : de retour", () => {
      egal(calc.noelProposable(e({ noelPropose: 2026 }), le(2026, 12, 10)), false);
      egal(calc.noelProposable(e({ noelPropose: 2026 }), le(2027, 12, 10)), true);
    });
    test("la fonction ne modifie jamais l'état (le mode Noël n'est jamais activé tout seul)", () => { const x = e(); calc.noelProposable(x, le(2026, 12, 10)); egal(x.noel, false); egal(x.noelPropose, 0); });
  });

  g("rappel de retrait", () => {
    const t0 = Date.parse("2026-12-10T12:00:00Z"), D = "2026-12-10T12:00:00.000Z";
    const r = extra => compte({ commune: 40 }, Object.assign({ rappelRetrait: true, rappelFait: "", objectif: 5, loyerActuel: 6, loyerDate: D, loyerRythme: 0 }, extra));
    test("objectif atteint et rappel activé : à notifier", () => egal(calc.rappelRetraitDu(r(), t0), true));
    test("rappel désactivé : jamais", () => egal(calc.rappelRetraitDu(r({ rappelRetrait: false }), t0), false));
    test("objectif non atteint : pas de rappel", () => egal(calc.rappelRetraitDu(r({ loyerActuel: 4 }), t0), false));
    test("objectif à 0 : pas de rappel", () => egal(calc.rappelRetraitDu(r({ objectif: 0 }), t0), false));
    test("aucun loyer saisi : pas de rappel", () => egal(calc.rappelRetraitDu(compte({ commune: 40 }, { rappelRetrait: true, rappelFait: "", objectif: 5, loyerActuel: 0, loyerDate: null }), t0), false));
    test("le loyer estimé avance avec le temps : le rappel arrive au bon moment", () => {
      const e = r({ loyerActuel: 4.9, loyerRythme: 1e-5 });          // +0,00001 $ par seconde : 0,1 $ manquent = 10 000 s
      egal(calc.rappelRetraitDu(e, t0 + 9000 * 1000), false); egal(calc.rappelRetraitDu(e, t0 + 10001 * 1000), true);
    });
    test("une seule fois par objectif : une fois notifié, plus de rappel", () => {
      const e = r(); e.rappelFait = calc.signatureRappel(e); egal(calc.rappelRetraitDu(e, t0), false);
    });
    test("nouvel objectif ou loyer ressaisi (remise à zéro) : le rappel est réarmé", () => {
      const e = r(); e.rappelFait = calc.signatureRappel(e);
      egal(calc.rappelRetraitDu(Object.assign({}, e, { objectif: 1 }), t0), true, "autre objectif");
      egal(calc.rappelRetraitDu(Object.assign({}, e, { loyerDate: "2026-12-11T08:00:00.000Z", loyerActuel: 6 }), t0 + 86400000), true, "loyer ressaisi");
    });
    test("l'état reçu n'est pas modifié", () => { const e = r(), avant = JSON.stringify(e); calc.rappelRetraitDu(e, t0); egal(JSON.stringify(e), avant); });
  });

  g("état : nouvelles clés (thème, Noël, rappel)", () => {
    const { run } = h.charger();
    const defauts = run("DEFAUTS"), V = run("VALIDATEURS");
    const valide = (k, v) => V[k](v);
    test("chaque clé de DEFAUTS a un validateur (sinon nettoyerEtat la supprime)", () => { for (const k of Object.keys(defauts)) if (typeof V[k] !== "function") throw new Error("validateur manquant : " + k); });
    test("valeurs par défaut", () => { egal(defauts.theme, "auto"); egal(defauts.noelPropose, 0); egal(defauts.rappelRetrait, false); egal(defauts.rappelFait, ""); });
    test("theme : seulement auto, clair ou sombre", () => { for (const v of ["auto", "clair", "sombre"]) egal(valide("theme", v), v); for (const v of ["dark", "", null, 1, "<b>"]) egal(valide("theme", v), undefined, String(v)); });
    test("noelPropose : entier borné ; texte et booléens refusés", () => { egal(valide("noelPropose", 2026), 2026); egal(valide("noelPropose", 1e9), 9999); egal(valide("noelPropose", -4), 0); egal(valide("noelPropose", "x"), undefined); egal(valide("noelPropose", true), undefined); });
    test("rappelRetrait : booléen seulement", () => { egal(valide("rappelRetrait", true), true); egal(valide("rappelRetrait", "oui"), undefined); egal(valide("rappelRetrait", 1), undefined); });
    test("rappelFait : texte court seulement", () => { egal(valide("rappelFait", "5|2026-12-10T12:00:00.000Z"), "5|2026-12-10T12:00:00.000Z"); egal(valide("rappelFait", "x".repeat(81)), undefined); egal(valide("rappelFait", 5), undefined); });
    test("une sauvegarde v5.3.6 (sans ces clés) s'importe : valeurs par défaut, rien de perdu", () => {
      const e = run("etatDepuisSauvegarde")({ n: { commune: 12 }, badges: 3, schema: 4, noel: true }, { lang: "fr", menu: null }, { rejets: 0 });
      egal(e.theme, "auto"); egal(e.rappelRetrait, false); egal(e.noelPropose, 0); egal(e.n.commune, 12); egal(e.badges, 3); egal(e.noel, true); egal(e.schema, 5);
    });
    test("import : le thème et le rappel restent ceux de l'appareil", () => {
      const e = run("etatDepuisSauvegarde")({ n: { commune: 1 }, theme: "sombre", rappelRetrait: true, rappelFait: "a|b" }, { lang: "fr", menu: null, theme: "clair", rappelRetrait: false, rappelFait: "" }, { rejets: 0 });
      egal(e.theme, "clair"); egal(e.rappelRetrait, false); egal(e.rappelFait, "");
    });
    test("import avec valeurs piégées : rejetées et comptées", () => {
      const rapport = { rejets: 0 };
      run("etatDepuisSauvegarde")({ n: { commune: 1 }, theme: "<img src=x>", noelPropose: "x", rappelRetrait: "oui" }, { lang: "fr", menu: null }, rapport);
      egal(rapport.rejets, 3);
    });
  });

  g("textes anglais de l'étape 8", () => {
    test("chaque nouvelle clé a une traduction anglaise", () => {
      const s = charger(JSON.stringify({ lang: "en" }));
      for (const k of ["<button id='btn-theme'>🌓 <span class='txt'>Thème</span></button>", "Thème automatique (suit ton appareil) : clique pour choisir le thème clair", "Thème clair : clique pour choisir le thème sombre", "Thème sombre : clique pour revenir au thème automatique",
        "C’est le mois de Noël ! Veux-tu activer le mode Noël ?", "Non merci", "Activer le mode Noël", "🔔 Rappel de retrait", "Activer le rappel", "Désactiver le rappel", "Rappel activé.", "Rappel désactivé.",
        "Notifications bloquées dans ton navigateur : le rappel s’affichera seulement dans la page.", "Ce navigateur ne gère pas les notifications : le rappel s’affichera seulement dans la page.", "🎉 Objectif de retrait atteint !", "Ton loyer estimé atteint {0} : tu peux passer à l’action dans l’app."])
        if (s.run("tr(" + JSON.stringify(k) + ")") === k) throw new Error("pas de traduction : " + k);
    });
  });
};
