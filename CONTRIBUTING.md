# Contribuer à MicroCRM

Le [client Angular](front/package.json) et l’[API Spring Boot](back/build.gradle)
forment une seule application de gestion de personnes et d’organisations.
Le [README](README.md) explique comment la lancer et le [guide CI/CD](.github/README.md)
détaille les tests, les rapports et la livraison.

## Périmètre et protection des sources

- Conserver `front/` et `back/` en lecture seule. Obtenir une autorisation
  explicite pour la contribution concernée avant de créer, modifier, déplacer
  ou supprimer un fichier dans ces dossiers. Cette règle couvre aussi les tests,
  les données d’exemple, les configurations et la documentation.
- Placer les fichiers d’industrialisation en dehors de ces deux dossiers.
  Exécuter les installations, les builds, les tests et la préparation des versions
  dans une copie temporaire hors du dépôt ou dans un conteneur qui reçoit une
  copie des sources. Monter les originaux en lecture seule si nécessaire.
- Préserver les données, les volumes, les noms de projet Compose et les fichiers
  d’environnement existants. Préciser le fichier Compose utilisé et passer
  explicitement le fichier d’environnement lorsque la commande en dépend.
- Garder les secrets et les coordonnées personnelles hors des fichiers suivis,
  des journaux, des images et des captures. Exclure les dépendances installées,
  les sorties de compilation et les rapports générés des commits.

## Branches et commits

Utiliser `<type>/<description-courte>` pour une branche de travail, par exemple
`docs/microcrm-guides`. Si une issue GitHub existe, inclure son numéro réel
dans `<type>/<numéro>-<description-courte>`. La branche `rc` sert aux candidates
et `main` aux versions stables.

Rédiger un seul titre en anglais au format `type(scope): description`, sans
corps, co-auteur ni signature d’agent. Choisir un périmètre qui décrit la
responsabilité du changement.

```text
docs(project): explain MicroCRM setup and technology choices
ci(docker): verify both MicroCRM images before publication
test(browser): verify that edited contacts survive a page reload
```

| Type | Usage |
| --- | --- |
| `feat` | Ajout d’une fonctionnalité. |
| `fix` | Correction d’un défaut. |
| `refactor` | Restructuration à comportement constant. |
| `perf` | Amélioration mesurée des performances. |
| `test` | Tests ou infrastructure de test. |
| `ci` | Workflows de contrôle et de publication. |
| `docs` | Documentation. |
| `build` | Dépendances et configuration de construction. |
| `style` | Présentation du code sans changement fonctionnel. |
| `chore` | Autre tâche de maintenance. |

Les titres servent à [semantic-release](.github/release/.releaserc.json)
pour calculer la version. Vérifier l’impact sur le contrat de l’API avant de
choisir le type. Le projet utilise `feat(breaking)` pour une rupture de
compatibilité. Voir les [règles de versionnement](.github/README.md#version-et-compatibilité).

## Préparer un commit atomique

Définir le découpage avant l’indexation. Chaque commit couvre une responsabilité
et laisse le projet compilable. Regrouper l’implémentation, ses tests et ses
dépendances indispensables. Séparer les changements indépendants et signaler
toute dépendance nécessaire laissée hors du commit.

### 1. Examiner les changements

Depuis la racine du dépôt, contrôler la copie de travail et l’index avant
d’ajouter des fichiers.

```bash
git status --short --untracked-files=all
git diff -- front/ back/
git diff --cached -- front/ back/
git ls-files --others --exclude-standard -- front/ back/
```

Les deux commandes `git diff` montrent respectivement les modifications non
indexées et indexées. La dernière commande liste les fichiers non suivis
hors exclusions Git. Signaler tout écart inattendu dans les dossiers protégés.
Laisser les fichiers générés et les changements sans rapport avec la
contribution en dehors de l’index.

### 2. Vérifier le périmètre concerné

| Changement | Vérification |
| --- | --- |
| Documentation | Vérifier les liens, les ancres, les chemins et les commandes depuis les dossiers indiqués. |
| Client ou API | Suivre les [commandes de test et de build](.github/README.md#rejouer-depuis-la-racine-du-dépôt) avec les versions sélectionnées par `mise`. Examiner les résultats Jasmine et JUnit ainsi que les rapports de couverture. |
| Images ou réseau | Valider `docker compose -f docker-compose.yml config --quiet`, puis [lancer les deux services](README.md#essayer-lapplication-avec-docker-compose) sur une instance isolée. Vérifier que Caddy sert Angular et que le navigateur appelle l’API. |
| Parcours utilisateur | Rejouer les [tests Playwright](tests/browser/microcrm.spec.ts) selon le [guide de recette](.github/README.md#démarrer-en-local). Retrouver une personne depuis son organisation, créer et modifier une fiche, puis vérifier les changements après rechargement. Contrôler les réponses 404 pour les ressources absentes. |
| CI et livraison | Relier la révision testée aux résultats de [GitHub Actions](.github/workflows/ci.yml), au Quality Gate SonarQube Cloud, aux rapports Trivy et, en cas de publication, aux empreintes des deux images GHCR. |
| Suivi des requêtes | Vérifier dans Kibana les accès Caddy et Tomcat sur la même période. La [collecte ELK](adr/0002-collecte-elk.md) reste hors du pipeline. |

Les exemples utilisant `git archive HEAD` testent le dernier commit.
Pour vérifier un changement en cours, s’assurer que la copie de test contient
les modifications à valider.

### 3. Relire l’index et vérifier l’identité Git

Indexer uniquement les fichiers ou les portions de fichiers concernés, puis
examiner le contenu exact du prochain commit.

```bash
git diff --cached
git diff --cached --check
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

Vérifier que l’auteur et le committer correspondent à l’identité Git attendue
pour la contribution. Signaler tout écart avant le commit. Préserver
l’historique existant. Toute modification d’un commit existant, tout rebase
ou push forcé nécessite une instruction explicite.

## Pull requests et livraison

Dans la PR, décrire le problème, le résultat obtenu, les changements de contrat
éventuels et les validations effectuées. Préciser les limites des vérifications
et les points restant ouverts. Citer les identifiants des exigences concernées.
Si une exigence évolue, actualiser son critère d’acceptation et son mode de
vérification. Pour une nouvelle décision d’architecture, relier le choix à sa
justification et à sa preuve dans le [registre des décisions](adr/README.md).

Pour une issue associée, utiliser `Refs #<numéro>` si la contribution est partielle
ou `Closes #<numéro>` si elle satisfait les critères de l’issue.

Avant de fusionner vers `main`, vérifier les règles actives sur GitHub, la mise
à jour de la branche et la résolution des discussions. Attendre la réussite des
quatre contrôles obligatoires **Angular**, **Spring Boot**, **Recette Compose**
et **SonarQube Cloud**.

Pour publier une version, suivre la [procédure de promotion](README.md#passer-dune-candidate-à-la-stable)
et les [contrôles du workflow de release](.github/workflows/release.yml).
Une contribution composée uniquement de commits `docs` ne déclenche aucune
nouvelle version. Le push sur `main` peut néanmoins publier les deux images
dans GHCR sous le SHA du commit.
