# Tests du calculateur

Aucune dépendance : il suffit d'avoir [Node.js](https://nodejs.org) (version 18 ou plus récente).

## Lancer les tests

Depuis le dossier du site :

```
npm test
```

ou, sans npm :

```
node tests/run.js
```

Le script affiche `✓ N test(s) réussi(s)` (code de sortie 0) ou la liste des tests en échec (code de sortie 1).

## Ce qui est testé

- `js/calcul.js` : badges (aux seuils), multiplicateur de boost (aux bornes des tableaux France et États-Unis),
  `parJour` / `jourMoyen` avec et sans Super Rent Boost, `bilan`, `besoinParcelles` (cas simple, palier de boost
  qui fait retomber le revenu, compte vide, objectif impossible).
- `tests/references-v5.2.json` : résultats de comptes d'exemple calculés avec le code de la v5.2, avant le
  déplacement des formules dans `calcul.js`. Ils garantissent que les formules n'ont pas bougé.
- Migration des données (`migrer()` dans `js/app.js`) : une sauvegarde d'avant le schéma est migrée sans perte,
  la migration est rejouable, les valeurs invalides sont ignorées.

Le test charge les vrais fichiers du site dans un contexte Node isolé : `langue.js`, `data.js`, `succes.js`, `calcul.js`
en entier, et `app.js` jusqu'à la ligne « FIN DE L'ÉTAT » (la partie sans DOM). Ne mets donc rien qui touche
au DOM avant cette ligne dans `app.js`.

- `tests/etape8.js` : thème sombre (3 états), bandeau de Noël (1–26 décembre, heure locale, jamais activé tout seul), rappel de retrait (une fois par objectif, réarmé si l'objectif ou le loyer change), validateurs des nouvelles clés, import (thème et rappel restent ceux de l'appareil), traductions EN.

- `tests/etape9.js` : FAQ (gabarits sans aucun chiffre, tous les nombres rendus en FR et EN se déduisent de `data.js`, `faq.html` sans chiffre), date des données (`DATE_DONNEES`, `VERSION_DONNEES`), détecteur de changement de données et sa migration (schéma 5).

- `tests/etape10.js` : les 49 succès (id uniques, les 32 d'avant intacts, traductions EN, seuils croissants), chaque nouveau succès à son seuil exact, paliers lus dans le tableau de boost du pays, « Complétiste » évalué en dernier, secrets masqués, `changementsLangue` et `drapeaux` (validation, fusion entre onglets, migration 6).

## Ajouter un test

Dans `tests/run.js`, ajoute un `test("nom", () => { … })` dans un groupe `g("…", () => { … })` avec `egal(obtenu, attendu)`,
`proche(…)` (nombres à virgule) ou `profond(…)` (objets). Pour tester une fonction avec un autre état, passe-le en argument :
`calc.bilan(compte({ commune: 500 }))`.

Quand tu ajoutes une migration (`MIGRATIONS[N]` et `SCHEMA_ACTUEL` dans `app.js`), mets à jour le test
« le schéma actuel est … » et ajoute un test qui migre une ancienne sauvegarde.

## Changer de version

`node tools/version.js 5.3.1` met à jour `VERSION` dans `js/data.js` et tous les `?v=` des pages HTML.
