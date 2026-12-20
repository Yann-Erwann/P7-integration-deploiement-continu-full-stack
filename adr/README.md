# Décisions d’architecture · P7 MicroCRM

Orion veut livrer le client Angular et l’API Spring Boot d’un même CRM. Ce registre sépare les contraintes de la mission des choix retenus pour MicroCRM.

| Décision | Statut | Exigences |
| --- | --- | --- |
| [0001 · Valider et livrer une révision de MicroCRM](0001-livraison-microcrm.md) | Retenue le 17 décembre 2026 | TEST-001, SEC-001, CI-001, CI-002, DOCKER-001, DOCKER-002, CD-001, REL-001 |
| [0002 · Acheminer les mesures de recette vers Elasticsearch](0002-collecte-elk.md) | Actualisée le 19 décembre 2026 | OBS-001 |
| [0003 · Refuser une stable présentant des vulnérabilités](0003-promotion-stable.md) | Retenue le 20 décembre 2026 | SEC-001, SEC-002, REL-001, REL-002 |

## Cadre donné par Maria

La [partie 1](../docs/projet/mission-partie-1.md) fixe GitHub Actions, SonarQube Cloud et Docker Compose. Les plans de tests et de sécurité et les principes de déploiement précèdent leur mise en œuvre. Une étape de livraison automatisée est attendue. La release GitHub sur tag reste facultative.

La [partie 2](../docs/projet/mission-partie-2.md) demande de centraliser les journaux des deux composants en local, hors du pipeline, et de justifier les améliorations par des mesures. La [fiche d’autoévaluation](../docs/projet/fiche-autoevaluation.md) précise les attentes de reprise et d’aide automatisée à la restauration.

## Questions à instruire

Les options ci-dessous sont ouvertes. Les identifiants renvoient au [registre des exigences](../docs/exigences.md).

| Besoin | Options et contraintes à examiner | Comment vérifier le choix |
| --- | --- | --- |
| Mesurer la fiabilité (DORA-001, KPI-001) | Choisir sur quelle période comparer les indicateurs des livraisons et les observations de recette. | Reproduire le calcul d’un indicateur en précisant sa période et sa source. |
| Préparer la reprise (SAVE-001, SAVE-002) | Distinguer les configurations reproductibles des données saisies depuis le démarrage. Déterminer ce que le stockage retenu permet de sauvegarder et ce qu’il faut automatiser. | Restaurer sur une cible isolée et contrôler une fiche témoin ainsi que ses liens avec une organisation. |

## Consigner une décision

Quand un choix engage plusieurs étapes, remplir le [modèle](modele.md) et ajouter ici le lien vers la fiche, son statut et les exigences concernées. Dater l’arbitrage et indiquer les mesures qui conduiraient à le revoir. Mettre à jour le [guide de recette](../docs/README.md) lorsque la procédure évolue. Conserver les décisions remplacées avec un lien vers celle qui leur succède.
