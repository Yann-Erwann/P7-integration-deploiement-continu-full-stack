# MicroCRM · Sauvegarde et restauration

**Avant tout redémarrage, déterminer où résident les données.** La [configuration fournie](back/src/main/resources/application.properties) utilise HSQLDB en mémoire. Le [fichier Compose](docker-compose.yml) ne monte aucun volume pour la base. Arrêter l’API fait perdre les saisies de la session. Si des informations doivent être conservées, suspendre les écritures, laisser l’API en service et organiser leur récupération avec le responsable des données avant toute intervention.

Le [jeu initial](back/src/main/java/com/openclassroom/devops/orion/microcrm/InitialDataFixture.java) revient quand la table des personnes est vide. Une page qui s’affiche et une API en bonne santé peuvent donc masquer une perte. Vérifier une fiche créée après l’initialisation et son rattachement à une organisation.

## 1. Périmètre et responsabilités

| Éléments | Quand les préserver | Point de reprise |
| --- | --- | --- |
| Personnes, organisations, identifiants, dates et relations | En mémoire, aucune sauvegarde durable active. Pour la variante sur disque ci-dessous, copier chaque nuit et avant chaque changement de version ou de schéma. | Dernier catalogue HSQLDB complet, arrêté proprement, vérifié et compatible avec la version de l’API. |
| Configuration, révision, JAR, site Angular et deux références GHCR | À chaque livraison réussie, avant expiration des artefacts Actions. Conserver au moins les deux dernières versions stables validées. | Lot cohérent du même commit. Préserver aussi les deux images dans un registre de secours si la disponibilité de GHCR ne suffit pas. |
| Accès, variables sensibles, clés et règles GitHub | À chaque changement, consigner les références et les droits dans l’inventaire d’exploitation. | Réinjecter ou renouveler les secrets depuis le coffre autorisé. Vérifier séparément les droits et règles GitHub, absents de l’archive Git. |

**Politique proposée pour un stockage persistant.** L’exploitation conserve sept copies quotidiennes et quatre hebdomadaires, chiffrées hors de l’hôte, dont une hors ligne. Réserver la restauration aux opérateurs habilités. Garder les clés et les empreintes de confiance séparément. La compression ne chiffre rien et une somme SHA-256 remplacée avec son fichier ne prouve pas sa provenance. Voir les [recommandations de l’ANSSI](https://messervices.cyber.gouv.fr/documents-guides/anssi-fondamentaux-sauvegarde_systemes_dinformation_v1-0.pdf).

Pour cette variante, Orion doit valider une perte maximale de 24 h (RPO) et un retour au service en 1 h (RTO). Déclencher une alerte dès l’échec d’une copie, d’un contrôle ou si la dernière copie valide dépasse 24 h. Ces objectifs ne s’appliquent pas à la démo en mémoire. Aucun ordonnanceur de sauvegarde n’est livré.

## 2. Constituer un lot de livraison

1. Relever le SHA complet, l’identifiant du run et le numéro de tentative réussie du [workflow CI](.github/workflows/ci.yml) sur `main`. Retenir une version dont les deux images ont été vérifiées. Pour un retour à la stable, écarter les candidates.
2. Extraire dans un même dossier privé et vide, hors Git, **application** (`microcrm-back.jar`, `microcrm-front.zip`) et **delivery-N** (`images.env`, `SHA256SUMS`, où N est la tentative de livraison). Ces quatre fichiers sont aussi joints à la release stable. Une candidate peut ne contenir que les archives et leurs sommes. Contrôler que le manifeste reçu de la source autorisée couvre les trois fichiers.
3. Depuis la racine du dépôt, définir `LOT` avec le chemin absolu de ce dossier et `SHA` avec le commit retenu. Vérifier que les fichiers versionnés sélectionnés ne contiennent aucun secret. Exécuter dans un terminal dédié et arrêter à la première erreur.

```bash
set -eu
umask 077
revision=$(git rev-parse --verify "${SHA:?}^{commit}")
git archive --format=tar.gz --output="${LOT:?}/config.tar.gz" "$revision" \
  Dockerfile .dockerignore docker-compose.yml docker-compose.images.yml \
  misc/docker/Caddyfile .github/workflows .github/release \
  back/src/main/resources/application.properties
cd "$LOT"
sha256sum --check SHA256SUMS
printf '%s\n' "$revision" > revision.txt
sha256sum revision.txt config.tar.gz SHA256SUMS > config.sha256
```

Consigner la date UTC, le run, la tentative et `config.sha256` dans le registre de reprise à accès restreint. Archiver le lot chiffré. L’archive contient la configuration nécessaire à la relance par images. Pour reconstruire, conserver aussi le dépôt complet et ses verrous à ce SHA.

## 3. Revenir à la paire d’images stable

En cas d’image manquante, de publication partielle ou de configuration incompatible, conserver le service encore utilisable. Choisir le dernier lot complet. Sur un **hôte de recette isolé**, réserver les ports 4200 et 8080 et le nom de projet `orion-reprise`. Déchiffrer le lot dans un dossier vide. Y ouvrir un terminal, reprendre `config.sha256` depuis le registre de confiance et vérifier la révision attendue.

```bash
set -eu
umask 077
sha256sum --check config.sha256
sha256sum --check SHA256SUMS
mkdir cible
tar -xzf config.tar.gz -C cible
unset MICROCRM_FRONT_IMAGE MICROCRM_BACK_IMAGE
docker compose -p orion-reprise --env-file images.env \
  -f cible/docker-compose.yml -f cible/docker-compose.images.yml config --images
```

Les deux références affichées doivent correspondre exactement à celles d’`images.env`, sous la forme `ghcr.io/…@sha256:…`. En cas de somme incorrecte, de référence absente ou de divergence, rejeter le lot. Avec les droits de lecture du registre, lancer depuis ce même dossier et ce même terminal.

```bash
docker compose -p orion-reprise --env-file images.env \
  -f cible/docker-compose.yml -f cible/docker-compose.images.yml pull --policy always &&
docker compose -p orion-reprise --env-file images.env \
  -f cible/docker-compose.yml -f cible/docker-compose.images.yml up -d --no-build --pull never --wait
```

Compose attend la disponibilité de l’API avant de démarrer le client. Vérifier `http://localhost:8080/persons`, ouvrir `http://localhost:4200`, consulter les membres d’une organisation puis créer, modifier et relire une fiche fictive. Cette reprise rétablit la démonstration avec le jeu initial. Les saisies perdues en mémoire restent irrécupérables.

## 4. Sauvegarder et restaurer les données sur disque

Cette recette facultative utilise le JAR en local, indépendamment de Compose. La sélectionner **avant la première saisie** sur une nouvelle instance de test. Elle ne convertit aucune session en mémoire. Prévoir un JDK 21, `jar`, `sha256sum`, un compte non privilégié et un répertoire privé hors du dépôt. Y copier le JAR vérifié. Utiliser uniquement des données fictives.

### Amorcer la base de test une seule fois

Lancer les commandes depuis ce répertoire. L’[initialisation Spring Boot](https://docs.spring.io/spring-boot/how-to/data-initialization.html) d’une base embarquée peut supprimer le schéma à l’arrêt. Fixer explicitement le mode Hibernate et conserver la version HSQLDB fournie dans le JAR. Vérifier son nom par `mise exec java@21 -- jar tf microcrm-back.jar | grep 'BOOT-INF/lib/hsqldb-'` et adapter le chemin si elle change.

```bash
umask 077
mise exec java@21 -- jar xf microcrm-back.jar BOOT-INF/lib/hsqldb-2.7.3.jar
mkdir source &&
mise exec java@21 -- java -jar microcrm-back.jar \
  --server.address=127.0.0.1 --server.port=0 \
  "--spring.datasource.url=jdbc:hsqldb:file:$PWD/source/microcrm;shutdown=true" \
  --spring.jpa.hibernate.ddl-auto=update
```

Relever le port choisi par Tomcat dans le journal. Via l’API locale, créer une personne témoin avec `POST /persons`. Envoyer l’URL renvoyée par `Location` à `POST /organizations/{id}/persons` au format `text/uri-list`. Relever les identifiants du témoin et de l’organisation, les totaux et le lien attendu. Ne conserver aucune coordonnée dans le rapport de contrôle.

### Sauvegarder à froid

Suspendre les écritures, arrêter le JAR avec Ctrl+C et attendre la fin de la fermeture. En cas d’arrêt brutal ou de verrou présent, isoler la base et diagnostiquer l’état du catalogue avant de poursuivre. Ne jamais retirer le verrou à la main. Utiliser [DbBackupMain](https://hsqldb.org/doc/guide/management-chapt.html) sur la base fermée, depuis le même dossier. Prévoir un dossier distinct par point de sauvegarde.

```bash
test ! -e source/microcrm.lck &&
  grep -qx 'modified=no' source/microcrm.properties &&
  mise exec java@21 -- java -cp 'BOOT-INF/lib/*' org.hsqldb.lib.tar.DbBackupMain \
    --save catalogue.tar.gz source/microcrm &&
  mise exec java@21 -- java -cp 'BOOT-INF/lib/*' org.hsqldb.lib.tar.DbBackupMain \
    --list catalogue.tar.gz &&
  sha256sum catalogue.tar.gz > catalogue.sha256
```

Relier l’empreinte au SHA de l’application et à la date UTC dans le registre de reprise. Chiffrer et transférer l’archive vers le stockage prévu. Pour reprendre le service source, utiliser la commande de démarrage ci-dessous en remplaçant `reprise` par `source`. À chaque réouverture, [`ifexists=true`](https://hsqldb.org/doc/guide/dbproperties-chapt.html) empêche la création silencieuse d’une base et `validate` vérifie la compatibilité du schéma.

### Restaurer sur une copie vierge

En cas de corruption ou de suppression, conserver l’original à part. Récupérer le JAR compatible, sa bibliothèque HSQLDB, l’archive déchiffrée et la somme de confiance. Depuis le répertoire privé, l’opérateur déclenche la séquence suivante. La vérification conditionne automatiquement l’extraction. Un dossier de destination déjà présent bloque la suite.

```bash
umask 077
sha256sum --check catalogue.sha256 &&
  mkdir reprise &&
  mise exec java@21 -- java -cp 'BOOT-INF/lib/*' org.hsqldb.lib.tar.DbBackupMain \
    --extract catalogue.tar.gz reprise &&
  mise exec java@21 -- java -jar microcrm-back.jar \
    --server.address=127.0.0.1 --server.port=0 \
    "--spring.datasource.url=jdbc:hsqldb:file:$PWD/reprise/microcrm;shutdown=true;ifexists=true" \
    --spring.jpa.hibernate.ddl-auto=validate
```

1. Contrôler l’absence d’erreur de schéma. Comparer les totaux de `GET /persons` et `GET /organizations` en tenant compte de la pagination.
2. Relire le témoin par son identifiant et vérifier sa présence dans `GET /organizations/{id}/persons`. Sur la copie, modifier ce témoin, arrêter proprement puis relancer seulement la commande `java -jar` du dernier bloc avec les mêmes paramètres. Vérifier la modification et l’association.
3. En cas d’échec, isoler la tentative et essayer le point valide précédent dans un autre dossier. Estimer les écritures perdues avant de demander au responsable métier de valider la reprise.

## 5. Résultat de l’exercice et suivi

Le 17 décembre 2026, sur une copie du JAR issue des sources de `a360472` avec Java 21, Spring Boot 4.2.0 et HSQLDB 2.7.3, la recette a donné les résultats suivants.

| Contrôle isolé | Observation |
| --- | --- |
| Redémarrage en mémoire | Après création, 2 personnes, 1 organisation, 2 liens. Au redémarrage, 1 personne, 1 organisation, 1 lien. |
| Archivage et reprise en mode fichier | Les 2 personnes, l’organisation et les 2 liens sont revenus avec les identifiants attendus. La modification du témoin par `PUT` a survécu au redémarrage. |
| Contrôles d’échec | SHA-256 a rejeté une archive tronquée. HSQLDB a refusé d’ouvrir un chemin absent avec `ifexists=true`. |
| Reprise de configuration | L’archive Git a été extraite et vérifiée. Compose a résolu les deux services et les deux empreintes du lot historique `a360472`. Le démarrage de cette paire et le nouveau format d’artefacts restent à vérifier ensemble. |

Un essai a pris **8,1 s** entre le début de l’archivage et la relecture du témoin, dont 0,4 s pour créer, contrôler et extraire l’archive. Cette mesure locale exclut transfert, déchiffrement, reprise du client et validation métier. Elle ne permet pas de déduire le temps de reprise en production.

Refaire l’exercice chaque trimestre et après un changement de stockage, de schéma, de version HSQLDB ou de format de livraison. Consigner durée, ancienneté du point restauré, résultat, anomalies et responsable des corrections. Avant tout usage réel, valider une architecture persistante, les droits d’accès, les migrations et une sauvegarde planifiée sur l’infrastructure cible.
