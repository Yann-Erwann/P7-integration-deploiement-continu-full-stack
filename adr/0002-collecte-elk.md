# ADR-0002 · Acheminer les mesures de recette vers Elasticsearch

| Statut | Date | Exigence | Décision remplacée |
| --- | --- | --- | --- |
| Actualisée | 2026-12-19 | OBS-001 | Aucune |

## Besoin et contraintes

La partie 2 demande de visualiser ensemble les journaux du site Angular et de l’API Spring Boot dans ELK, hors GitHub Actions. Le transfert précédent demandait une authentification SSH et une intervention avec le compte administrateur à chaque envoi. Un refus HTTP 401 a laissé un lot de 46 mesures en attente après trois tests réussis.

## Options examinées

L’import manuel exigeait la présence d’un opérateur. Le 18 décembre, l’envoi HTTPS automatique a supprimé cette intervention. Un premier processus traitait encore les journaux en fin de parcours et produisait un fichier Bulk pour le second. Une erreur pendant le test restait invisible dans ELK jusqu’à la fin du traitement. La lecture directe conserve la file persistante et permet d’observer les accès pendant les tests.

## Décision et conséquences

Depuis le 19 décembre, le service Logstash permanent lit directement les fichiers de Caddy et de Tomcat dans un dossier privé par exécution. Il filtre les sondes et valide chaque événement avant envoi. Un échec Playwright conserve les événements déjà transmis. La vérification du certificat, le filtrage de la machine source et les droits limités à l’index de recette encadrent cette liaison. Kibana reste accessible par tunnel SSH. Les données de la candidate et de la stable occupent des index distincts.

L’identifiant dépend de l’UUID d’exécution, du service et de la ligne d’accès. Une relecture met à jour le même document. La source conserve des informations permettant de distinguer les accès simultanés, retirées avant indexation. L’équipe doit suivre le certificat, les rejets et la taille des journaux locaux. Les mesures décrivent des parcours automatisés sur des fiches fictives. Elles ne suffisent pas à calculer la fréquence des déploiements en production.

## Vérification et réexamen

Le 18 décembre 2026, sur la paire v1.0.0 de la révision `bd33877`, le rejeu du lot initial a maintenu le total distant à 46. Trois nouveaux tests ont ajouté 18 requêtes au site et 28 à l’API. Le 19 décembre, le nombre de documents est passé de 92 à 96 avant la fin du premier test. Logstash a ensuite confirmé 46 indexations sur cette exécution. Le guide local `docs/recettes/elk/direct/README.md` consigne les vérifications et le filtre Kibana. Réexaminer ce choix si le volume dépasse les files disponibles ou si le périmètre inclut les sessions manuelles.
