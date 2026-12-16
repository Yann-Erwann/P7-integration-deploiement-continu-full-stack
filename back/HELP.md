# MicroCRM · API Spring Boot

Le serveur d’Orion expose les personnes et les organisations au [client Angular](../front/README.md) avec Spring Data REST et JPA. Le [build Gradle](build.gradle) déclare Spring Boot 3.2.5, des sources Java 17 et HSQLDB comme dépendance d’exécution. Le [wrapper](gradle/wrapper/gradle-wrapper.properties) fixe Gradle 8.7.

## Construire et démarrer

Préparer la [copie de recette](../docs/README.md#état-du-dépôt) et ouvrir son dossier `back/`. Le [README racine](../README.md) demande un JDK 17 ou supérieur. L’exemple sélectionne Java 21 avec `mise` pour compiler et exécuter le JAR. Le wrapper fourni dans cette copie n’a pas le droit d’exécution sous Linux. L’invocation avec `sh` permet de le lancer sans en changer les droits.

```bash
mise exec java@21 -- sh gradlew build
mise exec java@21 -- java -jar build/libs/microcrm-0.0.1-SNAPSHOT.jar
```

La tâche `build` inclut les tests. Pour lancer directement le serveur en développement, utiliser `mise exec java@21 -- sh gradlew bootRun`. Sous Windows, utiliser `gradlew.bat` pour les tâches Gradle.

Dans un autre terminal, vérifier les ressources attendues par le navigateur sur le port 8080. Réserver ces commandes à une instance de démonstration avec des données fictives.

```bash
curl -fsS http://localhost:8080/persons
curl -fsS http://localhost:8080/organizations
```

Les dépôts [PersonRepository](src/main/java/com/openclassroom/devops/orion/microcrm/PersonRepository.java) et [OrganizationRepository](src/main/java/com/openclassroom/devops/orion/microcrm/OrganizationRepository.java) exposent les ressources. La [configuration REST](src/main/java/com/openclassroom/devops/orion/microcrm/SpringDataRestCustomization.java) expose les identifiants. Tester l’édition dans le navigateur, car les services Angular utilisent `PUT` et cette méthode ne figure pas dans la liste CORS globale. Les annotations des dépôts sont aussi à prendre en compte.

## Contrôler les tests et la qualité

Depuis `back/` dans la copie, utiliser `mise exec java@21 -- sh gradlew test` pour exécuter uniquement la tâche de test et ses dépendances. Les deux tests déclarés ont des objectifs distincts.

| Test | Comportement contrôlé |
| --- | --- |
| [MicroCRMApplicationTests](src/test/java/com/openclassroom/devops/orion/microcrm/MicroCRMApplicationTests.java) | Chargement du contexte Spring Boot. |
| [PersonRepositoryIntegrationTest](src/test/java/com/openclassroom/devops/orion/microcrm/PersonRepositoryIntegrationTest.java) | Persistance d’une personne, puis recherche par courriel avec JPA. |

Dans GitHub Actions, examiner le statut de la tâche et les résultats sous `build/test-results/test/` et `build/reports/tests/test/`. Le build fourni ne déclare pas de plugin de couverture JaCoCo. Vérifier les rapports réellement importés par SonarQube Cloud. Compléter ces contrôles par la [recette HTTP et navigateur](../docs/README.md#contrôler-la-chaîne-de-livraison).

## Conteneurisation, journaux et reprise

- Le [Dockerfile racine](../Dockerfile) compile avec un JDK 17, appelle `./gradlew build` et exécute le JAR avec une JRE 21. Vérifier le droit d’exécution du wrapper dans le contexte Docker. La cible `back` déclare `EXPOSE 4200` tandis que le client vise le port 8080. Vérifier le port écouté et sa publication par Compose.
- Pour le suivi local hors CI/CD, identifier les événements Spring Boot correspondant au parcours de recette. Conserver l’horodatage, la version et le niveau de journalisation utiles au diagnostic. Écarter les coordonnées des contacts des journaux partagés.
- La [configuration fournie](src/main/resources/application.properties) ne déclare aucun stockage durable. [InitialDataFixture](src/main/java/com/openclassroom/devops/orion/microcrm/InitialDataFixture.java) prévoit une personne liée à Orion Incorporated si le dépôt des personnes est vide. Pour vérifier une restauration, relire une fiche créée après l’initialisation. Le retour des données d’exemple ne suffit pas à démontrer la reprise.

## Références techniques

Consulter le [guide du plugin Gradle pour Spring Boot 3.2.5](https://docs.spring.io/spring-boot/docs/3.2.5/gradle-plugin/reference/html/) et le [guide Spring Data JPA](https://spring.io/guides/gs/accessing-data-jpa/) pour approfondir les tâches de construction et l’accès aux données.
