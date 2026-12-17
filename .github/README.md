# MicroCRM · Intégration continue

Le [workflow CI](workflows/ci.yml) teste la révision récupérée par GitHub Actions. Le [plan de validation et de livraison](../adr/0001-livraison-microcrm.md) fixe le rôle des contrôles. Chaque job affiche le SHA dans son journal. Pour une pull request, vérifier la révision de fusion testée.

## Exécuter les contrôles

- Un push sur une branche, une PR vers `main`, la planification du lundi à 06 h UTC et le bouton **Run workflow** lancent les tests. Les déclencheurs manuel et planifié nécessitent le workflow sur la branche par défaut.
- Dans **Actions → MicroCRM CI**, ouvrir l’exécution du commit et les étapes **Angular** et **Spring Boot**. Les deux jobs sont indépendants. Relancer les jobs en erreur après diagnostic. Conserver les liens vers l’exécution et son résumé.
- Les rapports restent disponibles 30 jours sous **Artifacts**, même après un échec si les outils ont pu les produire. Les fichiers de livraison sont créés uniquement après réussite des tests du composant.

| Job | Commandes depuis une copie | Trace |
| --- | --- | --- |
| Angular | Dans `front/`, `npm ci` applique le verrou, `npm test` lance Jasmine une fois sous Chrome, `npm run build` optimise le site. | `reports-front` contient les cas Karma en JSON, le HTML et LCOV. L’artefact `client` contient `microcrm-front.zip` avec `index.html` à la racine. |
| Spring Boot | Dans `back/`, le wrapper Gradle 8.7 exécute `test jacocoTestReport`, puis `bootJar` crée le JAR Spring Boot. | `reports-back` contient les rapports JUnit, JaCoCo et les classes. L’artefact `api` contient `microcrm-back.jar`. |
| SonarQube Cloud | Sur `main` et les PR internes vers `main`, le scanner importe les classes et rapports des deux jobs. | Vérifier le SHA, les deux couvertures et le Quality Gate dans le projet Sonar. L’attente expire après 300 secondes. |

### Rejouer depuis la racine du dépôt

Le client nécessite Chrome ou Chromium. Le script npm fourni impose déjà un seul passage en mode headless. Le wrapper Gradle est lu avec `sh` car son bit exécutable est absent. Le Dockerfile actuel utilise un JDK 21, des sources Java 17 et le port 8080 pour l’API. Certaines indications historiques du guide serveur et du README racine concernent une ancienne image.

```bash
recette="$(mktemp -d)"
git archive HEAD front back .github/scripts/tests | tar -x -C "$recette"
(
  set -e
  cd "$recette/front"
  export CHROME_BIN="$(command -v google-chrome || command -v chromium)"
  mise exec node@20.20.2 -- npm ci
  mise exec node@20.20.2 -- npm test -- --code-coverage --karma-config=../.github/scripts/tests/karma.cjs
  python3 ../.github/scripts/tests/check-reports.py front
  mise exec node@20.20.2 -- npm run build
)
(
  set -e
  cd "$recette/back"
  mise exec java@21 -- sh gradlew --no-daemon -I ../.github/scripts/tests/jacoco.init.gradle test jacocoTestReport
  python3 ../.github/scripts/tests/check-reports.py back
  mise exec java@21 -- sh gradlew --no-daemon bootJar
)
```

[karma.cjs](scripts/tests/karma.cjs) réutilise la configuration du client et ajoute les rapports JSON et LCOV. [jacoco.init.gradle](scripts/tests/jacoco.init.gradle) active JaCoCo pour cette invocation. [check-reports.py](scripts/tests/check-reports.py) refuse les suites incomplètes ou en erreur et vérifie que des lignes ont été mesurées. Lors d’une évolution des suites, réviser les seuils de 8 et 2 tests avec le changement correspondant.

### Connecter SonarQube Cloud

1. Vérifier la liaison entre le dépôt GitHub et [MicroCRM dans SonarQube Cloud](https://sonarcloud.io/project/overview?id=Yann-Erwann_P7-integration-deploiement-continu-full-stack). Les arguments du [job Sonar](workflows/ci.yml) fixent l’organisation `sonaroken` et la clé publique du projet commun aux deux composants.
2. Dans les paramètres de l’organisation SonarQube Cloud, activer **Secretless analysis for GitHub Actions**. Dans le projet, sélectionner l’analyse par GitHub Actions et désactiver l’analyse automatique pour éviter deux analyses concurrentes.
3. Vérifier la première analyse de `main` puis celle d’une PR interne. Comparer les révisions, la couverture Java et TypeScript et le résultat du Quality Gate. Une mesure absente reste inconnue.

Seul le job Sonar peut demander une identité GitHub avec `id-token: write`. L’[action d’authentification OIDC](https://github.com/SonarSource/sonarqube-auth-action/tree/v1.2.0) échange cette identité contre un jeton temporaire limité au projet. Seule l’étape de scan reçoit ce jeton dans `SONAR_TOKEN`. Il n’y a aucune variable ni aucun secret Sonar à créer dans GitHub. Le cache ne contient que les analyseurs de `~/.sonar/cache`.

Les push sur une branche de travail, les contributions de forks et Dependabot exécutent les tests sans obtenir ce jeton. Sur les événements qui exigent Sonar, un échec d’authentification, des rapports manquants ou un refus du Quality Gate bloquent la livraison. La protection des fusions dépend des règles de branche configurées dans GitHub.

### Compatibilité Git du scanner

Lors de la [première analyse de main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50027182300/job/154216093997), JGit a refusé l’index SHA-256 avec `Unrecognized extended flags`. Avant le téléchargement des rapports, [prepare-sonar.sh](scripts/security/prepare-sonar.sh) recrée l’historique de la révision et de sa cible en SHA-1 dans le répertoire temporaire du runner. Il compare les chemins et les empreintes SHA-256 des fichiers. Un écart arrête le job.

Seul le scanner lit cette copie. L’option `sonar.scm.revision` identifie le commit GitHub original. Les identifiants internes de la copie ne servent ni aux publications ni aux releases. La détection automatique du projet classe les sources et tests. [sonar-project.properties](../sonar-project.properties) écarte les artefacts de l’indexation et fournit les chemins de couverture. Vérifier l’association du rapport avec le SHA GitHub dans SonarQube et réévaluer la copie lorsque JGit acceptera directement cet index.

### Choix des outils

Les actions sont fixées à des SHA complets. Checkout récupère l’historique pour Sonar. Setup Node et Setup Java sélectionnent les versions indépendamment de l’image du runner. Le cache npm suit le verrou. Setup Gradle contrôle le wrapper et gère le cache des dépendances. Les actions d’artefacts relient les jobs sans partager de répertoire de travail. Node 20.20.2 assure la compatibilité avec Angular 17 du dépôt. Prévoir leur migration conjointe.

Références consultées le 17 décembre 2026 · [Compatibilité Angular](https://angular.dev/reference/versions) · [Gradle et JaCoCo](https://docs.gradle.org/8.7/userguide/jacoco_plugin.html) · [SonarQube Cloud et GitHub Actions](https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/ci-based-analysis/github-actions-for-sonarcloud/) · [Sécurité des workflows](https://docs.github.com/en/actions/reference/security/secure-use).

## Recette et publication des images

Après les deux builds, la recette Compose et l’analyse Sonar autorisée peuvent avancer en parallèle. Le navigateur fournit ainsi un diagnostic même si Sonar est indisponible. Le job **Livraison GHCR** dépend des deux réussites. Les relances de diagnostic, pull requests et branches de travail n’ont aucun effet sur le registre.

1. Le job **Recette Compose** extrait le commit dans un répertoire temporaire. [docker-compose.yml](../docker-compose.yml) définit les cibles du [Dockerfile](../Dockerfile), les ports et les sondes. [docker-compose.images.yml](../docker-compose.images.yml) ajoute les noms et les étiquettes de révision. `docker compose build` construit la paire. `up --no-build --pull never --wait` attend les deux services sans remplacer les images.
2. [Le scénario Playwright](scripts/tests/browser/smoke.cjs) vérifie dans Chrome les deux collections, la relation depuis l’organisation, les requêtes POST et PUT et la relecture après actualisation. Il ajoute une fiche fictive dans l’instance de recette. Une erreur HTTP, une destination inattendue ou une donnée incohérente arrête le job. Seule la recette éphémère du runner est arrêtée.
3. [scan.sh](scripts/security/scan.sh) vérifie le SHA-256 de Trivy 0.77.0, analyse les images locales et examine le verrou npm, outils de développement inclus. [summarize.py](scripts/security/summarize.py) conserve dans `security` les identifiants, sévérités, composants et versions concernés. Les avis npm et les alertes élevées sont à qualifier. Une analyse incomplète échoue. Toute alerte critique dans les images bloque la validation de `main`. Pour corriger une dépendance protégée, obtenir l’accord du responsable, mettre à jour sur une branche dédiée et rejouer les contrôles.
4. Au premier passage d’un push sur `main`, `docker save` transmet la paire testée au job de publication pendant 24 heures. Ce job détient seul `packages: write`. Après `docker load`, [publish-images.sh](scripts/release/publish-images.sh) contrôle la révision, publie `ghcr.io/<propriétaire>/microcrm-front:<SHA>` et `microcrm-back:<SHA>` et compare les empreintes avec celles relues dans le registre. Il conserve les deux références dans l’artefact `delivery`. Si une seule publication aboutit, ne pas déployer cette paire.

### Démarrer en local

Depuis la racine avec Docker Compose, libérer les ports 4200 et 8080 ou employer une instance isolée. Aucun fichier d’environnement n’est nécessaire pour la construction locale.

```bash
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up --build -d --wait
docker compose -f docker-compose.yml ps
```

Ouvrir [le tableau de bord](http://localhost:4200). Caddy sert le client en HTTP. [L’API](http://localhost:8080/persons) est contactée par le navigateur du même poste. HSQLDB fonctionne en mémoire. Un redémarrage de l’API peut perdre les ajouts de la session.

Pour rejouer le test uniquement sur une instance de recette isolée, aller dans `$recette/.github/scripts/tests/browser` après extraction de la copie décrite plus haut. Exécuter `mise exec node@20.20.2 -- npm ci --ignore-scripts` puis `CHROME_BIN="$(command -v chromium)" mise exec node@20.20.2 -- npm test`. Adapter `CLIENT_PORT` et `API_PORT` si la recette utilise des ports locaux dédiés.

### Vérifier une livraison

Télécharger `images.env` depuis **delivery** et vérifier la paire de références par empreinte. Se connecter à GHCR si les paquets sont privés. Depuis le commit correspondant, sur un poste de recette isolé, adapter le chemin du fichier puis exécuter les commandes suivantes.

```bash
docker compose --env-file ./images.env -f docker-compose.yml -f docker-compose.images.yml pull
docker compose --env-file ./images.env -f docker-compose.yml -f docker-compose.images.yml up -d --no-build --wait
```

Rejouer le parcours navigateur. Pour revenir à la version précédente, utiliser sa révision et son fichier d’empreintes sur une cible compatible. La restauration des images ne récupère pas les fiches perdues. Consigner séparément la publication au registre et toute mise en service effective.

## Release GitHub sur tag

Le [workflow de release](workflows/release.yml) versionne ensemble le JAR et le site Angular. Le numéro identifie la livraison de MicroCRM. Les versions de développement de [Spring Boot](../back/build.gradle) et du [client](../front/package.json) restent inchangées.

### Choisir une version

La [configuration de semantic-release](release/.releaserc.json) applique [SemVer](https://semver.org/lang/fr/) aux titres des commits depuis la dernière version stable. Le changement le plus important l’emporte. Avec un titre seul, le scope réservé `breaking` rend une rupture explicite.

| Exemple de titre | Version à partir de `v1.2.3` |
| --- | --- |
| `fix(crm): restore contact editing` ou un gain mesuré avec `perf` | `v1.2.4` pour un correctif compatible |
| `feat(crm): filter contacts by organization` | `v1.3.0` pour une fonctionnalité compatible |
| `feat(breaking): replace the contact identifier format` | `v2.0.0` pour une rupture de compatibilité |
| Uniquement des commits `ci`, `docs` ou `test` | Aucune version stable supplémentaire |

### Déclencher et vérifier une publication

1. Choisir un commit livré sur `main`. Dans les 30 jours, vérifier que les artefacts `api`, `client` et `delivery` sont disponibles. La requête GitHub CLI du job **Identifier le push validé sur main** sélectionne le premier passage réussi d’un push portant le même SHA. Une relance de diagnostic ou une exécution de branche ne suffit pas.
2. **Tester une candidate.** Sur ce commit, pousser un tag tel que `v1.0.0-rc.1`. Le workflow reçoit la création du tag. La [bibliothèque semver](https://github.com/npm/node-semver) contrôle la version et la politique locale accepte les suffixes `-rc.N` avec N positif. Le workflow vérifie que le tag pointe toujours vers la révision testée. [GH Release](https://github.com/softprops/action-gh-release) publie automatiquement les fichiers et les notes, avec le statut de préversion. Une candidate est créée à la demande, sans branche de release dédiée.
3. **Vérifier la candidate.** Télécharger `microcrm-back.jar`, `microcrm-front.zip`, `images.env` et `SHA256SUMS`. Vérifier `sha256sum --check SHA256SUMS`. Sur une instance isolée, démarrer le JAR avec Java 21, extraire le site et le servir avec [Caddy](../misc/docker/Caddyfile). Rejouer la recette navigateur et contrôler la relation, la création et la modification après rechargement.
4. **Publier la stable.** Vérifier que `main` désigne toujours la révision approuvée. Depuis **Actions → MicroCRM Release → Run workflow**, sélectionner `main`. [semantic-release](https://github.com/semantic-release/semantic-release) calcule la version, crée le tag `vX.Y.Z`, génère les notes et joint les fichiers via [le plugin GitHub](https://github.com/semantic-release/github). Le job utilise Node 26.15.0 et le [verrou dédié](release/package-lock.json). Il ne publie aucun paquet npm. Le [jeton GitHub du workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow) ne déclenche pas une seconde exécution sur le tag ainsi créé.

La création directe d’un tag stable `vX.Y.Z` par un responsable déclenche aussi la publication automatique par GH Release. Dans ce cas, le responsable choisit le numéro. Utiliser une seule méthode par version. Les deux chemins vérifient les empreintes GHCR, l’intégrité des archives et leurs points d’entrée avant de calculer `SHA256SUMS`. Une preuve absente ou expirée bloque la publication. Seul le job final possède `contents: write`.
