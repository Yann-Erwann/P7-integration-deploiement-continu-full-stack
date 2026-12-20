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
| Push sur `rc`, puis fusion dans `main` après recette humaine | Sur `rc`, exiger le succès de Compose et de Trivy et celui de Sonar quand il est activé. Sur `main`, exiger aussi le Quality Gate et la livraison GHCR. | Laisser semantic-release calculer la version. Réserver la stable à un arbre Git identique à celui de la candidate publiée. Contrôler le tag produit, le statut de la release et les fichiers. |

**Portée des analyses.** Sur la révision `eeff6a8`, SonarQube Cloud a refusé [le Quality Gate de la branche secondaire](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055163444/job/154312021158) et accepté [celui de la PR vers main](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50055177657/job/154311979011). L’[offre Free](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans) limite ces contrôles à `main` et aux PR vers `main`. Ouvrir la PR dès le début du travail pour analyser chaque mise à jour. Conserver le Quality Gate bloquant et les tests sur toutes les branches. La [variable SONAR_ALL_BRANCHES](../.github/README.md#connecter-sonarqube-cloud) permettra d’étendre le contrôle en cas de changement d’offre.

## Plan de sécurité

Les risques prioritaires du [Top 10 OWASP 2025](https://owasp.org/Top10/2025/) sont les accès non autorisés aux fiches, les erreurs de configuration et les dépendances vulnérables. Limiter les ports à la boucle locale. Réserver la recette aux données fictives. Avant toute exposition distante, contrôler les droits de lecture et d’écriture, les origines CORS et la conservation des données. Examiner les vulnérabilités, points sensibles, duplications et défauts de maintenabilité dans SonarQube. Vérifier séparément les dépendances et le contenu des images. Traiter les vulnérabilités critiques applicables avant diffusion.

Limiter les droits GitHub à la lecture par défaut. Réserver l’écriture des paquets à la publication et celle du dépôt à la création de release. Épingler les actions par empreinte. Écarter les secrets, les journaux bruts de fiches et les fichiers d’environnement des rapports. Une personne doit relire les alertes, la portée des droits et l’impact sur la compatibilité avant de fusionner la candidate.

**Authentification SonarQube.** Un secret permanent nécessiterait une rotation et un responsable. La liaison GitHub du projet permet de retenir [OpenID Connect](https://github.com/SonarSource/sonarqube-auth-action/tree/v1.2.0). Le job Sonar est seul habilité à demander une identité GitHub. Le scanner reçoit un jeton temporaire limité au projet. Vérifier l’activation de l’analyse sans secret dans l’organisation Sonar, puis le résultat de l’échange et la révision analysée sur `main`.

## Conteneurisation et livraison

**Ordre des tâches Java.** Sur `a6d8ec4`, le job Spring Boot a produit les résultats JUnit et JaCoCo. La construction de l’image a répété les mêmes tests après la tâche `bootJar`. Pour supprimer ce doublon, le job Spring Boot reste responsable des tests. La recette dépend de sa réussite et appelle uniquement `bootJar` pour le JAR. En local, exécuter `sh gradlew test` sur une copie de l’API avant de valider la paire. Un build Docker isolé ne vaut pas validation des tests.

Le [Dockerfile](../Dockerfile) sépare la compilation Node et JDK 21 des images d’exécution Caddy et JRE 21. Les deux processus s’exécutent sans privilèges. [Compose](../docker-compose.yml) attend la disponibilité de `/persons` sur le port 8080 avant le démarrage du client sur le port 4200. La base HSQLDB embarquée est éphémère. Le contrôle par navigateur s’effectue sur une instance isolée.

Sur un push validé de `main`, livrer les deux images de la recette sous le même SHA, relire les empreintes distantes et conserver la paire pour la reprise. La release sur tag retenue pour Orion réutilise les artefacts de ce commit. On évite ainsi de reconstruire les livrables lors de la publication.

**Envoi des images à GHCR.** Sur [0ef37d3](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50085623639/job/154420245929), les envois simultanés ont échoué avec `unknown blob`. Seul le tag du client était accessible. La cause exacte reste inconnue. Publier l’API puis le client permet d’isoler chaque échec et évite les envois simultanés de couches communes. Cette séquence peut allonger la livraison. Une seule nouvelle tentative après cinq secondes limite l’attente en cas de panne persistante. La publication des deux tags reste non atomique. Seul le contrôle des deux images téléchargées par empreinte autorise la création de `delivery-N`.

## Versionnement commun

La [décision 0003](0003-promotion-stable.md) complète les conditions de promotion ci-dessous à compter du 20 décembre 2026.

La mission demande la détection du tag `vX.Y.Z`, la création automatique de la release et les artefacts du CRM. Un tag poussé au préalable serait interprété comme une version déjà livrée. Avec le [cycle natif de semantic-release](https://semantic-release.org/foundation/release-steps/), la CI appelle l’outil après les contrôles. Celui-ci détecte les versions existantes, analyse les commits, crée son tag et publie avec le plugin GitHub. Le workflow relit le tag du commit et vérifie la publication. Le tag devient un résultat de la CI.

**Décision de promotion.** Deux branches suffisent. La [branche de préversion](https://semantic-release.org/recipes/release-workflow/pre-releases/) `rc` reçoit le JAR et le ZIP testés, avec leurs sommes. La fusion dans `main` après recette humaine autorise la stable. Un commit de fusion a généralement un autre SHA. La CI exige que l’arbre Git de la candidate publiée et celui de la fusion soient identiques. Chaque exécution garde ses propres artefacts et empreintes. Les horodatages des archives peuvent différer. Les références GHCR restent réservées à la livraison de `main`.

**Reprise de la candidate historique.** Le tag `v1.0.0-rc.1` existe sans note de canal. Le réglage [`channel: false`](https://semantic-release.org/foundation/workflow-configuration/#channel) conserve le canal par défaut pour reconnaître cette version. Le réglage `prerelease: true` conserve le suffixe `rc` et le statut de préversion sur GitHub. Aucun paquet npm n’est publié. Les règles de [SemVer 2.0.0](https://semver.org/lang/fr/) et les contrôles de promotion sont décrits dans le [guide](../.github/README.md#release-github-sur-tag).

**Traçabilité et reprise.** Au lieu de compiler séparément le site et le JAR destinés à la release, la recette extrait `application` des conteneurs testés. Le numéro de tentative dans `tested-images-N` et `delivery-N` permet de reprendre une publication partielle. Le premier lot ne vit qu’un jour. Le second atteste des trois empreintes, y compris celle du fichier des références GHCR. Un écart interdit la publication de la release. Voir le [plan de reprise](../SAUVEGARDE.md) pour la distinction entre images et données.

**Protection.** Les règles GitHub imposent sur `main` une PR à jour, les quatre contrôles Actions et la résolution des conversations. Le travail individuel explique le choix de zéro approbation imposée. Réexaminer ce nombre dès qu’un second mainteneur est disponible. Les tags `v*` restent créables, leur déplacement et leur suppression sont bloqués. Vérifier les règles actives dans GitHub et la concordance du SHA. La recette échoue sur toute vulnérabilité critique Trivy des deux images ou du verrou npm, outils de développement inclus. Les [résultats du correctif](../.github/README.md#dépendances-du-client) justifient ce seuil.

## Vérification et réexamen

Comparer le SHA des jobs, les rapports, l’analyse, les deux empreintes du registre et les fichiers de la release. Tester le refus d’un rapport vide et d’un tag sans validation. Vérifier séparément la disponibilité de l’application sur sa cible. Réexaminer ce choix si l’URL d’API devient configurable, si un stockage persistant est introduit ou si la durée de conservation des artefacts empêche une livraison.
