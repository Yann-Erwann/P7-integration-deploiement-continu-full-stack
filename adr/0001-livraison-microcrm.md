# ADR-0001 · Valider et livrer une révision de MicroCRM

Décision du 17 décembre 2026 · TEST-001, SEC-001, CI-001, CI-002, DOCKER-001, DOCKER-002, CD-001 et REL-001

## Besoin et options

Maria veut savoir quelle révision du CRM a été testée et quels fichiers elle peut livrer. Une construction unique de l’image `standalone` masquerait la distinction entre client et API. Deux jobs indépendants permettent de terminer les deux suites même si l’une échoue. Le navigateur doit ensuite les exercer ensemble.

La cible de livraison retenue est GitHub Container Registry (GHCR). Une installation automatique sur un serveur distant exigerait une cible, un stockage durable et une autre URL d’API. Le client fourni contacte `localhost:8080` sur le poste du visiteur. Une publication d’images et un déploiement en production seront donc mesurés séparément.

## Plan de tests périodiques

| Quand | Contrôle | Critère de décision |
| --- | --- | --- |
| À chaque push de branche et à chaque PR, quelle que soit sa cible | Compiler Angular, tester ses composants et services sous Chrome. Charger le contexte Spring et vérifier la recherche JPA par courriel. Produire le site et le JAR exécutable. | Exiger au moins les 8 tests Jasmine et les 2 tests JUnit fournis. Un échec, une suite incomplète ou une couverture manquante arrête la livraison. Conserver les rapports disponibles 30 jours. |
| Après les tests des deux composants | Construire le site et le JAR, puis démarrer les images avec Compose. Lire une organisation et vérifier son lien avec une personne. Créer une fiche fictive, l’éditer puis la relire dans Chrome. | Exiger des réponses HTTP réussies et des valeurs conformes dans l’interface après rechargement. Une simple sonde de santé ne vérifie pas le bouton Save. |
| Sur `main` et les PR internes vers `main`, sur les autres branches avec une offre compatible | Analyser Java et TypeScript avec SonarQube Cloud, les classes compilées, JaCoCo et LCOV. | Exiger le succès du Quality Gate. Un jeton manquant ou une analyse en erreur interdit la publication. Les forks et Dependabot exécutent les tests sans jeton Sonar. Refaire le contrôle dans un contexte de confiance. |
| Lundi à 06 h UTC et à la demande | Rejouer les contrôles, consulter les nouveaux avis sur les dépendances et comparer les durées. | Affecter les anomalies à l’équipe. Ces exécutions de diagnostic ne publient rien. |
| Création d’un tag de candidate ou lancement de la release sur `main` | Retrouver la validation et la livraison de ce même commit sur `main`, puis contrôler le JAR et l’archive du client. | Refuser une version sans preuve ou avec des fichiers absents. Préparer une préversion avant la première version stable. |

**Portée des analyses.** Sur la révision `eeff6a8`, SonarQube Cloud a refusé [le Quality Gate de la branche secondaire](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055163444/job/154312021158) et accepté [celui de la PR vers main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055177657/job/154311979011). L’[offre Free](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) limite ces contrôles à `main` et aux PR vers `main`. Ouvrir la PR dès le début du travail pour analyser chaque mise à jour. Conserver le Quality Gate bloquant et les tests sur toutes les branches. La [variable SONAR_ALL_BRANCHES](../.github/README.md#connecter-sonarqube-cloud) permettra d’étendre le contrôle en cas de changement d’offre.

## Plan de sécurité

Les risques prioritaires du [Top 10 OWASP 2025](https://owasp.org/Top10/2025/) sont les accès non autorisés aux fiches, les erreurs de configuration et les dépendances vulnérables. Limiter les ports à la boucle locale. Réserver la recette aux données fictives. Avant toute exposition distante, contrôler les droits de lecture et d’écriture, les origines CORS et la conservation des données. Examiner les vulnérabilités, points sensibles, duplications et défauts de maintenabilité dans SonarQube. Vérifier séparément les dépendances et le contenu des images. Traiter les vulnérabilités critiques applicables avant diffusion.

Limiter les droits GitHub à la lecture par défaut. Réserver l’écriture des paquets à la publication et celle du dépôt à la création de release. Épingler les actions par empreinte. Écarter les secrets, les journaux bruts de fiches et les fichiers d’environnement des rapports. Une personne doit relire les alertes, la portée des droits et le choix de version avant de créer le tag.

**Authentification SonarQube.** Un secret permanent nécessiterait une rotation et un responsable. La liaison GitHub du projet permet de retenir [OpenID Connect](https://github.com/SonarSource/sonarqube-auth-action/tree/v1.2.0). Le job Sonar est seul habilité à demander une identité GitHub. Le scanner reçoit un jeton temporaire limité au projet. Vérifier l’activation de l’analyse sans secret dans l’organisation Sonar, puis le résultat de l’échange et la révision analysée sur `main`.

## Conteneurisation et livraison

**Ordre des tâches Java.** Sur `a6d8ec4`, le job Spring Boot a produit les résultats JUnit et JaCoCo. La construction de l’image a répété les mêmes tests après la tâche `bootJar`. Pour supprimer ce doublon, le job Spring Boot reste responsable des tests. La recette dépend de sa réussite et appelle uniquement `bootJar` pour le JAR. En local, exécuter `sh gradlew test` sur une copie de l’API avant de valider la paire. Un build Docker isolé ne vaut pas validation des tests.

Le [Dockerfile](../Dockerfile) sépare la compilation Node et JDK 21 des images d’exécution Caddy et JRE 21. Les deux processus s’exécutent sans privilèges. [Compose](../docker-compose.yml) attend la disponibilité de `/persons` sur le port 8080 avant le démarrage du client sur le port 4200. La base HSQLDB embarquée est éphémère. Le contrôle par navigateur s’effectue sur une instance isolée.

Sur un push validé de `main`, livrer les deux images de la recette sous le même SHA, relire les empreintes distantes et conserver la paire pour la reprise. La release sur tag retenue pour Orion réutilise les artefacts de ce commit. On évite ainsi de reconstruire les livrables lors de la publication.

**Envoi des images à GHCR.** Sur [0ef37d3](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50085623639/job/154420245929), les envois simultanés ont échoué avec `unknown blob`. Seul le tag du client était accessible. La cause exacte reste inconnue. Publier l’API puis le client permet d’isoler chaque échec et évite les envois simultanés de couches communes. Cette séquence peut allonger la livraison. Une seule nouvelle tentative après cinq secondes limite l’attente en cas de panne persistante. La publication des deux tags reste non atomique. Seul le contrôle des deux images téléchargées par empreinte autorise la création de `delivery-N`.

## Versionnement commun

La mission prévoit la détection des tags et recommande SemVer. Un numéro choisi à la main ne tient pas automatiquement compte des changements depuis la dernière version. Pour la stable, le responsable lance [release.yml](../.github/workflows/release.yml) sur `main` après recette. [semantic-release](../.github/release/.releaserc.json) calcule la version à partir des commits, crée le tag et publie les quatre fichiers dans le même job. Les titres seuls distinguent correctif (`fix` ou `perf`), ajout compatible (`feat`) et rupture (`feat(breaking)`). Un changement documentaire isolé ne déclenche aucune nouvelle version.

**Décision de promotion.** Une publication stable sur simple tag pouvait contourner la recette de la candidate. Seul un tag `vX.Y.Z-rc.N` déclenche la création d’une préversion par GH Release après contrôle par `semver`. La promotion manuelle requiert la candidate publiée, son SHA, son manifeste et ses fichiers. Le plugin `@semantic-release/exec` bloque une version calculée différente avant création du tag stable. Cela impose une nouvelle candidate si le code ou les livrables changent. La [procédure](../.github/README.md#release-github-sur-tag) détaille les vérifications.

**Traçabilité et reprise.** Au lieu de compiler séparément le site et le JAR destinés à la release, la recette extrait `application` des conteneurs testés. Le numéro de tentative dans `tested-images-N` et `delivery-N` permet de reprendre une publication partielle. Le premier lot ne vit qu’un jour. Le second atteste des trois empreintes, y compris celle du fichier des références GHCR. Un écart interdit la publication de la release. Voir le [plan de reprise](../SAUVEGARDE.md) pour la distinction entre images et données.

**Protection.** Les règles GitHub imposent sur `main` une PR à jour, les quatre contrôles Actions et la résolution des conversations. Le travail individuel explique le choix de zéro approbation imposée. Réexaminer ce nombre dès qu’un second mainteneur est disponible. Les tags `v*` restent créables, leur déplacement et leur suppression sont bloqués. Vérifier les règles actives dans GitHub et la concordance du SHA. La recette échoue sur toute vulnérabilité critique Trivy des deux images ou du verrou npm, outils de développement inclus. Les [résultats du correctif](../.github/README.md#dépendances-du-client) justifient ce seuil.

## Vérification et réexamen

Comparer le SHA des jobs, les rapports, l’analyse, les deux empreintes du registre et les fichiers de la release. Tester le refus d’un rapport vide et d’un tag sans validation. Vérifier séparément la disponibilité de l’application sur sa cible. Réexaminer ce choix si l’URL d’API devient configurable, si un stockage persistant est introduit ou si la durée de conservation des artefacts empêche une livraison.
