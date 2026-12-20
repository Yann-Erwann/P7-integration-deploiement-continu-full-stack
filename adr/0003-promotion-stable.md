# ADR-0003 · Refuser une stable présentant des vulnérabilités

Décision du 20 décembre 2026 · SEC-001, SEC-002, REL-001 et REL-002 · Complète la [décision de livraison](0001-livraison-microcrm.md).

## Besoin et contraintes

La [CI du 19 décembre](https://github.com/Yann-Erwann/P7-integration-deploiement-continu-full-stack/actions/runs/50540405340) avait validé le Quality Gate sur le nouveau code et le seuil critique de Trivy. Les trois rapports comptaient pourtant 158 signalements élevés, et SonarQube comptait cinq vulnérabilités sur l’ensemble du code. Orion veut pouvoir tester une nouvelle candidate tout en interdisant une nouvelle stable dans cette situation.

## Options examinées

Appliquer le seuil zéro à la recette commune arrêterait aussi les essais sur les candidates. Durcir uniquement le Quality Gate laisserait les dépendances des images hors de la décision. Le contrôle complémentaire intervient donc au moment de promouvoir une candidate.

## Décision et conséquences

1. Tester ensemble le client et l’API. Analyser avec Trivy les deux images et le verrou Angular, dépendances de développement incluses, sur toutes les gravités. Garder les rapports. Toute alerte critique bloque déjà la recette, les candidates et la livraison au registre.
2. Sur `rc`, conserver la préversion native de semantic-release. Sur `main`, la publication GHCR par SHA reste une livraison technique. Sans candidate publiée de même arbre, le parcours s’arrête au registre.
3. Avant de créer un tag stable, exiger zéro signalement dans les trois rapports Trivy. En plus du Quality Gate, exiger sur la révision complète de `main` zéro vulnérabilité, zéro problème de sécurité, zéro bug, zéro anomalie critique ou bloquante et la revue de tous les points sensibles de sécurité SonarQube.
4. Refuser la promotion si une preuve manque, est invalide ou concerne une autre révision. Corriger sur `rc` et tester la nouvelle candidate. Garder les tags déjà publiés. Le contrôle concerne le workflow de publication, sans autoriser une mise en production.

## Vérification et réexamen

Tester séparément un rapport sain, une seule vulnérabilité par gravité et par cible, un rapport vide ou manquant, une erreur Sonar, un SHA différent, une mesure absente et un point sensible non revu. Seul un dossier complet et conforme ouvre la publication sur `main`. Sur `rc`, vérifier les quatre fichiers et le statut de préversion. Revoir la décision à chaque évolution du format Trivy ou des [métriques SonarQube](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/metric-definitions).
