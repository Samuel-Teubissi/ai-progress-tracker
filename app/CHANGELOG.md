# Progress Tracker — journal des versions

## 1.9.1 — 2026-12-31 (publiée)
Écran de bienvenue : présente le suivi des réponses Claude, les notifications et l ouverture de la discussion.

## 1.9.0 — 2026-12-30 (publiée)
Question de Claude en attente : carte et barre jaunes, notification dédiée (aussi pour la validation d un plan). Un clic sur la notification d une discussion l ouvre dans Claude.

## 1.8.0 — 2026-12-30 (publiée)
Suivi des réponses Claude en cours (application de bureau, onglet Code) avec étape actuelle et ouverture de la discussion ; durée minimale affichée réglable. Coupure de connexion pendant une réponse Claude : timer en pause, « Hors connexion » avec le numéro d’essai et notification ; une réponse abandonnée sur une erreur réseau ou API est « Interrompue ». Les coupures sont enregistrées et l’emplacement des tâches est annoncé dans ~/.progress-tracker/location.json, pour que Barthélemy affiche les mêmes durées.

## 1.7.0 — 2026-12-28 (publiée)
Langue de l interface : Système / Français / English (Paramètres > Général), appliquée aussi au menu et à l infobulle de la zone de notification et aux notifications.

## 1.6.4 — 2026-12-17 (installée)
Notifications Windows envoyées via PowerShell (identité de l app) ; fond de l app = teinte de l onglet actif ; toast plus aéré.

## 1.6.3 — 2026-12-17 (installée)
Thème sombre : survols (onglets, boutons d'en-tête et de pied, jours) en gris translucide ; badges de statut (en cours, terminée, échec, interrompue, arrêtée) à fond atténué et texte tiré vers le gris.

## 1.6.2 — 2026-12-17 (installée)
Thème sombre : en-tête, pied de page, onglets et en-têtes de groupe plus proches du gris (teinte primaire atténuée à 2,5 % - 14 %).

## 1.6.1 — 2026-12-17 (installée)
Thème sombre : palette anthracite à dominante légèrement bleutée (fonds, cartes, bordures, textes secondaires), inspirée de la maquette de référence ; en-tête et pied assombris.

## 1.6.0 — 2026-12-17 (installée)
Estimation de durée : une commande déjà lancée avec succès donne un pourcentage et un temps restant estimés (médiane des 5 dernières exécutions), signalés par un ~ et une mention « estimation approximative » dans la bande dépliée et le détail. Teintes harmonisées sur la couleur primaire (en-tête, onglets, badge, sections). Inclut le correctif du clignotement du menu d'actions (1.5.3).

## 1.5.3 — 2026-12-17 (installée)
Correctif : le menu d'actions des cartes ne clignote plus au survol (la liste n'est plus reconstruite chaque seconde ; transition d'apparition supprimée).

## 1.5.2 — 2026-12-17 (installée)
Historique : tri (récentes, anciennes, nom, statut) et bouton tout développer/réduire les jours. Lien Modifier : ouvre Paramètres sur la section Historique en la faisant clignoter. Espace de fin de liste corrigé dans Paramètres.

## 1.5.1 — 2026-12-17 (installée)
Bouton Tester les notifications, espace en fin de liste, pieds de page fixes (Paramètres, Historique).

## 1.5.0 — 2026-12-17 (installée)
Barre recherche/tri (recherche aussi dans la sortie console), bouton unique tout développer/réduire, styles d'affichage normal/compact/simplifié, pourcentage à la place du statut, onglet En cours par défaut, identité de notification Windows déclarée.

## 1.4.0 — 2026-12-17 (installée)
Pastille de la barre des tâches : clignote pendant un travail en cours, pleine (sans picto) pour Échec et Terminées. Ligne d'état de carte : statut · barre · temps écoulé ; actions en surimpression au survol ; en-têtes de groupe et de jour plus compacts.

## 1.3.0 — 2026-12-17 (installée)
En-tête (titre à gauche, options à droite) et pied teintés d'une couleur dérivée du bleu primaire ; carte de tâche « six états » unifiée (liste et historique, actions toujours visibles, ligne projet) ; padding vertical des cartes, sections et lignes de paramètres doublé ; plus de contour au focus des champs texte ; suivi de version (bump-version.ps1) ; fond bleuté, onglets teintés, options d'en-tête groupées, bouton d'agrandissement de la commande conditionnel, jours repliables dans l'historique, lien « by Altplus » ; rayon de 8 px généralisé (hors pastilles rondes et petites étiquettes).

## 1.2.0 — 2026-12-17 (installée)
Compteurs d'onglets plafonnés à 99+ ; cartes au style Composants sombre avec séparateur noir ; en-tête 64 px / pied 56 px sur toutes les pages ; commande du détail agrandie et extensible ; animation de copie ; bouton « Copier la sortie » retiré.

## 1.1.0 — 2026-12-17 (installée)
Icône de barre des tâches bleue (logo C) avec pastille d'état ; composants « Composants — sombre » ; liste « final » ; raccourci global d'ouverture (Ctrl+Alt+P par défaut, configurable).

## 1.0.0 — 2026-12-16 (installée)
Première version : application Tauri dans la zone de notification, liste, détail, historique, paramètres, arrêt/relance, notifications, lancement avec Windows.
