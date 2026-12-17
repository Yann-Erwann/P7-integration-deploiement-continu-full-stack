# MicroCRM · Intégration continue

Le [workflow CI](workflows/ci.yml) teste la révision récupérée par GitHub Actions. Le [plan de validation et de livraison](../adr/0001-livraison-microcrm.md) fixe le rôle des contrôles. Chaque job affiche le SHA dans son journal. Pour une pull request, vérifier la révision de fusion testée.

## Exécuter les contrôles

- Chaque push de branche et chaque ouverture, mise à jour ou réouverture de PR lance les tests, quelle que soit la cible. La planification du lundi à 06 h UTC et le bouton **Run workflow** restent disponibles.
- Dans **Actions → MicroCRM CI**, ouvrir l’exécution du commit et les étapes **Angular** et **Spring Boot**. Les deux jobs sont indépendants. Relancer les jobs en erreur après diagnostic. Conserver les liens vers l’exécution et son résumé.
- Les rapports restent disponibles 30 jours sous **Artifacts**, même après un échec si les outils ont pu les produire. Les fichiers de livraison sont créés uniquement après réussite des tests du composant.

| Job | Commandes depuis une copie | Trace |
| --- | --- | --- |
| Angular | Depuis `front/`, `npm ci` applique le verrou et `npm test` lance Jasmine une fois sous Chrome. | `reports-front` contient les cas Jasmine en XML JUnit, le HTML et LCOV. |
| Spring Boot | Depuis `back/`, le wrapper Gradle 8.14.8 exécute `test` avec l’agent JaCoCo. La CLI génère les rapports. | `reports-back` contient les rapports JUnit, JaCoCo et les classes. |
| Recette Compose | Le Dockerfile exécute `npm run build` et `sh gradlew --no-daemon bootJar`. Playwright contrôle le CRM, Trivy analyse les images et le verrou. | `application` contient `microcrm-back.jar` et `microcrm-front.zip` issus des conteneurs testés. Les rapports Trivy sont dans `security`. |
| SonarQube Cloud | Sur `main` et les PR internes vers `main`, le scanner importe les classes et rapports des deux jobs. Les autres branches nécessitent [une offre compatible](#connecter-sonarqube-cloud). | Vérifier le SHA, les deux couvertures et le Quality Gate dans le projet Sonar. L’attente expire après 300 secondes. |

La [recette initiale](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50033189855) a bloqué la livraison sur huit alertes critiques de Tomcat et une de Spring Web MVC. Spring Boot 4.2.0 fournit les versions corrigées de ces deux composants. Le [wrapper Gradle](../back/gradle/wrapper/gradle-wrapper.properties) vérifie la somme SHA-256 de la distribution. Le test de recherche par courriel utilise le module de test JPA de Spring Boot 4.

### Rejouer depuis la racine du dépôt

Le client nécessite Chrome ou Chromium. Le script npm fourni impose déjà un seul passage en mode headless. Le wrapper Gradle est lu avec `sh` car son bit exécutable est absent. Le Dockerfile actuel utilise un JDK 21, des sources Java 17 et le port 8080 pour l’API. Le guide serveur décrit le socle initial. Se référer au [build de l’API](../back/build.gradle) et au [wrapper](../back/gradle/wrapper/gradle-wrapper.properties) pour les versions en vigueur.

Créer la copie temporaire depuis la racine et installer le rapporteur séparément. Karma est fourni par le client. Sur une machine avec Chrome, adapter `CHROME_BIN` au chemin du navigateur. Les installations npm en CI et dans le Dockerfile désactivent les scripts automatiques des dépendances. Les commandes de test et de build restent explicites.

```bash
recette="$(mktemp -d)"
git archive HEAD | tar -x -C "$recette"
cd "$recette"
mise exec node@20.20.2 -- npm ci --prefix tests/angular --legacy-peer-deps --ignore-scripts
cd front
mise exec node@20.20.2 -- npm ci --ignore-scripts
CHROME_BIN=/usr/bin/chromium mise exec node@20.20.2 -- npm test -- --code-coverage --karma-config=../tests/angular/karma.conf.cjs
mise exec node@20.20.2 -- npm run build
```

Dans la même session, vérifier la distribution de [JaCoCo](https://www.jacoco.org/jacoco/trunk/doc/cli.html) avec [son empreinte](jacoco.sha256). L’agent est attaché aux tests pour les classes MicroCRM. La CLI lit les données d’exécution et les classes compilées.

```bash
cd "$recette"
curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 -O https://github.com/jacoco/jacoco/releases/download/v0.8.16/jacoco-0.8.16.zip
sha256sum --check .github/jacoco.sha256
unzip -q jacoco-0.8.16.zip lib/jacocoagent.jar lib/jacococli.jar
cd back
JAVA_TOOL_OPTIONS="-javaagent:$recette/lib/jacocoagent.jar=destfile=$recette/jacoco.exec,includes=com.openclassroom.devops.orion.microcrm.*" mise exec java@21 -- sh gradlew --no-daemon test
mise exec java@21 -- java -jar ../lib/jacococli.jar report ../jacoco.exec --classfiles build/classes/java/main --sourcefiles src/main/java --xml build/reports/jacoco.xml --html build/reports/jacoco-html
mise exec java@21 -- sh gradlew --no-daemon bootJar
```

La [configuration Karma de la CI](../tests/angular/karma.conf.cjs) réutilise celle du client et active les rapporteurs JUnit et LCOV. [JUnit Report Action](https://github.com/mikepenz/action-junit-report/blob/a16be3a69023e9bd7e748ede768b3282ea7b30ce/README.md) lit les deux suites au même format. Les [ancres YAML de GitHub Actions](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusing-workflow-configurations#yaml-anchors-and-aliases) partagent les étapes `read-tests` et `check-tests`. Chaque job déclare sa suite, le chemin du rapport et le nombre minimal de succès. Une erreur de lecture, des tests ignorés, moins de 8 succès Jasmine ou de 2 succès JUnit, ou une couverture sans lignes mesurées bloquent la suite.

Le job Spring Boot exécute une seule fois les deux tests avec JaCoCo. La dépendance `needs: [front, back]` de la recette interdit le build des images en cas d’échec. La cible Docker `back-build` assemble donc uniquement le JAR. Lors d’un lancement local hors CI, exécuter les tests ci-dessus avant le build pour obtenir la même validation.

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

Après comparaison des sources, [Download Artifact](https://docs.github.com/en/actions/tutorials/store-and-share-data) récupère séparément les deux rapports de cette exécution. Une archive absente ou une empreinte incorrecte arrête le job. L’action extrait `reports-back` directement dans `sonar-src/back/build`. L’[autoconfiguration du scanner](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/scanners/sonarscanner-cli#scanner-cli-automatic-configuration) y retrouve les classes Gradle. Les chemins JUnit et JaCoCo sont relatifs à la racine d’analyse `sonar-src`. LCOV reste dans `$RUNNER_TEMP/reports-front/coverage/microcrm/lcov.info`. Avant le scan, le job vérifie les deux rapports de couverture et les classes de production et de test.

Les [exclusions du scanner](../sonar-project.properties) écartent les métadonnées Git, le cache Gradle, les classes compilées, le JAR du wrapper et les images PNG identifiées dans les journaux. Les classes restent fournies à l’analyseur Java. Vérifier dans le journal que les rapports sont lus, que les sources Java et TypeScript sont analysées et qu’aucun fichier binaire ne provoque d’erreur d’encodage.

### Périmètre de la couverture

Sur [60c3ff8](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50032111280), SonarQube a compté le scénario Playwright et la configuration Karma de la CI comme 45 lignes applicatives nouvelles sans couverture. Les tests Jasmine et la configuration Karma du client figuraient aussi dans la mesure globale. Les rapports LCOV et JaCoCo mesurent le code exercé par les tests.

Le [périmètre de couverture](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/project-analysis/setting-analysis-scope/exclude-from-coverage-duplication) retire uniquement les fichiers `*.spec.ts`, `karma.conf.js` et `karma.conf.cjs` du calcul. Ces fichiers restent soumis à l’analyse statique. Les seuils de qualité sont inchangés. Pour comparer deux révisions, contrôler les lignes couvertes et le périmètre avant d’attribuer une hausse du pourcentage à des tests supplémentaires.

### Choix des outils

Les actions sont fixées à des SHA complets. Checkout récupère l’historique pour Sonar. Setup Node et Setup Java sélectionnent les versions indépendamment de l’image du runner. Le cache npm suit le verrou. Setup Gradle contrôle le wrapper et gère le cache des dépendances. Les actions d’artefacts relient les jobs sans partager de répertoire de travail. Node 20.20.2 assure la compatibilité avec Angular 17 du dépôt. Prévoir leur migration conjointe.

Références consultées le 17 décembre 2026 · [Compatibilité Angular](https://angular.dev/reference/versions) · [Gradle et JaCoCo](https://docs.gradle.org/8.14.8/userguide/jacoco_plugin.html) · [SonarQube Cloud et GitHub Actions](https://docs.sonarsource.com/sonarqube-cloud/advanced-setup/ci-based-analysis/github-actions-for-sonarcloud/) · [Sécurité des workflows](https://docs.github.com/en/actions/reference/security/secure-use).

## Recette et publication des images

Après les deux suites de tests, la recette Compose et l’analyse Sonar autorisée peuvent avancer en parallèle. Le navigateur fournit ainsi un diagnostic même si Sonar est indisponible. Le job **Livraison GHCR** dépend des deux réussites. La condition commune `publish-main` réserve l’export, le transfert et la publication des images aux push sur `main` du dépôt Orion, hors suppressions de branche et Dependabot.

1. Le job **Recette Compose** extrait le commit dans un répertoire temporaire. [docker-compose.yml](../docker-compose.yml) définit les cibles du [Dockerfile](../Dockerfile), les ports et les sondes. [docker-compose.images.yml](../docker-compose.images.yml) ajoute les noms et les étiquettes de révision. `docker compose build` construit la paire. `up --no-build --pull never --wait` attend les deux services sans remplacer les images.
2. [Les deux tests Playwright](../tests/browser/microcrm.spec.ts) vérifient dans Chrome la relation depuis l’organisation, les requêtes POST et PUT et la relecture après actualisation. Le second ajoute une fiche fictive dans l’instance de recette. Une erreur HTTP, une destination inattendue ou une donnée incohérente arrête le job. Seule la recette éphémère du runner est arrêtée.
3. La recette extrait les fichiers directement des conteneurs et calcule les deux premières lignes de `SHA256SUMS`. [Setup Trivy](https://github.com/aquasecurity/setup-trivy) installe Trivy 0.77.0. Les commandes `trivy image` et `trivy fs` enregistrent les alertes élevées et critiques dans `security` (`front.json`, `back.json` et `npm.json`). Sur chaque recette, `trivy convert` vérifie les rapports sans relancer les scans. Une erreur d’analyse ou une alerte critique, y compris dans les dépendances npm de développement, bloque `application` et la livraison. Les alertes élevées nécessitent une qualification.
4. Sur un push de `main`, `tested-images-N` transmet pendant 24 heures le résultat de `docker save` et les deux empreintes au job de publication. Ce job détient seul `packages: write`. Après `docker load`, le job vérifie les étiquettes de révision et conserve les identifiants locaux du client et de l’API dans cet ordre. [Docker Login](https://github.com/docker/login-action) ouvre une session GHCR avec le jeton du job. [Docker Compose](https://docs.docker.com/reference/cli/docker/compose/push/) publie d’abord `back`, puis `front`, chacun sous le SHA du commit. En cas d’échec, la même étape attend cinq secondes et réessaie une fois le service concerné. Un second échec arrête le job.
5. [Docker Buildx](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/) interroge chaque tag dans GHCR avec `docker buildx imagetools inspect`. Une image locale peut avoir plusieurs références. Lire le manifeste distant permet de retenir celle que désigne le tag du commit. Le fichier `images.env` contient les deux références sous la forme `nom@sha256:…`.
6. Le job retire les deux variables de tags pour que Compose utilise les empreintes du fichier, puis lance `docker compose --env-file images.env pull --policy always`. Il compare les identifiants des images téléchargées à ceux de la paire testée avec `docker image inspect` et `diff`. Une publication partielle, un échec de lecture ou un écart bloque la création de l’artefact `delivery-N` et la release associée. En cas de succès, la troisième ligne de `SHA256SUMS` couvre `images.env`.

En cas d’envoi partiel, conserver la dernière paire vérifiée et identifier le service en erreur. Depuis le run du push de `main`, **Re-run failed jobs** peut reprendre la publication avec `tested-images-1` et produire `delivery-2`. Le suffixe du transfert vient de la tentative du job de recette. Celui de la livraison est la tentative du job de publication. Après expiration du transfert, relancer toute la CI de ce push. Une reconstruction peut changer les empreintes. Toujours reprendre `application` et `delivery-N` du même run réussi et revérifier les trois sommes. Un nouveau lancement manuel de la CI via **Run workflow** reste un diagnostic.

### Dépendances du client

Sur une copie du verrou avant et après correction, Trivy 0.77.0 avec la base du 17 décembre 2026 détectait 8 alertes critiques sur sept paquets, puis zéro. Les alertes élevées sont passées de 145 à 115. Avec npm 10.8.2, `npm audit` est passé de 101 à 82 alertes, dont 38 élevées, 36 modérées, 8 faibles et aucune critique. Les deux outils comptent différemment. Comparer les résultats au sein de chaque outil.

| Paquet | Version verrouillée | Alertes critiques corrigées dans le rapport Trivy |
| --- | --- | --- |
| cross-spawn | 7.1.2 | CVE-2026-137199 |
| piscina | 4.9.4 | CVE-2026-102992 |
| proxy-addr | 2.0.8 | CVE-2026-90711 |
| shell-quote | 1.12.0 | CVE-2026-9277 |
| tar | 7.5.24 | CVE-2026-59873 |
| vite | 6.4.6 | CVE-2026-140097 |
| websocket-driver | 0.8.3 | CVE-2026-140004 et CVE-2026-54466 |

Reproduire sur la copie depuis sa racine avec `trivy fs --scanners vuln --include-dev-deps --severity HIGH,CRITICAL front/package-lock.json`. Les [surcharges npm](../front/package.json) ciblent les dépendances transitives de développement. La CLI et le DevKit 17.3.17 permettent de servir `/@vite/client` avec Vite 6. À la prochaine migration Angular et Node, réexaminer chaque surcharge, puis vérifier installation, arbres de dépendances, build, tests et démarrage du serveur de développement.

### Démarrer en local

Depuis la racine avec Docker Compose, libérer les ports 4200 et 8080 ou employer une instance isolée. Aucun fichier d’environnement n’est nécessaire pour la construction locale.

```bash
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up --build -d --wait
docker compose -f docker-compose.yml ps
```

Ouvrir [le tableau de bord](http://localhost:4200). Caddy sert le client en HTTP. [L’API](http://localhost:8080/persons) est contactée par le navigateur du même poste. HSQLDB fonctionne en mémoire. Un redémarrage de l’API peut perdre les ajouts de la session.

Pour rejouer le test uniquement sur une instance de recette isolée, aller dans `$recette/tests/browser` après extraction de la copie décrite plus haut. Exécuter `mise exec node@20.20.2 -- npm ci --ignore-scripts` puis `CHROME_BIN=/usr/bin/chromium mise exec node@20.20.2 -- npx --no-install playwright test --reporter=list`. Adapter `CLIENT_PORT` et `API_PORT` si la recette utilise des ports locaux dédiés.

### Vérifier une livraison

Suivre le [contrôle des trois sommes](../README.md#contrôler-et-démarrer-une-livraison-sans-reconstruire) de `application` et `delivery-N`. Vérifier les deux références dans `images.env` et retirer les variables d’image déjà exportées dans le terminal. Se connecter à GHCR si les paquets sont privés. Depuis le commit correspondant, sur un poste de recette isolé, adapter le chemin du fichier puis exécuter les commandes suivantes.

```bash
docker compose --env-file ./images.env -f docker-compose.yml -f docker-compose.images.yml pull
docker compose --env-file ./images.env -f docker-compose.yml -f docker-compose.images.yml up -d --no-build --wait
```

Rejouer le parcours navigateur. Pour revenir à la version précédente, utiliser sa révision et son fichier d’empreintes sur une cible compatible. La restauration des images ne récupère pas les fiches perdues. Consigner séparément la publication au registre et toute mise en service effective.

## Release GitHub sur tag

Le [workflow de release](workflows/release.yml) versionne ensemble le JAR et le site Angular. Le numéro identifie la livraison de MicroCRM. Les versions de développement de [Spring Boot](../back/build.gradle) et du [client](../front/package.json) restent inchangées.

### Choisir une version

L’équipe sélectionne une révision livrée de `main` pour la recette. Les commits ordinaires restent couverts par la CI. Il n’y a aucune branche par version. Seules les révisions choisies reçoivent un tag de candidate. Incrémenter `N` pour chaque nouvelle tentative sur la même base `vX.Y.Z`.

La [configuration de semantic-release](release/.releaserc.json) applique [SemVer](https://semver.org/lang/fr/) aux titres des commits depuis la dernière version stable. Le changement le plus important l’emporte. Avec un titre seul, le scope réservé `breaking` rend une rupture explicite.

| Exemple de titre | Version à partir de `v1.2.3` |
| --- | --- |
| `fix(crm): restore contact editing` ou un gain mesuré avec `perf` | `v1.2.4` pour un correctif compatible |
| `feat(crm): filter contacts by organization` | `v1.3.0` pour une fonctionnalité compatible |
| `feat(breaking): replace the contact identifier format` | `v2.0.0` pour une rupture de compatibilité |
| Uniquement des commits `ci`, `docs` ou `test` | Aucune version stable supplémentaire |

### Déclencher et vérifier une publication

1. Choisir un commit livré sur `main`. Dans les 30 jours, vérifier que les artefacts `application` et `delivery-N` sont disponibles pour le push réussi de ce SHA. Le workflow sélectionne son numéro de tentative. Une exécution de branche secondaire, une PR ou un diagnostic manuel ne suffit pas.
2. **Créer la candidate.** Vérifier que le SHA complet correspond toujours à la tête de `main`. Pour une nouvelle candidate, utiliser par exemple `git tag v1.0.0-rc.2 "$SHA"` puis `git push origin refs/tags/v1.0.0-rc.2`. Les tags `v*` sont protégés contre le déplacement et la suppression. [semver](https://github.com/npm/node-semver) valide le numéro. Le suffixe `-rc.N` exige un entier positif. [semantic-release](https://github.com/semantic-release/semantic-release) calcule la prochaine version stable et ses notes en mode `dryRun` sur ce commit de `main`. Si aucune version n’est due ou si la base diffère, le job échoue. Après vérification du tag distant, des sommes, des références GHCR et des deux archives, le [plugin officiel @semantic-release/github](https://github.com/semantic-release/github) publie la préversion et ses fichiers.
3. **Vérifier la candidate.** Télécharger `microcrm-back.jar`, `microcrm-front.zip`, `images.env` et `SHA256SUMS`. Exécuter `sha256sum --check SHA256SUMS`. Sur une instance isolée, démarrer le JAR avec Java 21, extraire le site et le servir avec [Caddy](../misc/docker/Caddyfile). Rejouer la recette navigateur et contrôler la relation, la création et la modification après rechargement. En cas de correction, créer une nouvelle candidate sur le commit livré.
4. **Publier après validation humaine.** Vérifier que la dernière candidate de cette base sur ce SHA a passé la recette et que `main` pointe toujours sur ce commit. Après accord, créer le tag stable correspondant, par exemple `git tag v1.0.0 "$SHA"` puis `git push origin refs/tags/v1.0.0`. Le workflow retient le numéro de candidate le plus élevé de cette version sur ce commit et exige une exécution réussie de la préversion. Une préversion absente, en brouillon ou dont les fichiers diffèrent de la CI bloque la publication. Le même plugin publie la stable avec les notes de la candidate.
5. **Contrôler la publication.** Pour chaque tag, le workflow vérifie le statut attendu de la release, télécharge ses quatre fichiers, compare le manifeste à celui de la CI et recalcule les trois sommes. Rejouer la recette sur les fichiers publiés. Si un contrôle échoue, suspendre toute mise en service et examiner l’étape en erreur.

**Pourquoi calculer la version dès la candidate ?** Le push d’un tag est le seul déclencheur. Une fois le tag stable présent, `semantic-release` le considère comme la dernière version. Le workflow appelle donc la fonction `publish` de son plugin GitHub sur le tag reçu, avec les fichiers définis dans [la configuration](release/.releaserc.json). Les commandes `gh` servent uniquement à lire les preuves et à télécharger les fichiers.

Le job utilise Node 26.15.0 et le [verrou dédié](release/package-lock.json). Il ne publie aucun paquet npm. Seul le job final possède `contents: write`.
