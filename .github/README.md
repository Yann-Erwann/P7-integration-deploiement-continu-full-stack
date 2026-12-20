# MicroCRM · Intégration continue

Le [workflow CI](workflows/ci.yml) teste la révision récupérée par GitHub Actions. Le [plan de validation et de livraison](../adr/0001-livraison-microcrm.md) fixe le rôle des contrôles. Pour une pull request, vérifier la révision de fusion testée. [Voir le diagramme CI dans Archify](https://yann-erwann.github.io/P7-integration-deploiement-continu-full-stack/#cicd).

## Exécuter les contrôles

- Chaque push de branche et chaque ouverture, mise à jour ou réouverture de PR lance les tests, quelle que soit la cible. La planification du lundi à 06 h UTC et le bouton **Run workflow** restent disponibles.
- Dans **Actions → MicroCRM CI**, ouvrir l’exécution du commit et les étapes **Angular** et **Spring Boot**. Les deux jobs sont indépendants. Relancer les jobs en erreur après diagnostic. Conserver les liens vers l’exécution et son résumé.
- Les rapports de tests restent disponibles 30 jours sous **Artifacts**, même après un échec si les outils ont pu les produire. Les deux suites doivent réussir avant la construction des images.

| Job | Commandes depuis une copie | Trace |
| --- | --- | --- |
| Angular | Depuis `front/`, `npm ci --ignore-scripts` applique le verrou et `npm test` lance Jasmine une fois sous Chrome. | `reports-front` contient les cas Jasmine en XML JUnit, le HTML et LCOV. |
| Spring Boot | Depuis `back/`, le wrapper Gradle 8.14.8 exécute `test` avec l’agent JaCoCo. La CLI génère les rapports. | `reports-back` contient les rapports JUnit, JaCoCo et les classes. |
| Recette Compose | Le Dockerfile exécute `npm run build` et `sh gradlew --no-daemon bootJar`. Playwright contrôle le CRM, Trivy analyse les images et le verrou. | `application` contient `microcrm-back.jar` et `microcrm-front.zip` issus des conteneurs testés. Les rapports Trivy sont dans `security`. |
| SonarQube Cloud | Sur `main` et les PR internes vers `main`, le scanner importe les classes et rapports des deux jobs. Les autres branches nécessitent [une offre compatible](#connecter-sonarqube-cloud). | Vérifier le SHA, les deux couvertures et le Quality Gate dans le projet Sonar. L’attente expire après 300 secondes. |

**Résultats de [v1.1.1 sur `main`](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961).** Le 20 décembre 2026, 21 tests Jasmine, 18 tests JUnit et 3 tests Playwright ont réussi. Les 18 cas Java couvrent le chargement du contexte Spring, la recherche par courriel et 16 cas de configuration CORS. Le [bilan de recette](../README.md#résultats-de-la-version-v111) relie ces résultats à la livraison.

### Rejouer depuis la racine du dépôt

Sur Linux, prévoir Git, `tar`, `curl`, `sha256sum`, `unzip`, Chrome ou Chromium et les versions de Java et Node.js ci-dessous dans `mise`. Les guides inclus dans les dossiers applicatifs décrivent le socle initial. Les manifestes et les workflows fixent les versions utilisées pour la recette.

| Étape | Environnement et justification |
| --- | --- |
| Tests et construction Angular | Node.js 22.23.5 et npm 10.9.9 pour [Angular 21.2.28 et CLI 21.2.34](../front/package.json). Le [verrou du client](../front/package-lock.json) inclut `tar` 8.1.10, qui exige Node.js 22 au minimum. |
| Tests et construction Java | JDK 21, [Spring Boot 4.2.0 et sources Java 17](../back/build.gradle). Le [wrapper Gradle 8.14.8](../back/gradle/wrapper/gradle-wrapper.properties) vérifie la distribution par SHA-256. Utiliser `sh gradlew` car le fichier n’est pas exécutable. |
| Recette Playwright | Le job Compose utilise Node.js 20.20.2 pour les [tests navigateur](../tests/browser/package.json). Le [Dockerfile](../Dockerfile) construit le client dans sa propre image Node.js 22.23.5. |
| Publication | [Le workflow de release](workflows/release.yml) réserve Node.js 26.15.0 aux dépendances de `semantic-release`. |

Créer la copie temporaire depuis la racine et installer le rapporteur séparément. Karma est fourni par le client. Sur une machine avec Chrome, adapter `CHROME_BIN` au chemin du navigateur. Les installations npm en CI et dans le Dockerfile désactivent les scripts automatiques des dépendances. Les commandes de test et de build restent explicites.

```bash
recette="$(mktemp -d)"
git archive HEAD | tar -x -C "$recette"
cd "$recette"
mise exec node@22.23.5 -- npm ci --prefix tests/angular --legacy-peer-deps --ignore-scripts
cd front
mise exec node@22.23.5 -- npm ci --ignore-scripts
CHROME_BIN=/usr/bin/chromium mise exec node@22.23.5 -- npm test -- --code-coverage --karma-config=../tests/angular/karma.conf.cjs
mise exec node@22.23.5 -- npm run build
```

Dans la même session, vérifier la distribution de [JaCoCo](https://www.jacoco.org/jacoco/trunk/doc/cli.html) avec [son empreinte](jacoco.sha256). L’agent est attaché aux tests pour les classes MicroCRM. La CLI lit les données d’exécution et les classes compilées. Le bloc s’arrête si le téléchargement ou le contrôle d’intégrité échoue.

```bash
(
  set -eu
  cd "${recette:?}"
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 -O https://github.com/jacoco/jacoco/releases/download/v0.8.16/jacoco-0.8.16.zip
  sha256sum --check .github/jacoco.sha256
  unzip -q jacoco-0.8.16.zip lib/jacocoagent.jar lib/jacococli.jar
  cd back
  JAVA_TOOL_OPTIONS="-javaagent:$recette/lib/jacocoagent.jar=destfile=$recette/jacoco.exec,includes=com.openclassroom.devops.orion.microcrm.*" \
    mise exec java@21 -- sh gradlew --no-daemon test
  mise exec java@21 -- java -jar ../lib/jacococli.jar report ../jacoco.exec \
    --classfiles build/classes/java/main --sourcefiles src/main/java \
    --xml build/reports/jacoco.xml --html build/reports/jacoco-html
  mise exec java@21 -- sh gradlew --no-daemon bootJar
)
```

La [configuration Karma de la CI](../tests/angular/karma.conf.cjs) réutilise celle du client et active les rapporteurs JUnit et LCOV. [JUnit Report Action](https://github.com/mikepenz/action-junit-report/blob/a16be3a69023e9bd7e748ede768b3282ea7b30ce/README.md) lit les deux suites au même format. Les [ancres YAML de GitHub Actions](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusing-workflow-configurations#yaml-anchors-and-aliases) partagent les étapes `read-tests` et `check-tests`. Chaque job déclare sa suite, le chemin du rapport et le nombre minimal de succès. Une erreur de lecture, des tests ignorés, moins de 8 succès Jasmine ou de 2 succès JUnit, ou une couverture sans lignes mesurées bloquent la suite.

Les seuils de 8 et 2 sont des minima configurés dans le workflow. Pour connaître le nombre de cas effectivement exécutés, consulter `front/test-results/jasmine.xml` et les fichiers `back/build/test-results/test/TEST-*.xml` dans la copie. Les rapports de couverture se trouvent dans `front/coverage/microcrm/lcov.info` et `back/build/reports/jacoco.xml`.

Le job Spring Boot exécute toute la suite JUnit une seule fois avec JaCoCo. La dépendance `needs: [front, back]` interdit le build des images en cas d’échec. La cible Docker `back-build` assemble ensuite le JAR. En local, exécuter les tests ci-dessus avant le build pour obtenir la même validation.

**Contrôle du calendrier.** Dans [l’historique des exécutions planifiées](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/workflows/ci.yml?query=event%3Aschedule), vérifier l’événement `schedule`, la révision de `main`, les rapports des tests et les résultats de Sonar et de Compose. Le job de publication doit être ignoré. Une exécution manuelle ne prouve pas le déclenchement du lundi.

### Connecter SonarQube Cloud

1. Vérifier la liaison entre le dépôt GitHub et [MicroCRM dans SonarQube Cloud](https://sonarcloud.io/project/overview?id=Yann-Erwann_P7-integration-deploiement-continu-full-stack). Les arguments du [job Sonar](workflows/ci.yml) fixent l’organisation `sonaroken` et la clé publique du projet commun aux deux composants.
2. Dans les paramètres de l’organisation SonarQube Cloud, activer **Secretless analysis for GitHub Actions**. Dans le projet, sélectionner l’analyse par GitHub Actions et désactiver l’analyse automatique pour éviter deux analyses concurrentes.
3. Vérifier la première analyse de `main` puis celle d’une PR interne. Comparer les révisions, la couverture Java et TypeScript et le résultat du Quality Gate. Une mesure absente reste inconnue.

Seul le job Sonar peut demander une identité GitHub avec `id-token: write`. L’[action d’authentification OIDC](https://github.com/SonarSource/sonarqube-auth-action/tree/v1.2.0) échange cette identité contre un jeton temporaire limité au projet. Seule l’étape de scan reçoit ce jeton dans `SONAR_TOKEN`. Il n’y a aucune variable ni aucun secret Sonar à créer dans GitHub. Le cache ne contient que les analyseurs de `~/.sonar/cache`.

Les contributions de forks et Dependabot exécutent les tests sans jeton Sonar. Une suppression de branche ne lance aucune analyse. Un échec d’authentification, des rapports manquants ou un refus du Quality Gate font échouer le job. Seul un push validé sur `main` peut publier les images.

L’[offre Free de SonarQube Cloud](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) couvre `main` et les PR vers `main`. Un push sur une branche avec une PR ouverte vers `main` déclenche deux exécutions de la CI. Seule celle de la PR demande le Quality Gate. Un push sans PR sur une branche secondaire conserve les tests et la recette Compose.

Si l’organisation passe à une offre couvrant toutes les branches, définir la variable de dépôt `SONAR_ALL_BRANCHES` à `true` dans **Settings → Secrets and variables → Actions → Variables**. Le scanner s’exécute alors sur tous les push de branche et les PR internes, quelle que soit leur cible. Vérifier les deux Quality Gates sur une branche avec PR ouverte. Supprimer la variable pour rétablir le périmètre initial.

Le fichier [sonar-project.properties](../sonar-project.properties) règle séparément deux [optimisations de SonarQube Cloud](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/incremental-analysis-mechanisms).

- `sonar.java.skipUnchanged=false` demande au moteur Java d’analyser aussi les fichiers inchangés. Chercher `full analysis` dans le journal du scanner pour les sources et les tests.
- `sonar.sensor.cache.project.enable=false` désactive la réutilisation des résultats d’analyse. Pour JavaScript et TypeScript, vérifier `CACHE_DISABLED` et `Hit the cache for 0` sur une PR qui ne modifie aucune source. Le cache GitHub des analyseurs reste utile pour éviter de les télécharger à chaque exécution.

Sur la PR nº 1, sans changement applicatif, le scanner a réutilisé [24 résultats sur 24 avant le réglage](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055177657/job/154311979011). [Après le réglage](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055874926/job/154314427504), il a traité les 9 fichiers Java et les 29 fichiers JavaScript, TypeScript et CSS, sans réutiliser de résultat.

La vue PR reste centrée sur les problèmes introduits par les changements. [SonarJS](https://github.com/SonarSource/SonarJS/blob/066c968655a3916193e70509eb5c2d005bbcdec2/docs/sonar-cache.md#analysis-paths-and-limits) peut limiter les règles appliquées aux fichiers inchangés en PR, même sans réutiliser de résultats. Consulter l’analyse de branche pour le bilan global.

### Compatibilité Git du scanner

Lors de la [première analyse de main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50027182300/job/154216093997), JGit a refusé l’index SHA-256 avec `Unrecognized extended flags`. Le job Sonar exécute `git fast-export` et `git fast-import` pour recréer l’historique de la révision et de sa cible en SHA-1 dans le répertoire temporaire du runner. Avant de télécharger les rapports, `diff` vérifie les chemins et le contenu du checkout hors métadonnées Git. Un écart arrête le job.

Seul le scanner lit cette copie. L’option `sonar.scm.revision` identifie le commit GitHub original. Les identifiants internes de la copie ne servent ni aux publications ni aux releases. Vérifier l’association du rapport avec le SHA GitHub dans SonarQube et réévaluer la copie lorsque JGit acceptera directement cet index.

Après comparaison des sources, [Download Artifact](https://docs.github.com/en/actions/tutorials/store-and-share-data) récupère séparément les deux rapports de cette exécution. Une archive absente ou une empreinte incorrecte arrête le job. L’action extrait `reports-back` directement dans `sonar-src/back/build`. L’[autoconfiguration du scanner](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/scanners/sonarscanner-cli#scanner-cli-automatic-configuration) y retrouve les classes Gradle. Les chemins absolus des classes, de JUnit et de JaCoCo fonctionnent depuis la racine et depuis le module Gradle. Sur [5ea0b8d](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50182969669/job/154760934916), le module résolvait le chemin relatif en `back/back/build`. Vérifier l’import JaCoCo dans le module et l’absence d’erreur de lecture JUnit, même si le Quality Gate est vert. LCOV reste dans `$RUNNER_TEMP/reports-front/coverage/microcrm/lcov.info`. Avant le scan, le job vérifie les deux rapports de couverture et les classes de production et de test.

Les [exclusions du scanner](../sonar-project.properties) écartent les métadonnées Git, le cache Gradle, les classes compilées, le JAR du wrapper et les images PNG identifiées dans les journaux. Les classes restent fournies à l’analyseur Java. Vérifier dans le journal que les rapports sont lus, que les sources Java et TypeScript sont analysées et qu’aucun fichier binaire ne provoque d’erreur d’encodage.

### Périmètre de la couverture

Sur [60c3ff8](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50032111280), SonarQube a compté le scénario Playwright et la configuration Karma de la CI comme 45 lignes applicatives nouvelles sans couverture. Les tests Jasmine et la configuration Karma du client figuraient aussi dans la mesure globale. Les rapports LCOV et JaCoCo mesurent le code exercé par les tests.

Le [périmètre de couverture](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/project-analysis/setting-analysis-scope/exclude-from-coverage-duplication) retire uniquement les fichiers `*.spec.ts`, `karma.conf.js` et `karma.conf.cjs` du calcul. Ces fichiers restent soumis à l’analyse statique. Les seuils de qualité sont inchangés. Pour comparer deux révisions, contrôler les lignes couvertes et le périmètre avant d’attribuer une hausse du pourcentage à des tests supplémentaires.

### Choix des outils

Les actions sont fixées à des SHA complets. Checkout récupère l’historique pour Sonar. Setup Node et Setup Java sélectionnent les versions indépendamment de l’image du runner. Le cache npm suit le verrou. Setup Gradle contrôle le wrapper et gère le cache des dépendances. Les artefacts transmettent les résultats d’un job au suivant sans partager de répertoire de travail. La recette vérifie ainsi les images qui seront publiées dans GHCR.

Références consultées le 17 décembre 2026 · [Compatibilité Angular](https://angular.dev/reference/versions) · [Gradle et JaCoCo](https://docs.gradle.org/8.14.8/userguide/jacoco_plugin.html) · [SonarQube Cloud et GitHub Actions](https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/ci-based-analysis/github-actions-for-sonarcloud/) · [Sécurité des workflows](https://docs.github.com/en/actions/reference/security/secure-use).

## Recette et publication des images

Après les deux suites de tests, la recette Compose et l’analyse Sonar autorisée peuvent avancer en parallèle. Le navigateur fournit ainsi un diagnostic même si Sonar est indisponible. Le job **Livraison GHCR** dépend des deux réussites. La condition commune `publish-main` réserve l’export, le transfert et la publication des images aux push sur `main` du dépôt Orion, hors suppressions de branche et Dependabot.

1. Le job **Recette Compose** extrait le commit dans un répertoire temporaire. [docker-compose.yml](../docker-compose.yml) définit les cibles du [Dockerfile](../Dockerfile), les ports et les sondes. [docker-compose.images.yml](../docker-compose.images.yml) ajoute les noms et les étiquettes de révision. `docker compose build` construit la paire. `up --no-build --pull never --wait` attend les deux services sans remplacer les images.
2. [Les trois tests Playwright](../tests/browser/microcrm.spec.ts) vérifient la relation depuis l’organisation, la création et la modification d’une fiche fictive, puis le statut HTTP 404 des ressources absentes. Le [Caddyfile](../misc/docker/Caddyfile) réserve le repli sur `index.html` aux chemins sans extension, ce qui permet de recharger une fiche sans masquer l’absence de fichiers JavaScript, CSS ou PNG. Un échec arrête la recette. Seule l’instance éphémère du runner est arrêtée.
3. La recette extrait les fichiers directement des conteneurs et calcule les deux premières lignes de `SHA256SUMS`. [Setup Trivy](https://github.com/aquasecurity/setup-trivy) installe Trivy 0.77.0. Les commandes `trivy image` et `trivy fs` enregistrent toutes les gravités, y compris les alertes faibles ou de gravité inconnue, dans `security` (`front.json`, `back.json` et `npm.json`). Sur chaque recette, `trivy convert` vérifie les rapports sans relancer les scans. Une erreur d’analyse ou une alerte critique, y compris dans les dépendances npm de développement, bloque `application` et la livraison. Le job vérifie la cible et la présence de paquets dans chaque rapport. Il transmet à la release le total des signalements des trois rapports dans `trivy-findings`.
4. Sur un push de `main`, `tested-images-N` transmet pendant 24 heures le résultat de `docker save` et les deux empreintes au job de publication. Ce job détient seul `packages: write`. Après `docker load`, le job vérifie les étiquettes de révision et conserve les identifiants locaux du client et de l’API dans cet ordre. [Docker Login](https://github.com/docker/login-action) ouvre une session GHCR avec le jeton du job. [Docker Compose](https://docs.docker.com/reference/cli/docker/compose/push/) publie d’abord `back`, puis `front`, chacun sous le SHA du commit. En cas d’échec, la même étape attend cinq secondes et réessaie une fois le service concerné. Un second échec arrête le job.
5. [Docker Buildx](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/) interroge chaque tag dans GHCR avec `docker buildx imagetools inspect`. Une image locale peut avoir plusieurs références. Lire le manifeste distant permet de retenir celle que désigne le tag du commit. Le fichier `images.env` contient les deux références sous la forme `nom@sha256:…`.
6. Le job retire les deux variables de tags pour que Compose utilise les empreintes du fichier, puis lance `docker compose --env-file images.env pull --policy always`. Il compare les identifiants des images téléchargées à ceux de la paire testée avec `docker image inspect` et `diff`. Une publication partielle, un échec de lecture ou un écart bloque la création de l’artefact `delivery-N` et la release associée. En cas de succès, la troisième ligne de `SHA256SUMS` couvre `images.env`.

En cas d’envoi partiel, conserver la dernière paire vérifiée et identifier le service en erreur. Depuis le run du push de `main`, **Re-run failed jobs** peut reprendre la publication avec `tested-images-1` et produire `delivery-2`. Le suffixe du transfert vient de la tentative du job de recette. Celui de la livraison est la tentative du job de publication. Après expiration du transfert, relancer toute la CI de ce push. Une reconstruction peut changer les empreintes. Toujours reprendre `application` et `delivery-N` du même run réussi et revérifier les trois sommes. Un nouveau lancement manuel de la CI via **Run workflow** reste un diagnostic.

### Dépendances du client

Sur la [révision `69f0f75`](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50618922534), les images avaient atteint GHCR mais 327 alertes Trivy ont bloqué la stable. Après correction, les rapports `front.json`, `back.json` et `npm.json` de [v1.1.1](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961) ne signalaient aucune vulnérabilité connue au moment du contrôle.

Pour réexaminer le verrou, utiliser Trivy 0.77.0 dans la copie de travail. Comme dans le job de recette, conserver toutes les gravités dans le rapport pour vérifier le critère de promotion de la stable.

```bash
cd "$recette"
trivy fs --scanners vuln --include-dev-deps --ignorefile '' --format json -o npm.json front/package-lock.json
trivy convert --severity CRITICAL --exit-code 1 npm.json
```

La seconde commande reproduit le blocage de la recette sur les alertes critiques. Examiner aussi toutes les gravités dans `npm.json` et les deux rapports d’images avant la promotion. Le résultat peut évoluer avec la base de vulnérabilités. À chaque mise à jour des [surcharges npm](../front/package.json), vérifier l’installation, les tests, le build et le démarrage du client.

#### Historique des corrections du 17 décembre 2026

Sur une copie du verrou avant et après correction, Trivy 0.77.0 avec la base du 17 décembre 2026 détectait 8 alertes critiques sur sept paquets, puis zéro. Les alertes élevées sont passées de 145 à 115. Avec npm 10.8.2, `npm audit` est passé de 101 à 82 alertes, dont 38 élevées, 36 modérées, 8 faibles et aucune critique. Les deux outils comptent différemment. Comparer les résultats au sein de chaque outil.

| Paquet | Version à cette date | Alertes critiques corrigées dans le rapport Trivy |
| --- | --- | --- |
| cross-spawn | 7.1.2 | CVE-2026-137199 |
| piscina | 4.9.4 | CVE-2026-102992 |
| proxy-addr | 2.0.8 | CVE-2026-90711 |
| shell-quote | 1.12.0 | CVE-2026-9277 |
| tar | 7.5.24 | CVE-2026-59873 |
| vite | 6.4.6 | CVE-2026-140097 |
| websocket-driver | 0.8.3 | CVE-2026-140004 et CVE-2026-54466 |

### Démarrer en local

Dans la session utilisée pour les tests, revenir à la racine de la copie. Utiliser une instance isolée avec Docker Compose, le nom de projet `microcrm` disponible et les ports 4200 et 8080 libres. Aucun fichier d’environnement n’est nécessaire pour la construction locale.

```bash
cd "$recette"
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up --build -d --wait
docker compose -f docker-compose.yml ps
```

Ouvrir [le tableau de bord](http://localhost:4200). Caddy sert le client en HTTP. Le navigateur du même poste interroge [l’API](http://localhost:8080/persons). HSQLDB fonctionne en mémoire. Un redémarrage de l’API efface les ajouts de la session.

Rejouer les trois tests sur cette instance. Playwright crée et modifie une fiche fictive. Pour Chrome, adapter `CHROME_BIN` au chemin de l’exécutable.

```bash
cd "$recette/tests/browser"
mise exec node@20.20.2 -- npm ci --ignore-scripts
CHROME_BIN=/usr/bin/chromium mise exec node@20.20.2 -- npx --no-install playwright test --reporter=list
```

Attendre `3 passed`. Les deux parcours utilisent le navigateur, le troisième vérifie les réponses HTTP 404. Lorsque les saisies peuvent être abandonnées, arrêter cette instance avec `docker compose -f "$recette/docker-compose.yml" down`.

### Vérifier une livraison

La [livraison de v1.1.1](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961/job/156215097328) a abouti à la deuxième tentative après une erreur HTTP 429. Pour reproduire cette livraison, réunir `application` et `delivery-2` de cette exécution ou télécharger les fichiers de la [stable](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/releases/tag/v1.1.1). Se connecter à GHCR si les paquets sont privés.

Depuis la révision correspondante, suivre la [procédure de contrôle et de démarrage](../README.md#contrôler-et-démarrer-une-livraison-sans-reconstruire). Elle vérifie les trois sommes SHA-256 et charge les références de `images.env` pour démarrer la paire par empreinte, sans reconstruction.

Rejouer le parcours navigateur. Pour revenir à la version précédente, utiliser sa révision et son fichier d’empreintes sur une cible compatible. La restauration des images ne récupère pas les fiches perdues. Consigner séparément la publication au registre et toute mise en service effective.

## Release GitHub sur tag

La [CI](workflows/ci.yml) appelle [release.yml](workflows/release.yml) dans la même exécution GitHub Actions. Le job hérite de la branche et du SHA du push. Seuls les push sur `rc` et `main` du dépôt Orion sont éligibles, hors suppressions de branches et Dependabot. Les PR, le contrôle du lundi et les exécutions manuelles ne publient rien.

### De la candidate à la stable

1. **Préparer la candidate.** Intégrer les changements destinés à la recette dans la branche durable `rc`, à jour de `main`. À sa première création, partir de la révision à tester, avec l’historique de `main`. Aucun tag manuel ni branche par version. Le push lance les tests Angular, Java, Compose et Trivy. Si Sonar est activé pour les branches secondaires, son succès est aussi exigé.
2. **Tester la préversion.** Pour un changement publiable, [semantic-release](https://semantic-release.org/recipes/release-workflow/pre-releases/) crée `vX.Y.Z-rc.N`. Lire les changements dans `CHANGELOG.md` et télécharger `microcrm-back.jar`, `microcrm-front.zip` et `SHA256SUMS`. Exécuter `sha256sum --check SHA256SUMS`, lancer le JAR sous Java 21 et servir le site extrait avec [Caddy](../misc/docker/Caddyfile). Vérifier organisation, création et édition d’une fiche après rechargement. En cas de défaut, intégrer la correction sur `rc` et tester la nouvelle candidate.
3. **Promouvoir.** Après recette humaine et validation des contrôles de la PR `rc` vers `main`, utiliser **Create a merge commit**. Ce mode conserve les commits analysés et le tag de la candidate dans l’historique. Un squash ou un rebase peut perdre cette filiation. La CI de `main` rejoue les contrôles, exige le Quality Gate Sonar et publie les deux images dans GHCR.
4. **Vérifier la stable.** Le workflow recherche la candidate de numéro le plus élevé intégrée à `main`. En son absence ou si son arbre Git diffère, la livraison s’arrête à GHCR. Un brouillon ou une préversion introuvable bloque la promotion. Sur des sources identiques, la [règle de promotion](../adr/0003-promotion-stable.md) ci-dessous doit aussi réussir avant que semantic-release puisse publier le lot de la CI de `main`. La stable inclut aussi le fichier `images.env` de `delivery-N`. Suivre la [vérification par empreinte](#vérifier-une-livraison).

Chaque version utilise les archives de sa propre recette. Le commit de fusion et les horodatages des archives peuvent changer. Vérifier le manifeste livré avec chaque version. Les tags `v*` sont protégés contre le déplacement et la suppression.

### Contrôles supplémentaires avant le tag stable

Sur `rc`, les alertes Trivy non critiques restent visibles dans `security` et permettent de tester la préversion. Sur `main`, après validation de la candidate et de GHCR, [release.yml](workflows/release.yml) applique deux contrôles dans cet ordre.

1. Le total Trivy des deux images et du verrou npm doit être exactement zéro. Un compteur absent, invalide ou positif interrompt la promotion. Pour une alerte, retrouver le composant et la version corrigée dans le rapport concerné.
2. En plus du Quality Gate, vérifier le code complet avec [l’API publique SonarQube Cloud](https://docs.sonarsource.com/sonarqube-cloud/appendices/web-api). La dernière analyse du projet doit correspondre au SHA de `main` en cours. Seules les mesures à son horodatage sont admises. Il faut zéro vulnérabilité, problème de sécurité, bug ou anomalie critique ou bloquante, et 100 % des points sensibles revus. Une erreur de l’API ou une mesure manquante ou ambiguë bloque la publication.

En cas de refus, la préversion et les images GHCR restent disponibles pour la recette. Aucun tag stable ni nouvelle release finale ne sont créés. Corriger la cause et tester une nouvelle candidate si le code a changé. La restriction couvre la publication automatique par ce workflow.

### Journal des changements

Dans **GitHub Releases → Assets**, télécharger `CHANGELOG.md` pour lire les changements cumulés depuis le début du journal courant. Les tags Git servent au calcul de version même lorsque GitHub ne propose plus la publication correspondante.

Sur `rc`, le workflow reprend le journal du dernier tag accessible, y compris les candidates. Sur `main`, il repart de la dernière stable pour présenter une seule fois les changements regroupés pendant la recette. Si le tag précédent est stable et que GitHub confirme l’absence de toute publication stable, le plugin initialise un nouveau journal. Une erreur de l’API, une réponse inattendue ou un journal attendu absent ou vide bloque la publication avant la création du tag.

Le [plugin officiel de changelog](https://github.com/semantic-release/changelog) ajoute les nouvelles notes en tête de `dist/CHANGELOG.md`. Le [plugin GitHub](https://github.com/semantic-release/github) joint le fichier à la release. Cette méthode préserve le commit testé et évite une écriture automatique sur les [branches protégées](https://semantic-release.org/support/faq/). Après publication, le workflow télécharge le journal et compare son contenu octet par octet avec `cmp`. Le contrôle par `SHA256SUMS` couvre le JAR, le ZIP et, sur la stable, `images.env`.

### Version et compatibilité

Pour MicroCRM, le contrat public couvre les ressources REST `/persons` et `/organizations`, leurs représentations, les relations et les opérations consommées par le client. Appliquer [SemVer 2.0.0](https://semver.org/lang/fr/) à ce contrat. Avant fusion, vérifier que les titres des commits annoncent l’impact réel. La [configuration](release/.releaserc.json) retient l’impact le plus important depuis la dernière version. La règle déclarative `feat(breaking)` signale une rupture avec un titre seul.

| Changement depuis 1.2.3 | Exemple de titre | Version stable |
| --- | --- | --- |
| Correctif compatible ou optimisation | `fix(crm): restore contact editing` ou `perf(crm): speed up lookups` | `1.2.4` |
| Ajout compatible ou dépréciation d’une fonctionnalité publique | `feat(crm): filter contacts by organization` | `1.3.0` |
| Rupture du contrat public | `feat(breaking): replace the contact identifier format` | `2.0.0` |
| Uniquement de la documentation, des tests ou de la CI | `docs(project): explain the release process` | Aucune nouvelle version |

Le préfixe `v` appartient au tag Git. La version `1.0.0-rc.2` précède `1.0.0`. La candidate historique `v1.0.0-rc.1` n’a pas de note de canal. [`channel: false`](https://semantic-release.org/foundation/workflow-configuration/#channel) conserve le canal par défaut pour reprendre sa numérotation. `prerelease: true` identifie les versions de `rc` comme préversions GitHub.

### Exécution et preuves

- Le checkout complet fournit l’historique et les tags. Sous Node 26.15.0, `npm ci --ignore-scripts` installe les versions du [verrou dédié](release/package-lock.json). Le job récupère `application` et, sur `main`, `delivery-N` de la tentative de livraison. Les archives sont contrôlées avant publication.
- Les [conditions GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsif) séparent la préparation de la candidate et la promotion. Sur `main`, [Git](https://git-scm.com/docs/git-for-each-ref) fournit le tag de la dernière candidate intégrée et l’empreinte de son arbre. Si les arbres correspondent, `gh release view` vérifie que la préversion est publiée. Sans candidate de même contenu, GitHub Actions ignore les étapes de publication de la stable.
- La commande [`npx --no-install semantic-release`](https://semantic-release.org/recipes/ci-configurations/github-actions/) s’exécute dans `.github/release`. L’outil détecte les tags existants, analyse les commits, génère les notes, crée le tag et publie les fichiers avec [son plugin GitHub](https://github.com/semantic-release/github). Seul ce job reçoit `contents: write`. Aucune publication npm.
- Le workflow relit le tag du commit, vérifie le numéro avec `semver`, contrôle le statut GitHub et recalcule les sommes après téléchargement. Un commit sans impact de version peut terminer sans nouveau tag. En cas d’échec après création du tag, vérifier la release et ses fichiers avant toute mise en service. Une relance ne garantit pas la réparation d’une release incomplète.
