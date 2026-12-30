# AI Progress Tracker

**Suivez ce que Claude est en train de faire, sans garder la fenêtre sous les yeux.**

Une petite application Windows, près de l'horloge, qui montre les réponses en cours dans Claude et les
commandes longues lancées en arrière-plan. Un clic rouvre la discussion concernée.

## Ce que fait l'application

- **Suit vos demandes** : chaque réponse en cours dans Claude (application de bureau, onglet Code)
  apparaît avec son titre, son projet, sa durée et son étape actuelle.
- **Montre ce qui tourne en arrière-plan** : les commandes PowerShell longues (installation,
  compilation, téléchargement, tests), avec leur progression et leur sortie.
- **Rouvre la discussion** : un clic sur une réponse vous ramène dans Claude, au bon endroit.
- **Vous prévient** : notification Windows quand une tâche se termine ou échoue.
- **Vous laisse agir** : arrêtez ou relancez une commande depuis l'application.
- **Garde l'historique** : retrouvez, cherchez et triez les tâches terminées.
- **Signale les coupures** : si la connexion tombe, le chronomètre se met en pause.

## Installer

Windows 10 ou 11 (64 bits), sans droits administrateur, environ 10 Mo.
Collez cette ligne dans PowerShell :

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/Samuel-Teubissi/ai-progress-tracker/main/install.ps1).TrimStart([char]0xFEFF)))
```

Redémarrez ensuite votre session Claude.

L'installation ajoute à Claude Code un démarrage automatique de l'application et une consigne dans
`~/.claude/CLAUDE.md` pour que les commandes longues soient suivies. Les mises à jour sont automatiques.
