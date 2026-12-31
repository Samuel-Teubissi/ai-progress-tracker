'use strict';
/* AI Progress Tracker — traduction de l'interface (français → anglais).
   Le code et le HTML sont écrits en français ; en mode anglais, une couche traduit le texte et les
   attributs (title, aria-label, placeholder) au fil de l'affichage. Passer de l'anglais au français
   recharge la page (le français est la source, rien à restaurer). */
(function () {
  const MON = { 'janv.': 'Jan', 'févr.': 'Feb', mars: 'Mar', 'avr.': 'Apr', mai: 'May', juin: 'Jun', 'juil.': 'Jul', août: 'Aug', 'sept.': 'Sep', 'oct.': 'Oct', 'nov.': 'Nov', 'déc.': 'Dec' };
  const MONRE = Object.keys(MON).map(m => m.replace('.', '\\.')).join('|');

  const D = {
    // statuts, onglets, en-tête
    'En cours': 'Running', 'Terminée': 'Done', 'Échec': 'Failed', 'Interrompue': 'Interrupted', 'Arrêtée': 'Stopped',
    'Toutes': 'All', 'Terminées': 'Done', 'Problèmes': 'Issues', 'Échecs': 'Failures', 'Interrompues': 'Interrupted', 'Arrêtées': 'Stopped',
    'Historique': 'History', 'Paramètres': 'Settings', 'Retour': 'Back', 'Détails': 'Details', 'Détail de la tâche': 'Task details', 'Liste des tâches': 'Task list',
    'Trier': 'Sort', 'Trier la liste': 'Sort the list', 'Trier l’historique': 'Sort the history', 'Tout réduire': 'Collapse all', 'Tout développer': 'Expand all',
    'Rechercher': 'Search', 'Rechercher dans les tâches': 'Search tasks', 'Rechercher une tâche ou une commande': 'Search for a task or command',
    'Effacer les terminées': 'Clear finished', 'Historique conservé sans limite': 'History kept without limit',
    'Plus récentes d’abord': 'Newest first', 'Plus anciennes d’abord': 'Oldest first', 'Nom (A → Z)': 'Name (A → Z)', 'Par statut': 'By status',
    'Tous les statuts': 'All statuses', 'Tous les projets': 'All projects', 'Sans projet': 'No project',
    'Sans limite': 'No limit', '1 an': '1 year',
    // cartes
    'Démarrage…': 'Starting…', 'Aucune sortie pour le moment.': 'No output yet.',
    'Afficher les dernières lignes': 'Show the latest lines', 'Masquer les dernières lignes': 'Hide the latest lines',
    'Voir moins': 'Show less', 'Voir plus': 'Show more', 'Arrêter': 'Stop', 'Relancer': 'Rerun',
    'Progression': 'Progress', 'Progression estimée': 'Estimated progress', 'Progression indéterminée': 'Indeterminate progress',
    // vides
    'Aucune tâche en cours': 'No running tasks', 'Aucune tâche en cours.': 'No running tasks.', 'Aucune tâche terminée.': 'No finished tasks.',
    'Les réponses en cours dans Claude et les commandes PowerShell longues apparaîtront ici.': 'Running Claude replies and long PowerShell commands will appear here.',
    'Ouvrir la discussion': 'Open the chat', 'Durée minimale affichée': 'Minimum duration shown', 'Les tâches plus courtes sont masquées, sauf les échecs.': 'Shorter tasks are hidden, except failures.',
    '10 secondes': '10 seconds', '30 secondes': '30 seconds', '1 minute': '1 minute', '2 minutes': '2 minutes', '5 minutes': '5 minutes', '10 minutes': '10 minutes', 'Réponse terminée': 'Reply finished', 'Réflexion…': 'Thinking…', 'Discussion Claude': 'Claude chat', 'Hors connexion': 'Offline', 'En attente': 'Waiting', 'En attente de votre réponse': 'Waiting for your answer', 'Connexion perdue · nouvelle tentative…': 'Connection lost · retrying…',
    'Voir l’historique': 'View history', 'Aucune tâche ne correspond à la recherche.': 'No task matches the search.',
    'Aucun problème : tout s’est bien passé.': 'No issues: everything went well.',
    'Vérifiez l’orthographe ou élargissez les filtres de projet et de statut.': 'Check the spelling or widen the project and status filters.',
    'Effacer la recherche': 'Clear search', 'Historique vide': 'History is empty', 'Modifier': 'Edit',
    'Les tâches sont conservées sans limite.': 'Tasks are kept without limit.',
    'Aujourd’hui': 'Today', 'Hier': 'Yesterday',
    // détail
    'Commande': 'Command', 'Dossier de travail': 'Working folder', 'Non enregistré': 'Not recorded', 'Début': 'Start', 'Fin': 'End', 'Durée': 'Duration', 'Code de sortie': 'Exit code',
    'Copier la commande': 'Copy command', 'Agrandir la commande': 'Expand command', 'Réduire la commande': 'Collapse command', 'Commande copiée': 'Command copied', 'Copié': 'Copied',
    'Ouvrir dans l’Explorateur': 'Open in Explorer', 'Rechercher dans la sortie': 'Search output', 'Suivre': 'Follow', 'Suivre la fin de la sortie': 'Follow the end of the output', 'Sortie de la tâche': 'Task output',
    // paramètres
    'Général': 'General', 'Lancer avec Windows': 'Launch with Windows', 'Démarre AI Progress Tracker à l’ouverture de session.': 'Starts AI Progress Tracker when you sign in.',
    'Raccourci d’ouverture': 'Open shortcut', 'Ouvre ou ferme AI Progress Tracker depuis n’importe où. Retour arrière pour désactiver.': 'Opens or closes AI Progress Tracker from anywhere. Backspace to disable.',
    'Thème': 'Theme', 'Suit le thème de Windows par défaut.': 'Follows the Windows theme by default.', 'Système': 'System', 'Clair': 'Light', 'Sombre': 'Dark',
    'Langue': 'Language', 'Langue de l’interface.': 'Interface language.',
    'Affichage': 'Display', 'Recherche et tri': 'Search and sort', 'Barre sous les onglets : recherche, tri, tout développer / réduire.': 'Bar under the tabs: search, sort, expand / collapse all.',
    'Afficher la barre de recherche et de tri': 'Show the search and sort bar',
    'Style d’affichage des tâches': 'Task display style', 'Style d’affichage': 'Display style',
    'Normal : cartes complètes.': 'Normal: full cards.', 'Compact : une ligne par tâche, rangée par dossier.': 'Compact: one line per task, grouped by folder.',
    'Simplifié : une ligne par tâche, sans dossiers.': 'Simple: one line per task, no folders.', 'Simplifié': 'Simple',
    'Notifications Windows': 'Windows notifications', 'Choisissez les événements qui s’affichent.': 'Choose which events are shown.', 'Tester': 'Test',
    'Échecs seulement': 'Failures only', 'Aucune': 'None', 'Aucun': 'None',
    'Durée de conservation': 'Retention period', 'Les tâches plus anciennes sont supprimées.': 'Older tasks are deleted.',
    'Vider l’historique': 'Clear history', 'Vider': 'Clear', 'L’historique est vide.': 'History is empty.', 'Appuyez sur les touches…': 'Press the keys…',
    'Bienvenue': 'Welcome', 'Suivez ce que fait Claude': 'Follow what Claude is doing',
    'Les réponses en cours et les commandes longues s’affichent ici avec leur progression. Vous êtes prévenu quand Claude a fini ou attend votre réponse, et un clic ouvre la discussion.': 'Running replies and long commands show up here with their progress. You are notified when Claude is done or waiting for your answer, and one click opens the chat.',
    'Recommandé pour ne rien manquer.': 'Recommended so you miss nothing.', 'Compris': 'Got it',
    // dialogue et messages
    'Annuler': 'Cancel', 'Arrêter cette tâche ?': 'Stop this task?', 'Arrêter la tâche': 'Stop task', 'Vider l’historique ?': 'Clear history?',
    'Cette tâche n’existe plus.': 'This task no longer exists.', 'Tâche arrêtée.': 'Task stopped.', 'Tâche relancée.': 'Task rerun.', 'Rien à effacer.': 'Nothing to clear.',
    'Copie impossible.': 'Copy failed.', 'Notification envoyée — vérifiez le coin de l’écran.': 'Notification sent — check the corner of your screen.',
    'Ajoutez Ctrl, Alt ou Maj au raccourci.': 'Add Ctrl, Alt or Shift to the shortcut.',
    // erreurs renvoyées par le cœur Rust
    'Identifiant invalide': 'Invalid identifier', 'Tâche introuvable': 'Task not found', 'Journal invalide': 'Invalid log', 'La tâche n’est plus en cours.': 'The task is no longer running.',
    'Commande inconnue': 'Unknown command', 'Ce dossier n’existe plus.': 'This folder no longer exists.', 'Lien non autorisé.': 'Link not allowed.',
  };

  const en = (n, one, many) => `${n} ${Number(n) === 1 ? one : many}`;
  let t; // trCore, défini plus bas
  const R = [
    [/^(\d+)\s+actives?$/, (n) => `${n} active`],
    [/^Voir l’onglet « (.+) »$/, (x) => `View the “${t(x)}” tab`],
    [/^Historique conservé (.+)$/, (x) => `History kept for ${t(x)}`],
    [/^(\d+) jours$/, (n) => `${n} days`],
    [/^(\d+:\d\d(?::\d\d)?) · en pause depuis (\d+:\d\d(?::\d\d)?)$/, (x, p) => `${x} · paused for ${p}`],
    [/^Connexion perdue · essai (\d+\/\d+)$/, (n) => `Connection lost · attempt ${n}`],
    [/^(\d+:\d\d(?::\d\d)?) écoulé$/, (x) => `${x} elapsed`],
    [/^Sans projet · (\d\d:\d\d)$/, (x) => `No project · ${x}`],
    [/^Arrêtée à (\d\d:\d\d) — (.*)$/, (h, d) => `Stopped at ${h} — ${d}`],
    [/^Échec · code (.+)$/, (c) => `Failed · code ${c}`],
    [/^En cours · (\d+ %)$/, (p) => `Running · ${p}`],
    [/^Tâche terminée$/, () => 'Task finished'],
    [/^(\d+) lignes? plus anciennes? masquées?\.$/, (n) => `${n} older line${n === '1' ? '' : 's'} hidden.`],
    [/^Les tâches sont conservées (.+)\.$/, (x) => `Tasks are kept for ${t(x)}.`],
    [/^Aucun résultat pour « (.*) »$/, (q) => `No results for “${q}”`],
    [/^Étape (\d+)\/(\d+) · (.*)$/, (n, m, s) => `Step ${n}/${m} · ${s}`],
    [/^Les tâches terminées apparaîtront ici( pour ces filtres)?\.$/, (f) => `Finished tasks will appear here${f ? ' for these filters' : ''}.`],
    [new RegExp(`^(\\d+)\\s(${MONRE})\\s(\\d{4})$`), (d, m, y) => `${MON[m]} ${d}, ${y}`],
    [new RegExp(`^(\\d+)\\s(${MONRE})\\s(\\d{4}), (\\d\\d:\\d\\d:\\d\\d)$`), (d, m, y, h) => `${MON[m]} ${d}, ${y}, ${h}`],
    [/^Supprime définitivement (\d+)\s+tâches? terminées?\.$/, (n) => `Permanently deletes ${en(n, 'finished task', 'finished tasks')}.`],
    [/^« (.*) » sera arrêtée\. Tous les processus qu’elle a lancés seront aussi arrêtés\.$/, (n) => `“${n}” will be stopped. All the processes it started will be stopped too.`],
    [/^(\d+)\s+tâches? terminées? (?:sera|seront) supprimées? définitivement, avec leur sortie\. Les tâches en cours ne sont pas touchées\.$/, (n) => `${en(n, 'finished task', 'finished tasks')} will be permanently deleted, along with their output. Running tasks are not affected.`],
    [/^(\d+)\s+tâches? retirées? de la liste\. Elles restent dans l’historique\.$/, (n) => `${en(n, 'task', 'tasks')} removed from the list. They stay in the history.`],
    [/^(\d+)\s+tâches? supprimées?\.$/, (n) => `${en(n, 'task', 'tasks')} deleted.`],
    [/^Impossible d’arrêter la tâche : (.*)$/, (e) => `Could not stop the task: ${t(e)}`],
    [/^Impossible de relancer : (.*)$/, (e) => `Could not rerun: ${t(e)}`],
    [/^Notification refusée : (.*)$/, (e) => `Notification refused: ${t(e)}`],
    [/^Réglage non enregistré : (.*)$/, (e) => `Setting not saved: ${t(e)}`],
    [/^Raccourci « (.*) » indisponible \((.*)\)\. Il est peut-être déjà utilisé par Windows ou un autre programme\.$/, (k, e) => `Shortcut “${k}” unavailable (${e}). It may already be used by Windows or another program.`],
    [/^Estimation approximative, d’après (\d+)\s+exécutions? précédentes? de cette commande \(durée habituelle ≈ (.*)\)\.$/, (n, d) => `Approximate estimate, based on ${en(n, 'previous run', 'previous runs')} of this command (usual duration ≈ ${d}).`],
    [/^~(\d+) % : la durée habituelle est dépassée\.$/, (p) => `~${p} %: the usual duration has been exceeded.`],
    [/^~(\d+) % · environ (.*) restantes\.$/, (p, d) => `~${p} % · about ${d} remaining.`],
  ];

  t = function (c) {
    if (Object.prototype.hasOwnProperty.call(D, c)) return D[c];
    for (const [re, f] of R) { const m = re.exec(c); if (m) return f(...m.slice(1)); }
    return c;
  };
  function tr(s) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    if (!m[2]) return s;
    const out = t(m[2]);
    return out === m[2] ? s : m[1] + out + m[3];
  }

  const ATTRS = ['title', 'aria-label', 'placeholder'];
  const own = new WeakMap(); // nœud → dernière valeur écrite par la traduction (évite de la retraduire)
  function doText(n) {
    const v = n.nodeValue;
    if (own.get(n) === v) return;
    const out = tr(v);
    if (out !== v) { own.set(n, out); n.nodeValue = out; }
  }
  function doAttr(el, a) {
    const v = el.getAttribute(a); if (v == null) return;
    const out = tr(v);
    if (out !== v) el.setAttribute(a, out);
  }
  function walk(node) {
    if (node.nodeType === 3) return doText(node);
    if (node.nodeType !== 1) return;
    if (/^(SCRIPT|STYLE|CODE)$/.test(node.tagName) || node.parentElement?.closest('.pt-term, code')) return; // sorties et commandes : jamais traduites
    for (const a of ATTRS) if (node.hasAttribute(a)) doAttr(node, a);
    if (node.classList?.contains('pt-term')) return; // seul son libellé est traduit, pas son contenu
    node.childNodes.forEach(walk);
  }

  let obs = null;
  function enable() {
    if (obs) return;
    document.documentElement.lang = 'en';
    walk(document.body);
    obs = new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') { if (!m.target.parentElement?.closest('.pt-term, code')) doText(m.target); }
        else if (m.type === 'attributes') doAttr(m.target, m.attributeName);
        else m.addedNodes.forEach(walk);
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  const resolve = pref => pref === 'fr' || pref === 'en' ? pref : (/^fr\b/i.test(navigator.language || '') ? 'fr' : 'en');
  const cached = localStorage.getItem('pt.lang');
  window.PT_I18N = {
    lang: cached || resolve('system'),
    // appelé avec le réglage enregistré : recharge si la langue affichée n'est pas la bonne
    sync(pref) {
      const want = resolve(pref);
      localStorage.setItem('pt.lang', want);
      if (want !== this.lang) { location.reload(); return false; }
      return true;
    },
    tr,
  };
  if (window.PT_I18N.lang === 'en') {
    if (document.body) enable(); else document.addEventListener('DOMContentLoaded', enable);
  }
})();
