---
name: ai-progress-tracker
description: Installe, met à jour, vérifie ou désinstalle AI Progress Tracker, l'app Windows de la zone de notification qui affiche en direct la progression des commandes PowerShell longues lancées par Claude. À utiliser quand l'utilisateur demande d'installer AI Progress Tracker, de le mettre à jour, de vérifier sa version ou son état, de le réparer ou de le désinstaller, ou mentionne le dépôt ai-progress-tracker.
---

# AI Progress Tracker — installation et mises à jour

Dépôt : `https://github.com/Samuel-Teubissi/ai-progress-tracker`. Tout passe par `install.ps1` (un seul script, Windows PowerShell 5.1 ou 7).
Installation dans `%LOCALAPPDATA%\ProgressTracker`, sans droits administrateur, ~10 Mo.

## Prérequis à vérifier avant d'installer
- Windows 10/11 64 bits.
- WebView2 Runtime (présent sur Windows 11). Absent → proposer `winget install Microsoft.EdgeWebView2Runtime`.
- Git n'est pas obligatoire : l'installateur télécharge la Release GitHub (zip + empreinte SHA-256).

## Installer
Avec Git (dépôt cloné dans un dossier temporaire, seul `install.ps1` est utilisé) :
```powershell
git clone --depth 1 https://github.com/Samuel-Teubissi/ai-progress-tracker "$env:TEMP\ai-progress-tracker"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\ai-progress-tracker\install.ps1"
```
Sans Git :
```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/Samuel-Teubissi/ai-progress-tracker/main/install.ps1).TrimStart([char]0xFEFF)))
```
L'installateur :
1. télécharge la dernière Release et vérifie son empreinte ;
2. copie l'exe et les scripts, démarre l'app (icône dans la zone de notification) ;
3. ajoute le hook `SessionStart` dans `~/.claude/settings.json` (sauvegarde `.bak`) ;
4. ajoute le bloc délimité `<!-- ai-progress-tracker:start/end -->` dans `~/.claude/CLAUDE.md`, qui demande de lancer les commandes longues via `Track-Run.ps1`.

`-NoClaude` saute les étapes 3 et 4. Dépôt privé : `gh` doit être connecté (`gh auth status`).
Après l'installation, dire à l'utilisateur de redémarrer la session Claude pour charger le hook.

## Mises à jour
Automatiques : à chaque début de session Claude, le hook lance `install.ps1 -Check` en arrière-plan (au plus une fois par 24 h). Si une Release plus récente existe, l'app est arrêtée, remplacée puis relancée ; historique (`state\`) et paramètres (`settings.json`) conservés.
Manuelle immédiate :
```powershell
& "$env:LOCALAPPDATA\ProgressTracker\install.ps1"
```
Version précise ou retour arrière : ajouter `-Version v1.6.4 -Force`.

## Vérifier l'état
- Version installée : `Get-Content "$env:LOCALAPPDATA\ProgressTracker\VERSION"`.
- Dernière Release : `gh release view --repo Samuel-Teubissi/ai-progress-tracker --json tagName`.
- App lancée : `Get-Process ProgressTracker`.
- Tâches suivies : fichiers `state\*.json` du dossier d'installation.

## Désinstaller
Confirmer avec l'utilisateur, puis :
```powershell
& "$env:LOCALAPPDATA\ProgressTracker\install.ps1" -Uninstall
```
Retire l'app, le lancement avec Windows, l'identité de notification, le hook et le bloc CLAUDE.md. `-KeepData` conserve l'historique.

## Dépannage
- « Release introuvable » : pas encore de Release publiée, pas de réseau, ou dépôt privé sans `gh` connecté.
- Avertissement SmartScreen au premier lancement : l'exe n'est pas signé ; « Informations complémentaires » → « Exécuter quand même ».
- Aucune tâche n'apparaît : vérifier que les commandes passent bien par `Track-Run.ps1` du dossier d'installation.

## Côté développeur (publier une version)
Depuis le dépôt source : `.\release.ps1 -Version X.Y.Z -Note "..." -Publish` (compile, zippe, tag, `gh release create`). Toutes les installations se mettent à jour d'elles-mêmes dans les 24 h.
