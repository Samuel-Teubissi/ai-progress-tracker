# AI Progress Tracker — Spécification de l'application Windows

Application Tauri (Rust + WebView2) résidant dans la zone de notification de Windows. Elle remplace l'onglet de navigateur actuel et réutilise le serveur local et `Track-Run.ps1`.

## Périmètre validé

### Base
- Icône dans la zone de notification : couleur selon l'état (bleue = tâches en cours, rouge = échec, grise = rien d'actif) et pastille avec le nombre de tâches actives.
- Fenêtre au clic gauche : liste des tâches (nom, progression, temps écoulé et restant, dernières lignes), ancrée au-dessus de la barre des tâches, fermée au clic extérieur.
- « Arrêter ce processus » : confirmation, puis arrêt de la tâche et de tout son arbre de processus. Statut « Arrêtée ».
- Effacer les tâches terminées, Quitter (fenêtre et menu clic droit).
- Notification Windows à la fin ou à l'échec d'une tâche.
- Lancement avec Windows (activable dans les paramètres, activé par défaut).

### Ajouts validés
- **Sécurité** : jeton secret généré au démarrage et exigé pour toute action (arrêter, effacer, relancer). Le serveur n'écoute que sur localhost.
- **Relancer** une tâche échouée ou arrêtée (commande et dossier de travail conservés).
- **Regroupement par projet** (ou session Claude) dans la liste et l'historique.
- **Historique** persistant avec la sortie complète de chaque tâche. Durée de conservation : **30 jours par défaut, modifiable par l'utilisateur** (7 j, 30 j, 90 j, 1 an, illimité).

### Hors périmètre pour l'instant
Pause/reprise, CPU/mémoire par tâche, raccourci clavier global, règles de progression par programme, retour vers Claude, détection des processus lancés sans le wrapper, graphique d'activité.

## Limites connues
- L'arrêt ne vise que les tâches lancées via `Track-Run.ps1`.
- Sans pourcentage émis par le programme, l'application montre l'activité et la durée, sans pourcentage inventé.

## Modèle de données d'une tâche
`id`, `name`, `project`, `command`, `cwd`, `pid`, `status` (running | done | failed | stopped | interrupted), `percent` (nullable), `detail`, `lines`, `started`, `updated`, `elapsed`, `eta`, `exitCode`, `tail`, `output` (historique complet).

## Paramètres utilisateur
Lancer avec Windows, durée de conservation de l'historique, notifications (toutes / échecs seulement / aucune), thème (système / clair / sombre).
