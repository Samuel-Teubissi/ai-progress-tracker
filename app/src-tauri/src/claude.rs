//! Suivi des réponses en cours dans l'application de bureau Claude (onglet Code), en lecture seule :
//! - `%APPDATA%\Claude\claude-code-sessions\...\local_*.json` : `turnOpenAt` n'existe que pendant
//!   qu'une réponse est en cours ;
//! - `~/.claude/projects/*/<cliSessionId>.jsonl` : la transcription, d'où l'on tire l'étape courante.
//!
//! Chaque réponse devient un fichier `state\claude-<id>-<début>.json`, au même format que les tâches
//! PowerShell : historique, notifications et icône fonctionnent sans code particulier.
//! Formats internes à Claude, non documentés : tout champ absent est toléré.

use chrono::{DateTime, Local, TimeZone};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet, VecDeque};
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub const PREFIX: &str = "claude-";

#[derive(Clone, Default)]
struct Session {
    session_id: String,
    cli_id: String,
    title: String,
    cwd: String,
    turn_open_at: Option<i64>,
    last_edge: Option<i64>,
}

#[derive(Default)]
struct Transcript {
    path: Option<PathBuf>,
    offset: u64,
    /// (libellé, état) de la liste d'étapes
    steps: Vec<(String, String)>,
    plan_at: i64,
    activity: VecDeque<(i64, String)>,
    interrupted_at: i64,
    /// Coupures de connexion (début, fin) ; fin absente tant que Claude n'a pas répondu à nouveau.
    outages: Vec<(i64, Option<i64>)>,
    /// (essai, maximum) de la dernière tentative de reconnexion
    retry: (u64, u64),
    /// Question posée à l'utilisateur et restée sans réponse (identifiant de l'appel, date).
    waiting: Option<(String, i64)>,
    /// Réponse abandonnée sur une erreur de l'API (date, message).
    api_failure: Option<(i64, String)>,
}

#[derive(Default)]
pub struct Watcher {
    sessions: HashMap<PathBuf, (SystemTime, Option<Session>)>,
    transcripts: HashMap<String, Transcript>,
}

fn env_dir(var: &str, rest: &[&str]) -> Option<PathBuf> {
    let mut p = PathBuf::from(std::env::var_os(var)?);
    p.extend(rest);
    Some(p)
}

fn iso(ms: i64) -> String {
    Local.timestamp_millis_opt(ms).single().map(|d| d.to_rfc3339()).unwrap_or_default()
}

fn parse_session(path: &Path) -> Option<Session> {
    let v: Value = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or_default().to_string();
    if v.get("isArchived").and_then(Value::as_bool).unwrap_or(false) {
        return None;
    }
    let cwd = Some(s("originCwd")).filter(|c| !c.is_empty()).unwrap_or_else(|| s("cwd"));
    Some(Session {
        session_id: Some(s("sessionId")).filter(|x| !x.is_empty())?,
        cli_id: s("cliSessionId"),
        title: s("title"),
        cwd,
        turn_open_at: v.get("turnOpenAt").and_then(Value::as_i64),
        last_edge: v.get("lastTurnEdgeAt").and_then(Value::as_i64),
    })
}

impl Watcher {
    /// Met à jour les fichiers d'état d'après les sessions Claude.
    pub fn sync(&mut self, state_dir: &Path) {
        let Some(root) = env_dir("APPDATA", &["Claude", "claude-code-sessions"]) else { return };
        // Claude fermé (ou planté) : un `turnOpenAt` resté dans le fichier ne signifie plus rien.
        let app_open = env_dir("APPDATA", &["Claude", "lockfile"]).map(|p| p.exists()).unwrap_or(false);
        self.read_sessions(&root);

        let open: Vec<Session> = self
            .sessions
            .values()
            .filter_map(|(_, s)| s.clone())
            .filter(|s| app_open && s.turn_open_at.is_some())
            .collect();

        let mut live = HashSet::new();
        for s in &open {
            let start = s.turn_open_at.unwrap_or_default();
            let id = format!("{PREFIX}{}-{start}", s.session_id.trim_start_matches("local_"));
            self.write_running(state_dir, &id, s, start);
            live.insert(id);
        }
        self.close_finished(state_dir, &live, app_open);
    }

    fn read_sessions(&mut self, root: &Path) {
        let mut seen = HashSet::new();
        let dirs = |p: &Path| fs::read_dir(p).into_iter().flatten().flatten().map(|e| e.path()).collect::<Vec<_>>();
        for account in dirs(root) {
            for org in dirs(&account) {
                for e in fs::read_dir(&org).into_iter().flatten().flatten() {
                    let name = e.file_name().to_string_lossy().into_owned();
                    if !name.starts_with("local_") || !name.ends_with(".json") {
                        continue;
                    }
                    let path = e.path();
                    let mtime = e.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
                    seen.insert(path.clone());
                    if self.sessions.get(&path).map(|c| c.0 != mtime).unwrap_or(true) {
                        // fichier en cours d'écriture : on réessaiera au prochain passage
                        let parsed = parse_session(&path);
                        if parsed.is_some() || serde_json::from_slice::<Value>(&fs::read(&path).unwrap_or_default()).is_ok() {
                            self.sessions.insert(path, (mtime, parsed));
                        }
                    }
                }
            }
        }
        self.sessions.retain(|k, _| seen.contains(k));
    }

    fn write_running(&mut self, state_dir: &Path, id: &str, s: &Session, start: i64) {
        let t = self.transcripts.entry(s.cli_id.clone()).or_default();
        t.update(&s.cli_id);

        let mut percent = Value::Null;
        let mut detail = t.activity.iter().rev().find(|a| a.0 >= start).map(|a| a.1.clone()).unwrap_or_else(|| "Réflexion…".into());
        // la liste d'étapes ne compte que si elle a bougé pendant cette réponse
        if t.plan_at >= start - 2000 && !t.steps.is_empty() {
            let total = t.steps.len();
            let done = t.steps.iter().filter(|x| x.1 == "completed").count();
            let current = t.steps.iter().position(|x| x.1 == "in_progress").unwrap_or(done.min(total - 1));
            detail = format!("Étape {}/{total} · {}", current + 1, t.steps[current].0);
            percent = json!((done * 100) as f64 / total as f64);
        }
        // connexion perdue : l'interface arrête le timer à `offlineSince`
        let offline = t.offline_since(start);
        if offline.is_some() {
            detail = match t.retry {
                (n, max) if n > 0 && max > 0 => format!("Connexion perdue · essai {n}/{max}"),
                _ => "Connexion perdue · nouvelle tentative…".into(),
            };
        }
        let waiting = t.waiting_since(start).filter(|_| offline.is_none());
        if waiting.is_some() {
            detail = "En attente de votre réponse".into();
        }
        let paused = t.paused_ms(start, offline.unwrap_or(i64::MAX));
        let tail: Vec<&String> = t.activity.iter().filter(|a| a.0 >= start).map(|a| &a.1).collect();
        let project = Path::new(&s.cwd).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        let name = if s.title.is_empty() { "Discussion Claude".to_string() } else { s.title.clone() };

        let path = state_dir.join(format!("{id}.json"));
        let old: Value = fs::read(&path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        let mut new = json!({
            "id": id, "source": "claude", "sessionId": s.session_id, "cliSessionId": s.cli_id,
            "name": name, "command": "", "cwd": s.cwd, "project": project,
            "status": "running", "percent": percent, "detail": detail, "tail": tail,
            "started": iso(start), "updated": old.get("updated").cloned().unwrap_or_default(),
        });
        if let Some(o) = offline {
            new["offlineSince"] = json!(iso(o));
        }
        if let Some(w) = waiting {
            new["waitingSince"] = json!(iso(w));
        }
        if paused > 0 {
            new["pausedMs"] = json!(paused);
            new["pauses"] = json!(t.pauses(start, None));
        }
        if let Some(d) = old.get("dismissed") {
            new["dismissed"] = d.clone();
        }
        // on n'écrit que s'il y a du nouveau
        if new != old {
            new["updated"] = json!(Local::now().to_rfc3339());
            write_json(&path, &new);
        }
    }

    /// Clôt les réponses suivies qui ne sont plus en cours (y compris après un redémarrage de l'app).
    fn close_finished(&mut self, state_dir: &Path, live: &HashSet<String>, app_open: bool) {
        for e in fs::read_dir(state_dir).into_iter().flatten().flatten() {
            let file = e.file_name().to_string_lossy().into_owned();
            let Some(id) = file.strip_suffix(".json").filter(|i| i.starts_with(PREFIX)) else { continue };
            if live.contains(id) {
                continue;
            }
            let path = e.path();
            let Some(mut v) = fs::read(&path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
            if v["status"] != "running" {
                continue;
            }
            let start = v["started"].as_str().and_then(|x| DateTime::parse_from_rfc3339(x).ok()).map(|d| d.timestamp_millis()).unwrap_or(0);
            let sid = v["sessionId"].as_str().unwrap_or_default().to_string();
            let edge = self.sessions.values().filter_map(|(_, s)| s.as_ref()).find(|s| s.session_id == sid).and_then(|s| s.last_edge);
            let end = edge.filter(|x| *x > start).unwrap_or_else(|| Local::now().timestamp_millis());
            let cli = v["cliSessionId"].as_str().unwrap_or_default().to_string();
            let t = self.transcripts.entry(cli.clone()).or_default();
            t.update(&cli);
            let failure = t.api_failure.as_ref().filter(|f| f.0 >= start).map(|f| f.1.clone());
            let status = if !app_open {
                "interrupted"
            } else if t.interrupted_at >= start {
                "stopped"
            } else if failure.is_some() || t.offline_since(start).is_some() {
                "interrupted"
            } else {
                "done"
            };
            let paused = t.paused_ms(start, end);
            if paused > 0 {
                v["pausedMs"] = json!(paused);
                v["pauses"] = json!(t.pauses(start, Some(end)));
            }
            if let Some(o) = v.as_object_mut() {
                o.remove("offlineSince");
                o.remove("waitingSince");
            }
            if let Some(f) = failure.filter(|_| status == "interrupted") {
                v["detail"] = json!(f);
            }
            v["status"] = json!(status);
            if status == "done" {
                v["percent"] = json!(100);
                v["detail"] = json!("Réponse terminée");
            }
            v["ended"] = json!(iso(end));
            v["updated"] = json!(iso(end));
            write_json(&path, &v);
        }
    }
}

fn write_json(path: &Path, v: &Value) {
    let tmp = path.with_extension("json.claude.tmp");
    if let Ok(data) = serde_json::to_vec_pretty(v) {
        if fs::write(&tmp, data).is_ok() {
            let _ = fs::rename(&tmp, path);
        }
    }
}

fn find_transcript(cli_id: &str) -> Option<PathBuf> {
    if cli_id.is_empty() || !cli_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return None;
    }
    let root = env_dir("USERPROFILE", &[".claude", "projects"])?;
    fs::read_dir(root).ok()?.flatten().map(|e| e.path().join(format!("{cli_id}.jsonl"))).find(|p| p.is_file())
}

impl Transcript {
    /// Début de la coupure en cours pendant la réponse commencée à `start`.
    fn offline_since(&self, start: i64) -> Option<i64> {
        self.outages.last().filter(|o| o.1.is_none() && o.0 >= start).map(|o| o.0)
    }

    /// Date de la question sans réponse posée pendant la réponse commencée à `start`.
    fn waiting_since(&self, start: i64) -> Option<i64> {
        self.waiting.as_ref().map(|w| w.1).filter(|at| *at >= start)
    }

    /// Temps hors connexion entre `start` et `until`.
    fn paused_ms(&self, start: i64, until: i64) -> i64 {
        self.outages.iter().filter(|o| o.0 >= start).map(|o| (o.1.unwrap_or(until).min(until) - o.0).max(0)).sum()
    }

    /// Coupures terminées depuis `start`, en [début, fin] ms ; celle en cours est close à `until`.
    fn pauses(&self, start: i64, until: Option<i64>) -> Vec<[i64; 2]> {
        self.outages.iter().filter(|o| o.0 >= start).filter_map(|o| Some([o.0, o.1.or(until)?.max(o.0)])).collect()
    }

    fn end_outage(&mut self, at: i64) {
        if let Some(o) = self.outages.last_mut().filter(|o| o.1.is_none()) {
            o.1 = Some(at);
        }
        self.retry = (0, 0);
    }

    /// Lit seulement les lignes ajoutées depuis le passage précédent.
    fn update(&mut self, cli_id: &str) {
        if self.path.is_none() {
            self.path = find_transcript(cli_id);
        }
        let Some(path) = &self.path else { return };
        let Ok(mut f) = fs::File::open(path) else { return };
        let len = f.metadata().map(|m| m.len()).unwrap_or(0);
        if len < self.offset {
            self.offset = 0;
        }
        if len == self.offset || f.seek(SeekFrom::Start(self.offset)).is_err() {
            return;
        }
        let mut buf = Vec::new();
        if f.read_to_end(&mut buf).is_err() {
            return;
        }
        // une dernière ligne incomplète sera relue la fois suivante
        let Some(end) = buf.iter().rposition(|b| *b == b'\n') else { return };
        self.offset += end as u64 + 1;
        for line in buf[..end].split(|b| *b == b'\n') {
            if let Ok(v) = serde_json::from_slice::<Value>(line) {
                self.apply(&v);
            }
        }
    }

    fn apply(&mut self, v: &Value) {
        if v["isSidechain"].as_bool() == Some(true) {
            return; // travail des sous-agents
        }
        let at = v["timestamp"].as_str().and_then(|x| DateTime::parse_from_rfc3339(x).ok()).map(|d| d.timestamp_millis()).unwrap_or(0);
        let content = &v["message"]["content"];
        let text = content.as_str().or_else(|| content[0]["text"].as_str()).unwrap_or_default();
        // nouvel essai après un échec réseau (les surcharges du serveur n'ont pas de `connection`)
        if v["type"] == "system" && v["subtype"] == "api_error" && v["error"]["connection"].is_object() {
            if self.outages.last().map(|o| o.1.is_some()).unwrap_or(true) {
                self.outages.push((at, None));
            }
            self.retry = (v["retryAttempt"].as_u64().unwrap_or(0), v["maxRetries"].as_u64().unwrap_or(0));
            return;
        }
        if v["type"] == "user" && text.starts_with("[Request interrupted") {
            self.interrupted_at = at;
        }
        // une nouvelle demande : la coupure de la réponse précédente est close
        if v["type"] == "user" && content[0]["type"] != "tool_result" {
            self.end_outage(at);
            self.waiting = None; // nouvelle demande ou interruption
        }
        // la réponse de l'utilisateur arrive comme résultat de l'appel
        if v["type"] == "user" {
            if let Some((id, _)) = &self.waiting {
                if content.as_array().into_iter().flatten().any(|c| c["tool_use_id"].as_str() == Some(id.as_str())) {
                    self.waiting = None;
                }
            }
        }
        if v["type"] != "assistant" {
            return;
        }
        if v["isApiErrorMessage"].as_bool() == Some(true) {
            self.api_failure = Some((at, text.chars().take(160).collect()));
            return;
        }
        // Claude répond : la connexion est revenue
        self.end_outage(at);
        self.api_failure = None;
        for c in content.as_array().into_iter().flatten().filter(|c| c["type"] == "tool_use") {
            let name = c["name"].as_str().unwrap_or_default();
            let input = &c["input"];
            if name == "AskUserQuestion" || name == "ExitPlanMode" {
                self.waiting = c["id"].as_str().map(|id| (id.to_string(), at));
            }
            if name.ends_with("update_plan") || name == "TodoWrite" {
                self.apply_plan(input, at);
            } else if name == "TaskCreate" {
                let label = input["subject"].as_str().unwrap_or("Étape").to_string();
                // nouvelle liste quand la précédente est entièrement terminée
                if self.steps.iter().all(|s| s.1 == "completed") {
                    self.steps.clear();
                }
                self.steps.push((label, "pending".into()));
                self.plan_at = at;
            } else if name == "TaskUpdate" {
                let n = input["taskId"].as_str().and_then(|x| x.parse::<usize>().ok()).unwrap_or(0);
                if let (Some(step), Some(st)) = (self.steps.get_mut(n.wrapping_sub(1)), input["status"].as_str()) {
                    step.1 = st.to_string();
                    self.plan_at = at;
                }
            } else {
                let label = input["description"].as_str().filter(|d| !d.is_empty()).map(String::from).unwrap_or_else(|| {
                    let short = name.rsplit("__").next().unwrap_or(name);
                    match input["file_path"].as_str().and_then(|p| Path::new(p).file_name()) {
                        Some(f) => format!("{short} · {}", f.to_string_lossy()),
                        None => short.to_string(),
                    }
                });
                self.activity.push_back((at, label));
                while self.activity.len() > 8 {
                    self.activity.pop_front();
                }
            }
        }
    }

    fn apply_plan(&mut self, input: &Value, at: i64) {
        if let Some(items) = input["items"].as_array().or_else(|| input["todos"].as_array()) {
            self.steps = items
                .iter()
                .map(|i| (i["content"].as_str().unwrap_or("Étape").to_string(), i["status"].as_str().unwrap_or("pending").to_string()))
                .collect();
        }
        if input["advance"].as_bool() == Some(true) {
            if let Some(i) = self.steps.iter().position(|s| s.1 == "in_progress") {
                self.steps[i].1 = "completed".into();
            }
            if let Some(s) = self.steps.iter_mut().find(|s| s.1 == "pending") {
                s.1 = "in_progress".into();
            }
        }
        // numéros d'étape à partir de 1
        for n in input["done"].as_array().into_iter().flatten().filter_map(Value::as_u64) {
            if let Some(s) = self.steps.get_mut((n as usize).wrapping_sub(1)) {
                s.1 = "completed".into();
            }
        }
        if let Some(n) = input["start"].as_u64() {
            if let Some(s) = self.steps.get_mut((n as usize).wrapping_sub(1)) {
                s.1 = "in_progress".into();
            }
        }
        self.plan_at = at;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn line(secs: u32, mut v: Value) -> Value {
        v["timestamp"] = json!(format!("2026-01-01T10:00:{secs:02}Z"));
        v
    }

    #[test]
    fn coupure_puis_reprise() {
        let start = DateTime::parse_from_rfc3339("2026-01-01T10:00:00Z").unwrap().timestamp_millis();
        let err = json!({"type": "system", "subtype": "api_error", "retryAttempt": 2, "maxRetries": 10,
            "error": {"connection": {"code": "ENOTFOUND"}}});
        let ok = json!({"type": "assistant", "message": {"content": [{"type": "text", "text": "ok"}]}});
        let mut t = Transcript::default();
        t.apply(&line(5, err.clone()));
        t.apply(&line(9, err.clone()));
        assert_eq!(t.offline_since(start), Some(start + 5_000));
        assert_eq!(t.retry, (2, 10));
        t.apply(&line(20, ok));
        assert_eq!(t.offline_since(start), None);
        assert_eq!(t.paused_ms(start, start + 60_000), 15_000);
        assert_eq!(t.pauses(start, None), vec![[start + 5_000, start + 20_000]]);
        // nouvelle coupure, jamais rétablie
        t.apply(&line(30, err));
        t.apply(&line(40, json!({"type": "assistant", "isApiErrorMessage": true,
            "message": {"content": [{"type": "text", "text": "API Error: ENOTFOUND"}]}})));
        assert_eq!(t.offline_since(start), Some(start + 30_000));
        assert_eq!(t.paused_ms(start, start + 40_000), 25_000);
        assert!(t.api_failure.is_some());
    }

    #[test]
    fn question_puis_reponse() {
        let mut t = Transcript::default();
        let ask = json!({"type": "assistant", "message": {"content": [{"type": "tool_use", "id": "q1", "name": "AskUserQuestion", "input": {}}]}});
        let other = json!({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "autre"}]}});
        let answer = json!({"type": "user", "message": {"content": [{"type": "tool_result", "tool_use_id": "q1"}]}});
        t.apply(&line(5, ask));
        t.apply(&line(6, other));
        assert!(t.waiting_since(0).is_some());
        t.apply(&line(30, answer));
        assert!(t.waiting_since(0).is_none());
    }

    #[test]
    fn surcharge_du_serveur_ignoree() {
        let mut t = Transcript::default();
        t.apply(&line(5, json!({"type": "system", "subtype": "api_error", "error": {"status": 529, "connection": null}})));
        assert_eq!(t.offline_since(0), None);
    }
}
