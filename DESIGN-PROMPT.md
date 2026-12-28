# Prompt à donner à Claude Design

Tu es designer produit. Conçois le système visuel et toutes les interfaces d'une petite application Windows 11 appelée **AI Progress Tracker**.

## Contexte
AI Progress Tracker vit dans la zone de notification de Windows (system tray). Elle suit en direct les commandes PowerShell longues (builds, installations, conversions vidéo, tests…) lancées par un développeur, souvent par l'intermédiaire de Claude Code. Un clic sur l'icône ouvre une petite fenêtre flottante (« flyout ») ancrée au-dessus de la barre des tâches, à droite, avec la liste des processus. L'utilisateur la consulte en quelques secondes, d'un coup d'œil, puis la referme. Elle doit rester discrète, rapide et lisible.

Langue de l'interface : français.

## Direction artistique
- Esprit **shadcn/ui** : thème zinc, bordures fines de 1 px, rayons généreux (10 px), peu d'ombres, beaucoup d'air, typographie Inter, chiffres tabulaires.
- Sobre, précis, « outil de développeur » haut de gamme. Aucune décoration gratuite : pas de dégradés, pas de lueurs, pas d'emojis, pas de violet par défaut.
- Mode **clair et sombre** complets (suivant le thème Windows). Le sombre est le mode principal.
- Une seule couleur d'accent par état, utilisée avec parcimonie : bleu = en cours, vert = terminé, rouge = échec, ambre = interrompu, gris = arrêté.
- Mouvement discret : barre de progression fluide, barre « indéterminée » quand le pourcentage est inconnu, respect de `prefers-reduced-motion`.
- Accessibilité : contrastes AA minimum, focus visible, l'état n'est jamais porté par la couleur seule (icône + texte).

## Contraintes de format
- Flyout principal : **420 × 600 px**, coins arrondis de 8 px (style Windows 11), bordure fine, adapté à une zone de travail réduite. Doit rester utilisable de 360 à 480 px de large.
- Densité confortable : 6 à 8 tâches visibles sans défiler.
- Le rendu final sera du HTML/CSS (WebView2 dans Tauri) : propose des composants réalisables en HTML/CSS/JS simples, avec des variables CSS pour les jetons.

## Écrans et éléments à concevoir
1. **Flyout principal : liste des tâches**
   - En-tête : titre, pastille « n actives », bouton paramètres.
   - Onglets de filtre : Toutes / En cours / Terminées / Problèmes.
   - Regroupement par **projet** (sections repliables avec compteur).
   - Pied : « Effacer les terminées ».
2. **Carte de tâche**, avec tous ses états :
   - en cours avec pourcentage, temps écoulé, temps restant estimé ;
   - en cours **sans pourcentage** (barre indéterminée, durée et activité seulement) ;
   - terminée, en échec (code de sortie visible), arrêtée par l'utilisateur, interrompue (processus disparu).
   - Contenu : nom clair (parfois long, sur 2 lignes max), projet, ligne de dernière sortie en police monospace, accès aux « dernières lignes ».
   - Actions : **Arrêter** (tâche en cours), **Relancer** (échec, arrêtée), **Détails**. Montre les états de survol, de focus et d'action désactivée.
3. **Confirmation d'arrêt** : boîte de dialogue qui nomme la tâche et prévient que tous les processus lancés par elle seront aussi arrêtés.
4. **Détail d'une tâche** : en-tête avec statut, commande complète copiable, dossier de travail, dates, durée, code de sortie, sortie complète dans un terminal lisible (recherche, copier, défilement automatique), boutons Arrêter / Relancer.
5. **Historique** : liste par date, recherche, filtre par projet et statut, rappel de la durée de conservation.
6. **Paramètres** : lancer avec Windows (interrupteur), durée de conservation de l'historique (30 jours par défaut, choix : 7 j / 30 j / 90 j / 1 an / illimité), notifications (toutes / échecs seulement / aucune), thème (système / clair / sombre), bouton « Vider l'historique ».
7. **États vides et erreurs** : aucune tâche, aucun résultat de recherche, service local injoignable (avec action « Réessayer »), premier lancement.
8. **Menu du clic droit sur l'icône** : Ouvrir, Effacer les terminées, Lancer avec Windows (case), Quitter.
9. **Notifications Windows (toasts)** : tâche terminée, tâche en échec (avec bouton « Voir »), plusieurs tâches terminées regroupées.
10. **Icône de la zone de notification** : 16, 20, 24 et 32 px, en 4 états (inactive grise, active bleue, échec rouge, terminée verte brève), avec pastille numérique pour le nombre de tâches actives. Lisible sur barre des tâches claire et sombre.

## Livrables attendus
- Les **jetons de design** : couleurs (clair et sombre), typographie, espacements, rayons, ombres, durées d'animation.
- La **bibliothèque de composants** : bouton (variantes), badge de statut, barre de progression (déterminée / indéterminée), onglets, carte de tâche, section repliable, interrupteur, sélecteur, boîte de dialogue, champ de recherche, bloc terminal, toast.
- Les **écrans listés ci-dessus**, en clair et en sombre, avec des données réalistes (par exemple : « Installation des dépendances npm du site vitrine », « Build Flutter Android en mode release », « Conversion de la vidéo du tutoriel en 1080p », « Tests unitaires de l'API de facturation »).
- Un court **guide d'usage** : principes de hiérarchie, règles de couleur par état, ton des messages.

## À éviter
Interface surchargée, gros titres marketing, illustrations décoratives, animations qui distraient, textes en anglais, couleurs saturées en aplat, cartes imbriquées dans des cartes.
