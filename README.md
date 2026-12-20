<p align="center">
   <img src="./front/src/favicon.png" alt="MicroCRM" width="128" />
</p>

# MicroCRM · Orion

MicroCRM permet de retrouver les membres d’une organisation, de créer une fiche et de vérifier une modification après rechargement. Ce dépôt du projet P7 regroupe le [client Angular 17](front/package.json), l’[API Spring Boot 4.2](back/build.gradle) et leur chaîne de livraison.

[Exécutions CI](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/workflows/ci.yml) · [Versions](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/releases) · [Guide CI/CD](.github/README.md) · [Sauvegarde et reprise](SAUVEGARDE.md)

## Essayer l’application avec Docker Compose

Depuis la racine, sur un poste de test avec Docker et Compose, réserver les ports 4200 et 8080. Vérifier que le projet Compose `microcrm` est disponible. La construction locale utilise les sources du dépôt.

La recette sur Debian 13 utilise Docker Engine 29.9.1 et le module Compose 5.6.0. Docker Desktop, cité dans les prérequis, n’est pas installé sur ce poste. Les commandes ci-dessous construisent et lancent MicroCRM. Pour vérifier le code avant un lancement local, exécuter les tests de la section suivante sur une copie.

```bash
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up --build -d --wait
docker compose -f docker-compose.yml ps
```

Ouvrir [MicroCRM](http://localhost:4200). Caddy sert le site en HTTP sur le port interne 80. Le navigateur interroge directement [Spring Boot](http://localhost:8080/persons) sur le même poste. Ouvrir une organisation, retrouver un membre, créer une personne fictive, la modifier puis actualiser la page.

**Les données sont en mémoire.** Arrêter l’API entraîne la perte des saisies. Le [plan de reprise](SAUVEGARDE.md) décrit une variante persistante isolée. Quand les données de démonstration peuvent être abandonnées, arrêter cette instance avec `docker compose -f docker-compose.yml down`.

## Développer et tester sans Docker

Utiliser Java 21, Node.js 20.20.2, npm 10 et Chromium ou Chrome. Le wrapper Gradle 8.14.8 compile les sources de niveau Java 17. La mission cite Maven. L’API fournie contient [build.gradle](back/build.gradle) et le wrapper Gradle, sans `pom.xml`. Maven Central est le dépôt de dépendances de Gradle. Les commandes Linux suivantes supposent que les versions sont disponibles dans `mise`. Depuis la racine, extraire une copie du commit courant.

```bash
recette="$(mktemp -d)"
git archive HEAD | tar -x -C "$recette"
printf '%s\n' "$recette"
cd "$recette/back"
mise exec java@21 -- sh gradlew test && mise exec java@21 -- sh gradlew bootJar
mise exec java@21 -- java -jar build/libs/microcrm-0.0.1-SNAPSHOT.jar
```

Dans un deuxième terminal, reprendre le chemin affiché et se placer dans le sous-dossier `front` de la copie. Si Chrome est utilisé, définir `CHROME_BIN` avec le chemin de son exécutable. Sous Debian, `npm test` détecte Chromium.

```bash
mise exec node@20.20.2 -- npm ci --ignore-scripts
mise exec node@20.20.2 -- npm test
mise exec node@20.20.2 -- npm run build
mise exec node@20.20.2 -- npm start
```

Retrouver les [commandes de couverture et de recette navigateur](.github/README.md) pour reproduire les contrôles de GitHub Actions. Les deux cibles Docker `front` et `back` sont celles de Compose. La cible historique `standalone` reste disponible dans le [Dockerfile](Dockerfile).

## Retrouver la bonne livraison

Chaque push de branche et chaque PR ouverte, mise à jour ou rouverte déclenche [MicroCRM CI](.github/workflows/ci.yml). Le lundi à 06 h UTC et sur lancement manuel, la CI rejoue les contrôles sans publier. Les tests Jasmine et JUnit précèdent la recette Compose et l’analyse SonarQube Cloud sur les révisions éligibles. Playwright vérifie les échanges réels, puis Trivy bloque la recette en cas d’alerte critique sur une image ou le verrou npm, outils de développement inclus.

Dans **Actions → MicroCRM CI**, choisir le **push réussi sur main** du SHA voulu. Relever son numéro de tentative `N` et télécharger les artefacts du même run.

| Artefact | Ce qu’il contient | Conservation |
| --- | --- | --- |
| `reports-front`, `reports-back` | Tests Jasmine et JUnit, couvertures LCOV et JaCoCo, classes Java | 30 jours |
| `security` | Rapports Trivy toutes gravités `front.json`, `back.json` et `npm.json` | 30 jours |
| **`application`** | `microcrm-back.jar` et `microcrm-front.zip` extraits des conteneurs testés | 30 jours |
| `tested-images-N` | Images et empreintes des fichiers, en transit entre la recette et la publication | 1 jour |
| **`delivery-N`** | `images.env` avec les deux références GHCR par digest et `SHA256SUMS` couvrant les deux livrables et ce fichier | 30 jours |

Si seule la publication est relancée, `delivery-2` peut provenir de `tested-images-1`. Une publication GHCR incomplète ne produit aucun nouveau lot validé. La livraison au registre ne prouve aucune mise en production.

### Contrôler et démarrer une livraison sans reconstruire

Extraire `application` et le bon `delivery-N` dans un même dossier vide hors du dépôt. Les quatre fichiers sont aussi disponibles sur une release stable. Avec la révision Git correspondante et les droits de lecture GHCR, définir `LOT` avec le chemin absolu de ce dossier. Depuis la racine, sur une instance de recette isolée et des ports libres, exécuter dans un terminal dédié.

```bash
set -eu
(cd "${LOT:?}" && sha256sum --check SHA256SUMS)
unset MICROCRM_FRONT_IMAGE MICROCRM_BACK_IMAGE
docker compose --env-file "$LOT/images.env" -f docker-compose.yml -f docker-compose.images.yml pull
docker compose --env-file "$LOT/images.env" -f docker-compose.yml -f docker-compose.images.yml up -d --no-build --pull never --wait
```

Contrôler les trois lignes de succès SHA-256 et rejouer le parcours navigateur. En cas d’écart, suivre la [procédure de restauration](SAUVEGARDE.md).

## Passer d’une candidate à la stable

- [La règle de main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/rules/29822134) impose une PR à jour, les discussions résolues et quatre contrôles GitHub Actions. Le travail en solo reste possible sans approbation obligatoire. Vérifier les résultats **Angular**, **Spring Boot**, **Recette Compose** et **SonarQube Cloud**. Pour une contribution externe, refaire l’analyse depuis une branche interne de confiance.
- Un push sur `rc` lance les contrôles. Pour un changement publiable, `semantic-release` crée le tag `vX.Y.Z-rc.N` et la préversion GitHub avec le JAR, le ZIP Angular, `SHA256SUMS` et `CHANGELOG.md`. Vérifier ces fichiers puis tester le CRM.
- Après recette, fusionner la PR `rc` vers `main` avec **Create a merge commit** pour garder l’historique. Après validation de la CI et livraison GHCR, [MicroCRM Release](.github/workflows/release.yml) exige les mêmes sources que la candidate publiée. La [promotion vers une stable](.github/README.md#contrôles-supplémentaires-avant-le-tag-stable) exige zéro vulnérabilité Trivy toutes gravités, zéro vulnérabilité, problème de sécurité, bug ou anomalie critique ou bloquante SonarQube sur tout le code et 100 % des points sensibles revus. Une preuve absente bloque la promotion. Après ces contrôles, semantic-release peut créer le tag stable `vX.Y.Z` et publier les fichiers testés sur `main`, avec `images.env`. Le workflow vérifie le tag et les empreintes. Les [tags v*](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/rules/29822137) restent protégés. Voir la [procédure SemVer](.github/README.md#release-github-sur-tag).

## Aperçu

![Page d’accueil](./misc/screenshots/screenshot_1.png)
![Édition de la fiche d’une personne](./misc/screenshots/screenshot_2.png)
