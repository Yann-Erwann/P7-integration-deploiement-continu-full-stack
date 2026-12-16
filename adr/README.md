# Décisions d’architecture · P7 MicroCRM

Orion veut livrer le client Angular et l’API Spring Boot d’un même CRM. Ce registre sépare les contraintes de la mission des choix à instruire pour MicroCRM. Aucune décision propre au P7 n’est encore consignée dans une fiche ADR.

## Cadre donné par Maria

La [partie 1](../docs/projet/mission-partie-1.md) fixe GitHub Actions, SonarQube Cloud et Docker Compose. Les plans de tests et de sécurité et les principes de déploiement précèdent leur mise en œuvre. Une étape de livraison automatisée est attendue. La release GitHub sur tag reste facultative.

La [partie 2](../docs/projet/mission-partie-2.md) demande de centraliser les journaux des deux composants en local, hors du pipeline, et de justifier les améliorations par des mesures. La [fiche d’autoévaluation](../docs/projet/fiche-autoevaluation.md) précise les attentes de reprise et d’aide automatisée à la restauration.

## Questions à instruire

Les options ci-dessous sont ouvertes. Les identifiants renvoient au [registre des exigences](../docs/exigences.md).

| Besoin | Options et contraintes à examiner | Comment vérifier le choix |
| --- | --- | --- |
| Déclencher les contrôles au bon moment (TEST-001, CI-001, CI-002) | Répartir les tests et l’analyse entre les événements de branche, les pull requests et les exécutions périodiques. Comparer délai de retour et détection des régressions. | Suivre une révision dans les jobs, vérifier les rapports et observer le traitement d’un échec. |
| Orchestrer le CRM (DOCKER-001, DOCKER-002) | Comparer les cibles `front` et `back` avec `standalone` du [Dockerfile](../Dockerfile). Tenir compte du port de l’API, de l’[adresse utilisée par le navigateur](../front/src/app/config.ts) et des sources de logs. | Rejouer le démarrage Compose et consulter puis modifier une fiche de recette depuis le client. |
| Automatiser la livraison (CD-001, DEP-001) | Choisir entre publication des images et déploiement vers une cible. Définir les conditions d’exécution, les droits et l’événement qui indique une mise en service. | Rapprocher le commit et les versions observables sur la cible. Indiquer quelles données seront disponibles pour DORA. |
| Mesurer la fiabilité (OBS-001, DORA-001, KPI-001) | Choisir quelles traces collecter côté client et API, comment les filtrer et sur quelle période les comparer aux exécutions GitHub Actions. | Retrouver un événement connu dans le tableau de bord et reproduire le calcul d’un indicateur. |
| Préparer la reprise (SAVE-001, SAVE-002) | Distinguer les configurations reproductibles des données saisies depuis le démarrage. Déterminer ce que le stockage retenu permet de sauvegarder et ce qu’il faut automatiser. | Restaurer sur une cible isolée et contrôler une fiche témoin ainsi que ses liens avec une organisation. |

## Consigner une décision

Quand un choix engage plusieurs étapes, remplir le [modèle](modele.md) et ajouter ici le lien vers la fiche, son statut et les exigences concernées. Dater l’arbitrage et indiquer les mesures qui conduiraient à le revoir. Mettre à jour le [guide de recette](../docs/README.md) lorsque la procédure évolue. Conserver les décisions remplacées avec un lien vers celle qui leur succède.
