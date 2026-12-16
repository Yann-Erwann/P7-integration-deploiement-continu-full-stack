# MicroCRM · Client Angular

Le tableau de bord d’Orion affiche les personnes et les organisations fournies par l’[API Spring Boot](../back/HELP.md). Les [routes](src/app/app.routes.ts) ouvrent les fiches depuis les deux listes. Le [guide de recette P7](../docs/README.md) décrit le parcours complet à vérifier avec le serveur.

## Démarrer en développement

Depuis la racine du dépôt, préparer la [copie de recette](../docs/README.md#état-du-dépôt). Dans son dossier `front/`, utiliser Node.js et npm avec les versions compatibles avec le [verrou](package-lock.json). Le [README racine](../README.md) demande npm 10.2.4 ou ultérieur. Cet exemple utilise Node.js 20.20.2 avec `mise`. La CLI Angular 17.3.7 et Angular 17.3.8 sont installés localement par `npm ci`.

```bash
mise exec node@20.20.2 -- npm ci
mise exec node@20.20.2 -- npm start
```

Démarrer aussi l’API dans un autre terminal et ouvrir [le client local](http://localhost:4200/). Le [paramètre API_BASE_URL](src/app/config.ts) fixe l’adresse `http://localhost:8080` du point de vue du navigateur. Sur un autre poste, `localhost` désigne ce poste. Vérifier l’adresse accessible avant tout déploiement distant.

## Construire et tester

Dans le même dossier de travail, après installation des dépendances, lancer les scripts du [manifeste](package.json). Pour les tests, prévoir Chrome ou Chromium et renseigner `CHROME_BIN` avec le chemin de l’exécutable si la détection échoue.

```bash
mise exec node@20.20.2 -- npm run build
mise exec node@20.20.2 -- npm test -- --watch=false --browsers=ChromeHeadless
```

- **Build.** La [configuration Angular](angular.json) sélectionne la production par défaut. Vérifier `dist/microcrm/browser/index.html` et les ressources associées. La cible `front` du [Dockerfile](../Dockerfile) copie ce répertoire dans `/app/front`, servi par [Caddy](../misc/docker/Caddyfile).
- **Tests.** Les six fichiers `*.spec.ts` déclarent huit cas Jasmine, principalement sur le titre et la création des composants et services. La commande sélectionne un seul navigateur et termine après la suite. Conserver le résultat effectif et le code de sortie dans GitHub Actions.
- **Couverture.** L’option `--code-coverage` active la mesure. La [configuration Karma](karma.conf.js) prévoit un rapport HTML sous `coverage/microcrm/` et une synthèse texte. Vérifier le format et l’import dans SonarQube Cloud avant d’annoncer un taux de couverture.

## Vérifier le client avec l’API

1. Sur l’accueil, examiner les appels de [PersonService](src/app/person.service.ts) et [OrganizationService](src/app/organization.service.ts). Comparer les lignes affichées aux collections `_embedded.persons` et `_embedded.organizations`.
2. Ouvrir une fiche et vérifier la relation avec l’autre collection. Sur des données fictives, enregistrer une modification et relire la fiche. En cas d’échec, relever la méthode, l’origine, le statut et les éventuels messages CORS sans partager de coordonnées personnelles.
3. Sous Compose, vérifier également le chargement direct d’une route de détail. Identifier les événements à transmettre au tableau de bord local. Les accès au serveur web et les erreurs JavaScript observées dans le navigateur constituent deux sources distinctes.

Les tests fournis utilisent un client HTTP de test. Aucune cible de bout en bout n’est déclarée dans `angular.json`. Consigner séparément le résultat de la recette navigateur et celui de Jasmine.
