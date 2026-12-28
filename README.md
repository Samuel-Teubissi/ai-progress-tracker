# AI Progress Tracker

Application Windows de la zone de notification qui affiche en direct la progression des commandes
PowerShell longues lancées par Claude Code (ou par vous), avec arrêt, relance, notifications et historique.

## Installation

Prérequis : Windows 10/11 64 bits, WebView2 Runtime (déjà présent sur Windows 11). Aucun droit administrateur.

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/Samuel-Teubissi/ai-progress-tracker/main/install.ps1).TrimStart([char]0xFEFF)))
```

ou, avec Git :

```powershell
git clone --depth 1 https://github.com/Samuel-Teubissi/ai-progress-tracker "$env:TEMP\ai-progress-tracker"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\ai-progress-tracker\install.ps1"
```

L'app s'installe dans `%LOCALAPPDATA%\ProgressTracker` (environ 10 Mo) et configure Claude Code
(hook de démarrage + instructions dans `~/.claude/CLAUDE.md`). Option `-NoClaude` pour ne pas y toucher.

## Utilisation

```powershell
& "$env:LOCALAPPDATA\ProgressTracker\Track-Run.ps1" -Name 'Installation des dépendances' -Command 'npm ci'
```

## Mises à jour

Automatiques : vérifiées au début de chaque session Claude (au plus une fois par jour), installées
sans perdre l'historique ni les paramètres. Immédiatement : relancer `install.ps1` depuis le dossier d'installation.

## Désinstallation

```powershell
& "$env:LOCALAPPDATA\ProgressTracker\install.ps1" -Uninstall
```

## Skill Claude Code

Copier `skill/ai-progress-tracker` dans `~/.claude/skills/` : Claude saura installer, mettre à jour,
vérifier et désinstaller l'app.

## Développement

- `app/` : sources (Tauri 2 : Rust + interface web). Compilation : `cd app; npm ci; npm run build`.
- `release.ps1 -Version X.Y.Z -Note "..." -Publish` : compile, crée le zip (~2 Mo) et son empreinte
  SHA-256, tague et publie la Release GitHub. Les installations existantes la récupèrent seules.

## Licence

[MIT](LICENSE)
