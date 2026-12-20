<p align="center">
   <img src="./front/src/favicon.png" alt="MicroCRM" width="128" />
</p>

# MicroCRM · Orion

MicroCRM permet aux équipes d’Orion de retrouver les membres d’une organisation, de créer une fiche et de la modifier. Le dépôt réunit le [client Angular 21.2.28](front/package.json), l’[API Spring Boot 4.2.0](back/build.gradle) et leur chaîne de livraison.

**[Explorer les diagrammes Archify](https://yann-erwann.github.io/P7-integration-deploiement-continu-full-stack/)** · [Exécutions CI](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/workflows/ci.yml) · [Versions](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/releases) · [Guide CI/CD](.github/README.md) · [Sauvegarde et reprise](SAUVEGARDE.md)

Pour essayer le projet, [construire les images depuis les sources](#essayer-lapplication-avec-docker-compose) ou [démarrer une version publiée](#contrôler-et-démarrer-une-livraison-sans-reconstruire). Pour travailler sur le code, [lancer les tests et les deux serveurs](#développer-et-tester-sans-docker).

## Essayer l’application avec Docker Compose

Depuis la racine du dépôt, vérifier que les ports **4200** et **8080** sont libres. Exécuter `docker compose -f docker-compose.yml ps --all` pour repérer une éventuelle instance `microcrm` avant de lancer la construction.

La recette sur Debian 13 utilise Docker Engine 29.9.1 et Compose 5.6.0. Les étapes de construction du [Dockerfile](Dockerfile) fournissent les outils de compilation. Docker suffit pour ce lancement, sans fichier `.env`.

```bash
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up --build -d --wait
docker compose -f docker-compose.yml ps
```

Les services `back` et `front` doivent afficher `healthy`. Le [fichier Compose](docker-compose.yml) attend une réponse de `/persons` avant de lancer Caddy.

1. Sur le même poste, ouvrir [MicroCRM](http://localhost:4200) et vérifier que [l’API](http://localhost:8080/persons) renvoie la liste des personnes.
2. Ouvrir **Orion Incorporated** et retrouver **John Doe** parmi ses membres.
3. Créer une personne fictive, cliquer sur **Save**, modifier son prénom et enregistrer à nouveau. Actualiser la page et vérifier que le nouveau prénom est conservé.

Les deux ports sont liés à `127.0.0.1`. Caddy sert le site sur son port interne 80. Le navigateur appelle directement l’API à [l’adresse définie dans le client](front/src/app/config.ts), `http://localhost:8080`. Sur un autre poste, `localhost` désigne la machine du navigateur.

**Les données sont en mémoire.** Arrêter l’API entraîne la perte des saisies. Le [plan de reprise](SAUVEGARDE.md) décrit une variante persistante isolée. Quand les données de démonstration peuvent être abandonnées, arrêter cette instance avec `docker compose -f docker-compose.yml down`.

## Développer et tester sans Docker

Utiliser deux terminaux Linux, Git, `tar`, `mise`, un JDK 21, Node.js 22.23.5 avec npm 10.9.9 et Chromium ou Chrome. Les ports sont les mêmes que sous Compose. Les exemples supposent que les versions Java et Node.js sont installées dans `mise`.

**Terminal 1 · API.** Depuis la racine, extraire une copie du dernier commit. Les modifications locales en cours ne figurent pas dans cette copie. Copier la commande `cd` affichée pour le second terminal.

```bash
recette="$(mktemp -d)"
git archive HEAD | tar -x -C "$recette"
printf 'cd "%s/front"\n' "$recette"
cd "$recette/back"
mise exec java@21 -- sh gradlew test bootJar &&
  mise exec java@21 -- java -jar build/libs/microcrm-0.0.1-SNAPSHOT.jar
```

**Terminal 2 · Client.** Exécuter la commande `cd` affichée dans le premier terminal. Le [verrou npm](front/package-lock.json) fixe Angular CLI 21.2.34. Sous Debian, `npm test` détecte Chromium et exécute Jasmine une fois en mode headless. Pour Chrome, définir `CHROME_BIN` avec le chemin de son exécutable.

```bash
mise exec node@22.23.5 -- npm ci --ignore-scripts &&
  mise exec node@22.23.5 -- npm test &&
  mise exec node@22.23.5 -- npm run build &&
  mise exec node@22.23.5 -- npm start
```

Ouvrir [le client en développement](http://localhost:4200). Arrêter chaque serveur avec `Ctrl+C`. Le guide CI/CD détaille la [génération des rapports de couverture](.github/README.md#rejouer-depuis-la-racine-du-dépôt) et les [tests Playwright sous Compose](.github/README.md#démarrer-en-local).

## Choix techniques

| Choix | Pourquoi dans MicroCRM |
| --- | --- |
| [Gradle Wrapper](back/gradle/wrapper/gradle-wrapper.properties) et `npm ci` | L’API fournit un build Gradle. Le wrapper fixe Gradle 8.14.8 et vérifie sa distribution. Le client réinstalle les versions du verrou npm en local et en CI. |
| [Docker multi-stage](Dockerfile) et Compose | Node.js construit Angular et le JDK 21 compile les sources Java de niveau 17. Pour limiter les outils embarqués, les cibles `front` et `back` livrent le site avec Caddy et le JAR avec un JRE 21. Compose contrôle la disponibilité de chaque service séparément. |
| [Caddy](misc/docker/Caddyfile) | Le rechargement d’une fiche Angular doit retrouver `index.html`. Un fichier JavaScript, CSS ou PNG manquant doit conserver son statut HTTP 404. |
| [GitHub Actions](.github/workflows/ci.yml) et [Playwright](tests/browser/microcrm.spec.ts) | Pour détecter les régressions avant de construire les images, la CI teste le client et l’API en parallèle. Playwright vérifie ensuite que l’API enregistre la saisie et que le client la restitue après rechargement. |
| SonarQube Cloud et Trivy | SonarQube analyse le code Java et TypeScript et importe les couvertures. Trivy complète ce contrôle en examinant les deux images et les dépendances npm, outils de développement inclus. |
| GitHub Container Registry (GHCR) | Publier les images déjà testées puis vérifier leurs empreintes permet de relancer exactement la même paire sans reconstruire. |
| [semantic-release et SemVer](.github/README.md#version-et-compatibilité) | Les commits déterminent le numéro de version selon leur effet sur le contrat de l’API. Une candidate permet de tester les archives avant la publication stable. |

## Résultats de la version v1.1.1

Le 20 décembre 2026, [la CI du commit `4db656c`](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961) a validé **42 tests**.

| Suite | Réussites | Comportement vérifié |
| --- | ---: | --- |
| Jasmine | 21 | Composants et services Angular, dont la conservation de la saisie après un échec de sauvegarde simulé. |
| JUnit | 18 | Démarrage de Spring, recherche par courriel et contrôle des origines autorisées par CORS. |
| Playwright | 3 | Navigation depuis une organisation, création et modification d’une fiche, réponses 404 de Caddy. |

Le [contrôle SonarQube](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961/job/156214116349) a réussi. Les trois rapports Trivy de cette exécution n’ont relevé aucune vulnérabilité connue. La [livraison GHCR](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50625773961/job/156215097328) a validé les deux images à la deuxième tentative après une erreur HTTP 429. Le lot correspondant est `delivery-2`.

## Retrouver la bonne livraison

Chaque push de branche et chaque PR ouverte, mise à jour ou rouverte déclenche [MicroCRM CI](.github/workflows/ci.yml). Le lundi à 06 h UTC et sur lancement manuel, la CI rejoue les contrôles sans publier. Après Jasmine et JUnit, la recette Compose et [l’analyse SonarQube sur les révisions éligibles](.github/README.md#connecter-sonarqube-cloud) peuvent avancer en parallèle. Une alerte critique Trivy bloque la recette.

Dans **Actions → MicroCRM CI**, choisir le **push réussi sur main** du SHA voulu. Télécharger les artefacts de cette même exécution. Pour `delivery-N`, relever le numéro de tentative du job **Livraison GHCR**.

| Artefact | Ce qu’il contient | Conservation |
| --- | --- | --- |
| `reports-front`, `reports-back` | Tests Jasmine et JUnit, couvertures LCOV et JaCoCo, classes Java | 30 jours |
| `security` | Rapports Trivy toutes gravités `front.json`, `back.json` et `npm.json` | 30 jours |
| **`application`** | `microcrm-back.jar` et `microcrm-front.zip` extraits des conteneurs testés | 30 jours |
| `tested-images-N` | Images et empreintes des fichiers issues de la tentative `N` du job **Recette Compose** | 1 jour |
| **`delivery-N`** | `images.env` avec les deux références GHCR par digest et `SHA256SUMS` couvrant les deux livrables et ce fichier | 30 jours |

Si seule la publication est relancée, `delivery-2` peut provenir de `tested-images-1`. Une publication GHCR incomplète ne produit aucun nouveau lot validé. **La livraison au registre ne prouve aucune mise en production.**

### Contrôler et démarrer une livraison sans reconstruire

1. Télécharger `microcrm-back.jar`, `microcrm-front.zip`, `images.env` et `SHA256SUMS` depuis la [release stable v1.1.1](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/releases/tag/v1.1.1). Le fichier `CHANGELOG.md` décrit les changements. Pour utiliser les artefacts de la CI, extraire `application` et `delivery-N` de la même exécution.
2. Réunir les quatre fichiers dans un dossier vide hors du dépôt. Conserver le ZIP Angular intact pour vérifier son empreinte.
3. Depuis la racine de la révision Git correspondante, sur un poste isolé avec les ports libres et les droits de lecture GHCR, adapter le chemin `LOT` puis lancer le bloc suivant.

```bash
LOT="$HOME/Downloads/microcrm-v1.1.1"
(
  set -eu
  (cd "${LOT:?}" && sha256sum --check SHA256SUMS)
  unset MICROCRM_FRONT_IMAGE MICROCRM_BACK_IMAGE
  docker compose --env-file "$LOT/images.env" -f docker-compose.yml -f docker-compose.images.yml pull
  docker compose --env-file "$LOT/images.env" -f docker-compose.yml -f docker-compose.images.yml up -d --no-build --pull never --wait
)
```

Le contrôle des trois sommes SHA-256 doit réussir avant le téléchargement des images. Rejouer le [parcours navigateur](#essayer-lapplication-avec-docker-compose). En cas d’écart, suivre la [procédure de restauration](SAUVEGARDE.md).

## Passer d’une candidate à la stable

1. **Tester la candidate.** Un push sur `rc` lance les contrôles. Pour un changement publiable, `semantic-release` crée le tag `vX.Y.Z-rc.N` et la préversion avec le JAR, le ZIP Angular, `SHA256SUMS` et `CHANGELOG.md`. Vérifier les empreintes et tester les archives.
2. **Fusionner après recette.** La [règle de main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/rules/29822134) exige une PR à jour et des discussions résolues. Vérifier les résultats des quatre contrôles **Angular**, **Spring Boot**, **Recette Compose** et **SonarQube Cloud**. Pour une contribution externe, refaire l’analyse depuis une branche interne de confiance. Après leur réussite, fusionner `rc` vers `main` avec **Create a merge commit** pour conserver l’historique.
3. **Contrôler la promotion.** Après la CI de `main` et la livraison GHCR, [MicroCRM Release](.github/workflows/release.yml) vérifie que l’arbre Git correspond à la candidate publiée. Les [seuils de promotion](.github/README.md#contrôles-supplémentaires-avant-le-tag-stable) exigent zéro vulnérabilité Trivy, toutes gravités confondues. Sur tout le code, SonarQube doit indiquer zéro vulnérabilité, problème de sécurité, bug ou anomalie critique ou bloquante et 100 % des points sensibles revus. Une preuve absente bloque la promotion.
4. **Vérifier la stable.** Le workflow contrôle le [tag protégé](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/rules/29822137) `vX.Y.Z`, le journal et les empreintes des fichiers publiés depuis `main`, dont `images.env`. Voir le [diagramme de promotion](https://yann-erwann.github.io/P7-integration-deploiement-continu-full-stack/#release) et la [procédure de publication](.github/README.md#release-github-sur-tag).

## Suivi des requêtes et des livraisons

La [collecte ELK](adr/0002-collecte-elk.md) fonctionne hors CI, dans un environnement de recette dédié. Logstash lit en continu les accès de Caddy et de Tomcat, écarte les sondes et envoie les événements par HTTPS à Elasticsearch. Kibana permet de comparer le trafic du site et de l’API, les erreurs HTTP et les temps de réponse pendant un test. Le lancement Compose standard démarre uniquement le client et l’API.

Lors de la recette du 21 décembre 2026 sur `v1.1.1`, Kibana a regroupé **46 accès** pour une même exécution, dont 18 au site et 28 à l’API. Les deux créations et les deux modifications ont réussi. Sur les 28 appels API, 27 ont duré au plus 46 ms dans Tomcat. Les [diagrammes d’infrastructure](https://yann-erwann.github.io/P7-integration-deploiement-continu-full-stack/#infrastructure) et de [collecte continue](https://yann-erwann.github.io/P7-integration-deploiement-continu-full-stack/#collecte) montrent le trajet des journaux.

GitHub Actions mesure le temps de construction, la durée des tests et le délai jusqu’à GHCR. Pour calculer les quatre métriques **DORA** en production, il faut aussi dater les mises en service, les incidents et les rétablissements. Ces événements permettent de mesurer le délai entre commit et déploiement, la fréquence des déploiements, le taux d’échec des changements et le temps moyen de rétablissement.

## Aperçu

![Page d’accueil](./misc/screenshots/screenshot_1.png)
![Édition de la fiche d’une personne](./misc/screenshots/screenshot_2.png)
