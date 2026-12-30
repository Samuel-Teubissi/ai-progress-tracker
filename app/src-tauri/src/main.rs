//! AI Progress Tracker — application de la zone de notification.
//! Lit les fichiers d'état écrits par Track-Run.ps1 (state\<id>.json + <id>.log),
//! affiche le flyout, arrête/relance les tâches, notifie et gère l'historique.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod claude;
mod icon;

use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime};
use tauri::menu::{CheckMenuItem, CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WindowEvent, Wry};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const DEFAULT_HOME: &str = r"D:\CODING PROJECTS\DevTools Project\Progress Tracker";
const LOG_MAX_LINES: usize = 5000;

// ---------------------------------------------------------------- modèle

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
struct Task {
    #[serde(default)]
    id: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    command: String,
    #[serde(default)]
    pid: Option<u32>,
    #[serde(default)]
    cwd: Option<String>,
    #[serde(default)]
    project: Option<String>,
    #[serde(default)]
    log: Option<String>,
    #[serde(default)]
    total_lines: Option<i64>,
    #[serde(default)]
    status: String,
    #[serde(default)]
    percent: Option<f64>,
    #[serde(default)]
    detail: Option<String>,
    #[serde(default)]
    lines: Option<u64>,
    #[serde(default)]
    started: Option<String>,
    #[serde(default)]
    updated: Option<String>,
    #[serde(default)]
    ended: Option<String>,
    #[serde(default)]
    elapsed: Option<f64>,
    #[serde(default)]
    eta: Option<f64>,
    #[serde(default)]
    exit_code: Option<i64>,
    #[serde(default, deserialize_with = "lenient_vec")]
    tail: Vec<String>,
    #[serde(default)]
    dismissed: Option<bool>,
    #[serde(flatten)]
    extra: Map<String, Value>,
}

/// `tail` peut être absent, null, une chaîne seule ou un tableau selon la version de PowerShell.
fn lenient_vec<'de, D: serde::Deserializer<'de>>(d: D) -> Result<Vec<String>, D::Error> {
    Ok(match Value::deserialize(d)? {
        Value::Array(a) => a.into_iter().map(|v| v.as_str().map(String::from).unwrap_or_else(|| v.to_string())).collect(),
        Value::String(s) => vec![s],
        _ => vec![],
    })
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct TaskView {
    #[serde(flatten)]
    t: Task,
    started_ms: Option<i64>,
    updated_ms: Option<i64>,
    ended_ms: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
struct Settings {
    launch_at_startup: bool,
    theme: String,         // system | light | dark
    notifications: String, // all | failures | none
    retention_days: u32,   // 0 = sans limite
    shortcut: String,      // raccourci global d'ouverture, ex. « Ctrl+Alt+P » (vide = aucun)
    welcomed: bool,
    show_toolbar: bool, // barre de recherche / tri sous les onglets
    view_mode: String,  // normal | compact | simple
    language: String,   // system | fr | en
    min_duration_secs: u32, // tâches plus courtes masquées ; 0 = tout afficher
}

impl Default for Settings {
    fn default() -> Self {
        Settings { launch_at_startup: true, theme: "system".into(), notifications: "all".into(), retention_days: 30, shortcut: "Ctrl+Alt+P".into(), welcomed: false, show_toolbar: true, view_mode: "normal".into(), language: "system".into(), min_duration_secs: 0 }
    }
}

struct Entry {
    mtime: SystemTime,
    task: Task,
}

#[derive(Default)]
struct Inner {
    cache: HashMap<String, Entry>,
    snapshot: Vec<TaskView>,
    prev_status: HashMap<String, String>,
    offline: HashSet<String>,
    waiting: HashSet<String>,
    initialized: bool,
    stopping: HashSet<String>,
    last_seen_ms: i64,
    last_blur_hide: Option<Instant>,
    last_anchor: Option<(f64, f64)>,
    tray_key: String,
    blink_off: bool,
    last_purge: Option<Instant>,
}

struct AppState {
    home: PathBuf,
    settings: Mutex<Settings>,
    inner: Mutex<Inner>,
    autostart_item: Mutex<Option<CheckMenuItem<Wry>>>,
    claude: Mutex<claude::Watcher>,
}

impl AppState {
    fn state_dir(&self) -> PathBuf {
        self.home.join("state")
    }
    fn settings_path(&self) -> PathBuf {
        self.home.join("settings.json")
    }
}

// ---------------------------------------------------------------- utilitaires

fn find_home() -> PathBuf {
    if let Ok(h) = std::env::var("PT_HOME") {
        let p = PathBuf::from(h);
        if p.join("Track-Run.ps1").exists() {
            return p;
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        for a in exe.ancestors() {
            if a.join("Track-Run.ps1").exists() {
                return a.to_path_buf();
            }
        }
    }
    // Installation standard (install.ps1) puis ancien emplacement de développement.
    if let Ok(l) = std::env::var("LOCALAPPDATA") {
        let p = PathBuf::from(l).join("ProgressTracker");
        if p.join("Track-Run.ps1").exists() {
            return p;
        }
    }
    PathBuf::from(DEFAULT_HOME)
}

/// Indique aux autres outils (Barthélemy) où lire les tâches suivies. Hors d'%APPDATA% : un
/// programme lancé par l'application Claude empaquetée y verrait une copie privée.
fn publish_location(home: &Path) {
    let Some(user) = std::env::var_os("USERPROFILE") else { return };
    let dir = PathBuf::from(user).join(".progress-tracker");
    let data = serde_json::json!({ "stateDir": home.join("state"), "version": env!("CARGO_PKG_VERSION") });
    let _ = fs::create_dir_all(&dir).and_then(|_| fs::write(dir.join("location.json"), data.to_string()));
}

fn parse_ms(s: &Option<String>) -> Option<i64> {
    s.as_deref().and_then(|v| chrono::DateTime::parse_from_rfc3339(v).ok()).map(|d| d.timestamp_millis())
}
fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}
fn now_iso() -> String {
    chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, false)
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() < 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn read_task(path: &Path) -> Option<Task> {
    let bytes = fs::read(path).ok()?;
    let b = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF][..]).unwrap_or(&bytes);
    let mut t: Task = serde_json::from_slice(b).ok()?;
    if t.id.is_empty() {
        t.id = path.file_stem()?.to_string_lossy().into_owned();
    }
    Some(t)
}

fn write_task(path: &Path, t: &Task) -> Result<(), String> {
    let tmp = path.with_extension("json.app.tmp");
    let data = serde_json::to_vec_pretty(t).map_err(|e| e.to_string())?;
    fs::write(&tmp, data).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// Le processus `pid` existe-t-il encore, et est-ce bien celui de la tâche (pas un PID réutilisé) ?
fn proc_alive(pid: u32, started_ms: Option<i64>) -> bool {
    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME};
    use windows_sys::Win32::System::Threading::{GetExitCodeProcess, GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h.is_null() {
            return false;
        }
        let mut code: u32 = 0;
        let mut alive = GetExitCodeProcess(h, &mut code) != 0 && code == 259; // STILL_ACTIVE
        if alive {
            if let Some(st) = started_ms {
                let mut c: FILETIME = std::mem::zeroed();
                let (mut e, mut k, mut u) = (c, c, c);
                if GetProcessTimes(h, &mut c, &mut e, &mut k, &mut u) != 0 {
                    let ft = ((c.dwHighDateTime as u64) << 32) | c.dwLowDateTime as u64;
                    let created = (ft / 10_000) as i64 - 11_644_473_600_000;
                    if created > st + 5_000 {
                        alive = false; // PID recyclé par un autre programme
                    }
                }
            }
        }
        CloseHandle(h);
        alive
    }
}

/// Déclare l'identité de notification (AUMID) de l'app auprès de Windows : sans elle, les toasts
/// d'une application non installée par un installateur sont ignorés sans erreur.
fn register_notification_identity(app: &AppHandle) {
    use winreg::enums::HKEY_CURRENT_USER;
    let id = app.config().identifier.clone();
    if let Ok((key, _)) = winreg::RegKey::predef(HKEY_CURRENT_USER).create_subkey(format!(r"Software\Classes\AppUserModelId\{id}")) {
        let _ = key.set_value("DisplayName", &"AI Progress Tracker");
    }
}

/// Langue effective de l’app : réglage « fr » / « en », ou langue d’affichage de Windows si « system ».
fn is_en(s: &Settings) -> bool {
    match s.language.as_str() {
        "fr" => false,
        "en" => true,
        _ => {
            use winreg::enums::HKEY_CURRENT_USER;
            let name: String = winreg::RegKey::predef(HKEY_CURRENT_USER)
                .open_subkey(r"Control Panel\International")
                .and_then(|k| k.get_value("LocaleName"))
                .unwrap_or_default();
            !name.to_lowercase().starts_with("fr")
        }
    }
}

/// Menu du clic droit sur l’icône (reconstruit quand la langue change).
fn build_menu(app: &AppHandle, s: &Settings) -> tauri::Result<tauri::menu::Menu<Wry>> {
    let en = is_en(s);
    let t = |fr: &'static str, e: &'static str| if en { e } else { fr };
    let open_i = MenuItemBuilder::with_id("open", t("Ouvrir AI Progress Tracker", "Open AI Progress Tracker")).build(app)?;
    let clear_i = MenuItemBuilder::with_id("dismiss", t("Effacer les terminées", "Clear finished")).build(app)?;
    let auto_i = CheckMenuItemBuilder::with_id("autostart", t("Lancer avec Windows", "Launch with Windows")).checked(s.launch_at_startup).build(app)?;
    let quit_i = MenuItemBuilder::with_id("quit", t("Quitter", "Quit")).build(app)?;
    let menu = MenuBuilder::new(app).items(&[&open_i, &clear_i, &auto_i]).separator().item(&quit_i).build()?;
    *app.state::<AppState>().autostart_item.lock().unwrap() = Some(auto_i.clone());
    Ok(menu)
}

fn taskbar_is_light() -> bool {
    use winreg::enums::HKEY_CURRENT_USER;
    winreg::RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
        .and_then(|k| k.get_value::<u32, _>("SystemUsesLightTheme"))
        .map(|v| v == 1)
        .unwrap_or(false)
}

fn tray_px() -> u32 {
    let dpi = unsafe { windows_sys::Win32::UI::HiDpi::GetDpiForSystem() };
    let dpi = if dpi == 0 { 96 } else { dpi };
    ((16 * dpi + 48) / 96).max(16)
}

fn fmt_dur(secs: i64) -> String {
    let s = secs.max(0);
    if s < 60 {
        format!("{s} s")
    } else if s < 3600 {
        format!("{} min {:02} s", s / 60, s % 60)
    } else {
        format!("{} h {:02} min", s / 3600, s % 3600 / 60)
    }
}

fn load_settings(path: &Path) -> Settings {
    fs::read(path).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn save_settings(st: &AppState, s: &Settings) -> Result<(), String> {
    let data = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
    fs::write(st.settings_path(), data).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------- lecture des tâches

/// La tâche dure-t-elle assez pour être affichée ? Les échecs et interruptions le sont toujours.
fn long_enough(v: &TaskView, min_secs: u32) -> bool {
    if min_secs == 0 || v.t.status == "failed" || v.t.status == "interrupted" {
        return true;
    }
    let Some(start) = v.started_ms else { return true };
    let end = if v.t.status == "running" { Some(now_ms()) } else { v.ended_ms.or(v.updated_ms) };
    end.map(|e| e - start >= min_secs as i64 * 1000).unwrap_or(true)
}

/// Tâches de l'instantané que l'utilisateur voit, d'après la durée minimale choisie.
fn shown_tasks(st: &AppState) -> Vec<TaskView> {
    let min = st.settings.lock().unwrap().min_duration_secs;
    let mut views = st.inner.lock().unwrap().snapshot.clone();
    views.retain(|v| long_enough(v, min));
    views
}

fn scan(st: &AppState) -> Vec<TaskView> {
    let dir = st.state_dir();
    st.claude.lock().unwrap().sync(&dir);
    let mut inner = st.inner.lock().unwrap();
    let mut seen = HashSet::new();
    if let Ok(rd) = fs::read_dir(&dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|x| x.to_str()) != Some("json") {
                continue;
            }
            let Some(id) = p.file_stem().map(|s| s.to_string_lossy().into_owned()) else { continue };
            seen.insert(id.clone());
            let mtime = e.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH);
            let fresh = inner.cache.get(&id).map(|en| en.mtime != mtime).unwrap_or(true);
            if fresh {
                // fichier en cours de remplacement : on garde la version précédente
                if let Some(t) = read_task(&p) {
                    inner.cache.insert(id, Entry { mtime, task: t });
                }
            }
        }
    }
    inner.cache.retain(|k, _| seen.contains(k));
    let stopping = inner.stopping.clone();
    let mut views: Vec<TaskView> = inner
        .cache
        .values()
        .map(|en| {
            let mut t = en.task.clone();
            let started_ms = parse_ms(&t.started);
            // les réponses Claude n'ont pas de processus propre : leur état vient de claude.rs
            if t.status == "running" && !t.id.starts_with(claude::PREFIX) {
                if stopping.contains(&t.id) {
                    t.status = "stopped".into();
                } else if !t.pid.map(|p| proc_alive(p, started_ms)).unwrap_or(false) {
                    t.status = "interrupted".into();
                }
            }
            TaskView { started_ms, updated_ms: parse_ms(&t.updated), ended_ms: parse_ms(&t.ended), t }
        })
        .collect();
    views.sort_by(|a, b| b.started_ms.cmp(&a.started_ms));
    views
}

fn refresh(app: &AppHandle) -> Vec<TaskView> {
    let st = app.state::<AppState>();
    let views = scan(&st);
    let settings = st.settings.lock().unwrap().clone();
    let mut finished = vec![];
    let mut lost = vec![];
    let mut asking = vec![];
    {
        let mut inner = st.inner.lock().unwrap();
        if inner.initialized {
            for v in &views {
                if inner.prev_status.get(&v.t.id).map(|s| s == "running").unwrap_or(false)
                    && v.t.status != "running"
                    && v.t.status != "stopped"
                {
                    finished.push(v.clone());
                }
            }
        }
        let offline: HashSet<String> = views.iter().filter(|v| is_offline(v)).map(|v| v.t.id.clone()).collect();
        if inner.initialized {
            lost.extend(views.iter().filter(|v| offline.contains(&v.t.id) && !inner.offline.contains(&v.t.id)).cloned());
        }
        inner.offline = offline;
        // clé = tâche + date de la question : une nouvelle question notifie de nouveau
        let waiting: HashSet<String> = views.iter().filter_map(waiting_key).collect();
        if inner.initialized {
            asking.extend(views.iter().filter(|v| waiting_key(v).is_some_and(|k| !inner.waiting.contains(&k))).cloned());
        }
        inner.waiting = waiting;
        inner.prev_status = views.iter().map(|v| (v.t.id.clone(), v.t.status.clone())).collect();
        inner.initialized = true;
        inner.snapshot = views.clone();
    }
    for v in finished.iter().filter(|v| long_enough(v, settings.min_duration_secs)) {
        notify(app, &settings, v);
    }
    if settings.notifications != "none" {
        for v in &lost {
            let title = if is_en(&settings) { "Connection lost" } else { "Connexion perdue" };
            let _ = toast(app, title, &v.t.name, session_of(&v.t));
        }
        for v in &asking {
            let title = if is_en(&settings) { "Claude is waiting for your answer" } else { "Claude attend votre réponse" };
            let _ = toast(app, title, &v.t.name, session_of(&v.t));
        }
    }
    update_tray(app, &views);
    views
}

/// Réponse Claude en attente du retour de la connexion (voir claude.rs).
fn is_offline(v: &TaskView) -> bool {
    v.t.status == "running" && v.t.extra.contains_key("offlineSince")
}

fn waiting_key(v: &TaskView) -> Option<String> {
    let since = v.t.extra.get("waitingSince").and_then(Value::as_str).filter(|_| v.t.status == "running")?;
    Some(format!("{}|{since}", v.t.id))
}

fn notify(app: &AppHandle, s: &Settings, v: &TaskView) {
    if s.notifications == "none" || (s.notifications == "failures" && v.t.status == "done") {
        return;
    }
    let secs = match (v.started_ms, v.ended_ms.or(v.updated_ms)) {
        (Some(a), Some(b)) => (b - a - v.t.extra.get("pausedMs").and_then(Value::as_i64).unwrap_or(0)) / 1000,
        _ => v.t.elapsed.unwrap_or(0.0) as i64,
    };
    let en = is_en(s);
    let (title, body) = match v.t.status.as_str() {
        "done" => ((if en { "Task finished" } else { "Tâche terminée" }).to_string(), format!("{} · {}", v.t.name, fmt_dur(secs))),
        "failed" => (
            format!("{} · code {}", if en { "Failed" } else { "Échec" }, v.t.exit_code.map(|c| c.to_string()).unwrap_or_else(|| "?".into())),
            v.t.name.clone(),
        ),
        _ if v.t.id.starts_with(claude::PREFIX) => (
            (if en { "Reply interrupted" } else { "Réponse interrompue" }).to_string(),
            format!("{} — {}", v.t.name, v.t.detail.as_deref().unwrap_or_default()),
        ),
        _ => (
            (if en { "Task interrupted" } else { "Tâche interrompue" }).to_string(),
            if en { format!("{} — the process stopped without reporting back.", v.t.name) } else { format!("{} — le processus s’est arrêté sans rendre compte.", v.t.name) },
        ),
    };
    let _ = toast(app, &title, &body, session_of(&v.t));
}

/// Affiche un toast Windows (API native WinRT) avec l'identité de l'app et remonte l'erreur éventuelle.
/// Avec `session`, un clic sur la notification ouvre la discussion dans Claude.
fn toast(app: &AppHandle, title: &str, body: &str, session: Option<&str>) -> Result<(), String> {
    register_notification_identity(app);
    let mut t = tauri_winrt_notification::Toast::new(&app.config().identifier).title(title).text1(body);
    if let Some(session) = session.map(String::from) {
        t = t.on_activated(move |_| {
            let _ = launch_session(&session);
            Ok(())
        });
    }
    t.show().map_err(|e| e.to_string())
}

fn update_tray(app: &AppHandle, views: &[TaskView]) {
    let st = app.state::<AppState>();
    let now = now_ms();
    let min = st.settings.lock().unwrap().min_duration_secs;
    let views: Vec<&TaskView> = views.iter().filter(|v| long_enough(v, min)).collect();
    let mut inner = st.inner.lock().unwrap();
    let running = views.iter().filter(|v| v.t.status == "running").count();
    let problem = views.iter().any(|v| {
        !v.t.dismissed.unwrap_or(false)
            && (v.t.status == "failed" || v.t.status == "interrupted")
            && v.ended_ms.or(v.updated_ms).unwrap_or(0) > inner.last_seen_ms
    });
    let recent_ok = views.iter().any(|v| v.t.status == "done" && now - v.ended_ms.unwrap_or(0) < 10_000);
    let state = if problem {
        icon::TrayState::Err
    } else if running > 0 {
        icon::TrayState::Run
    } else if recent_ok {
        icon::TrayState::Ok
    } else {
        icon::TrayState::Idle
    };
    // clignotement : la pastille « En cours » s'éteint une phase sur deux
    let draw = if state == icon::TrayState::Run && inner.blink_off { icon::TrayState::RunOff } else { state };
    let light = taskbar_is_light();
    let size = tray_px();
    let key = format!("{draw:?}|{light}|{size}|{running}");
    if key == inner.tray_key {
        return;
    }
    inner.tray_key = key;
    drop(inner);
    if let Some(tray) = app.tray_by_id("main") {
        let img = tauri::image::Image::new_owned(icon::render(draw, light, size), size, size);
        let _ = tray.set_icon(Some(img));
        let en = is_en(&app.state::<AppState>().settings.lock().unwrap());
        let tip = match (state, running) {
            (icon::TrayState::Err, _) => if en { "AI Progress Tracker — a task failed".to_string() } else { "AI Progress Tracker — une tâche a échoué".to_string() },
            (_, 0) => if en { "AI Progress Tracker — no active tasks".to_string() } else { "AI Progress Tracker — aucune tâche active".to_string() },
            (_, 1) => if en { "AI Progress Tracker — 1 task running".to_string() } else { "AI Progress Tracker — 1 tâche en cours".to_string() },
            (_, n) => if en { format!("AI Progress Tracker — {n} tasks running") } else { format!("AI Progress Tracker — {n} tâches en cours") },
        };
        let _ = tray.set_tooltip(Some(tip));
    }
}

fn purge(app: &AppHandle) -> usize {
    let st = app.state::<AppState>();
    let days = st.settings.lock().unwrap().retention_days;
    if days == 0 {
        return 0;
    }
    let cutoff = now_ms() - days as i64 * 86_400_000;
    let snapshot = st.inner.lock().unwrap().snapshot.clone();
    let mut n = 0;
    for v in snapshot.iter().filter(|v| v.t.status != "running") {
        if v.ended_ms.or(v.updated_ms).or(v.started_ms).unwrap_or(i64::MAX) < cutoff {
            delete_task_files(&st, &v.t);
            n += 1;
        }
    }
    n
}

fn delete_task_files(st: &AppState, t: &Task) {
    if !valid_id(&t.id) {
        return;
    }
    let dir = st.state_dir();
    let _ = fs::remove_file(dir.join(format!("{}.json", t.id)));
    let _ = fs::remove_file(dir.join(format!("{}.log", t.id)));
}

// ---------------------------------------------------------------- flyout

fn show_flyout(app: &AppHandle, anchor: Option<(f64, f64)>) {
    let Some(w) = app.get_webview_window("main") else { return };
    let st = app.state::<AppState>();
    let anchor = {
        let mut inner = st.inner.lock().unwrap();
        if anchor.is_some() {
            inner.last_anchor = anchor;
        }
        inner.last_seen_ms = now_ms();
        inner.tray_key.clear();
        inner.last_anchor
    };
    let monitor = anchor
        .and_then(|(x, y)| app.monitor_from_point(x, y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    if let (Some(m), Ok(size)) = (monitor, w.outer_size()) {
        let wa = m.work_area();
        let margin = (12.0 * m.scale_factor()) as i32;
        let (ww, wh) = (size.width as i32, size.height as i32);
        let (left, top) = (wa.position.x, wa.position.y);
        let (right, bottom) = (left + wa.size.width as i32, top + wa.size.height as i32);
        let (ax, ay) = anchor.map(|(x, y)| (x as i32, y as i32)).unwrap_or((right, bottom));
        let x = (ax - ww / 2).clamp(left + margin, (right - ww - margin).max(left + margin));
        let y = if ay > (top + bottom) / 2 { bottom - wh - margin } else { top + margin };
        let _ = w.set_position(PhysicalPosition::new(x, y));
    }
    let _ = w.show();
    let _ = w.unminimize();
    let _ = w.set_focus();
    let _ = app.emit("flyout-shown", ());
    let app2 = app.clone();
    std::thread::spawn(move || {
        refresh(&app2);
    });
}

fn hide_flyout(app: &AppHandle, from_blur: bool) {
    let Some(w) = app.get_webview_window("main") else { return };
    if !w.is_visible().unwrap_or(false) {
        return;
    }
    let _ = w.hide();
    let st = app.state::<AppState>();
    let mut inner = st.inner.lock().unwrap();
    if from_blur {
        inner.last_blur_hide = Some(Instant::now());
    }
    inner.last_seen_ms = now_ms();
    inner.tray_key.clear();
}

fn toggle_flyout(app: &AppHandle, anchor: Option<(f64, f64)>) {
    let visible = app.get_webview_window("main").and_then(|w| w.is_visible().ok()).unwrap_or(false);
    if visible {
        hide_flyout(app, false);
        return;
    }
    // le clic sur l'icône a d'abord fait perdre le focus au flyout : ce clic voulait le fermer
    let recent = app.state::<AppState>().inner.lock().unwrap().last_blur_hide.map(|t| t.elapsed() < Duration::from_millis(350)).unwrap_or(false);
    if !recent {
        show_flyout(app, anchor);
    }
}

fn apply_autostart(app: &AppHandle, on: bool) {
    let al = app.autolaunch();
    let _ = if on { al.enable() } else { al.disable() };
    if let Some(item) = app.state::<AppState>().autostart_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(on);
    }
}

/// Enregistre le raccourci global d'ouverture (remplace l'ancien). Chaîne vide : aucun raccourci.
fn apply_shortcut(app: &AppHandle, new: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    let new = new.trim();
    if new.is_empty() {
        return Ok(());
    }
    gs.register(new).map_err(|e| format!("Raccourci « {new} » indisponible ({e}). Il est peut-être déjà utilisé par Windows ou un autre programme."))
}

// ---------------------------------------------------------------- commandes

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppInfo {
    version: String,
    home: String,
    state_dir: String,
}

#[tauri::command]
fn app_info(app: AppHandle) -> AppInfo {
    let st = app.state::<AppState>();
    AppInfo {
        version: app.package_info().version.to_string(),
        home: st.home.display().to_string(),
        state_dir: st.state_dir().display().to_string(),
    }
}

#[tauri::command]
fn list_tasks(app: AppHandle) -> Vec<TaskView> {
    shown_tasks(&app.state::<AppState>())
}

#[derive(Serialize)]
struct LogOut {
    first: usize,
    total: usize,
    lines: Vec<String>,
}

#[tauri::command]
async fn get_log(app: AppHandle, id: String) -> Result<LogOut, String> {
    if !valid_id(&id) {
        return Err("Identifiant invalide".into());
    }
    let st = app.state::<AppState>();
    let dir = st.state_dir();
    let task = read_task(&dir.join(format!("{id}.json"))).ok_or("Tâche introuvable")?;
    let log_name = task.log.clone().unwrap_or_else(|| format!("{id}.log"));
    let log_path = dir.join(Path::new(&log_name).file_name().ok_or("Journal invalide")?);
    let all: Vec<String> = match fs::read(&log_path) {
        Ok(b) => {
            let b = b.strip_prefix(&[0xEF, 0xBB, 0xBF][..]).unwrap_or(&b).to_vec();
            String::from_utf8_lossy(&b).lines().map(String::from).collect()
        }
        Err(_) => task.tail.clone(),
    };
    let total = all.len();
    let skip = total.saturating_sub(LOG_MAX_LINES);
    Ok(LogOut { first: skip + 1, total, lines: all.into_iter().skip(skip).collect() })
}

/// Identifiants des tâches dont le journal (sortie console) contient le texte cherché.
#[tauri::command]
async fn search_logs(app: AppHandle, query: String) -> Vec<String> {
    let q = query.trim().to_lowercase();
    if q.len() < 2 {
        return vec![];
    }
    let dir = app.state::<AppState>().state_dir();
    let mut hits = vec![];
    let Ok(rd) = fs::read_dir(&dir) else { return hits };
    for e in rd.flatten() {
        let p = e.path();
        if p.extension().and_then(|x| x.to_str()) != Some("json") {
            continue;
        }
        let Some(task) = read_task(&p) else { continue };
        let Some(id) = p.file_stem().and_then(|x| x.to_str()).map(String::from) else { continue };
        let log_name = task.log.clone().unwrap_or_else(|| format!("{id}.log"));
        let Some(name) = Path::new(&log_name).file_name() else { continue };
        if let Ok(b) = fs::read(dir.join(name)) {
            if String::from_utf8_lossy(&b).to_lowercase().contains(&q) {
                hits.push(id);
            }
        }
    }
    hits
}

/// Envoie une notification de test (affiche l'erreur éventuelle de Windows).
#[tauri::command]
async fn test_notification(app: AppHandle) -> Result<(), String> {
    let en = is_en(&app.state::<AppState>().settings.lock().unwrap());
    if en {
        toast(&app, "Test notification", "AI Progress Tracker can notify you when a task finishes or fails.", None)
    } else {
        toast(&app, "Notification de test", "AI Progress Tracker peut vous prévenir quand une tâche se termine ou échoue.", None)
    }
}

#[tauri::command]
async fn stop_task(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("Identifiant invalide".into());
    }
    let st = app.state::<AppState>();
    let path = st.state_dir().join(format!("{id}.json"));
    let t = read_task(&path).ok_or("Tâche introuvable")?;
    if t.status != "running" {
        return Err("La tâche n’est plus en cours.".into());
    }
    st.inner.lock().unwrap().stopping.insert(id.clone());
    let result = (|| {
        if let Some(pid) = t.pid {
            if proc_alive(pid, parse_ms(&t.started)) {
                // /T : tout l'arbre (gradle, java, node…) ; /F : sans attendre
                let out = Command::new("taskkill")
                    .args(["/PID", &pid.to_string(), "/T", "/F"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output()
                    .map_err(|e| e.to_string())?;
                std::thread::sleep(Duration::from_millis(150));
                if proc_alive(pid, parse_ms(&t.started)) {
                    return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
                }
            }
        }
        let mut t = read_task(&path).ok_or("Tâche introuvable")?;
        if t.status == "running" {
            t.status = "stopped".into();
            t.ended = Some(now_iso());
            t.updated = Some(now_iso());
            t.eta = None;
            write_task(&path, &t)?;
        }
        Ok(())
    })();
    st.inner.lock().unwrap().stopping.remove(&id);
    refresh(&app);
    result
}

/// Chaîne PowerShell entre apostrophes : toutes les variantes d'apostrophe sont doublées.
fn ps_quote(s: &str) -> String {
    let mut o = String::from("'");
    for c in s.chars() {
        if matches!(c, '\'' | '\u{2018}' | '\u{2019}' | '\u{201A}' | '\u{201B}') {
            o.push(c);
        }
        o.push(c);
    }
    o.push('\'');
    o
}

#[tauri::command]
async fn rerun_task(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("Identifiant invalide".into());
    }
    let st = app.state::<AppState>();
    let t = read_task(&st.state_dir().join(format!("{id}.json"))).ok_or("Tâche introuvable")?;
    if t.command.trim().is_empty() {
        return Err("Commande inconnue".into());
    }
    let cwd = t.cwd.clone().filter(|c| Path::new(c).is_dir()).unwrap_or_else(|| st.home.display().to_string());
    let mut script = format!(
        "& {} -Name {} -Command {} -Cwd {}",
        ps_quote(&st.home.join("Track-Run.ps1").display().to_string()),
        ps_quote(&t.name),
        ps_quote(&t.command),
        ps_quote(&cwd)
    );
    if let Some(p) = t.project.as_deref().filter(|p| !p.is_empty()) {
        script += &format!(" -Project {}", ps_quote(p));
    }
    if let Some(n) = t.total_lines.filter(|n| *n > 0) {
        script += &format!(" -TotalLines {n}");
    }
    let utf16: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    let enc = base64::engine::general_purpose::STANDARD.encode(utf16);
    let spawn = |exe: &str| {
        Command::new(exe)
            .args(["-NoProfile", "-NoLogo", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", &enc])
            .current_dir(&cwd)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
    };
    spawn("pwsh.exe").or_else(|_| spawn("powershell.exe")).map_err(|e| format!("PowerShell introuvable : {e}"))?;
    Ok(())
}

#[tauri::command]
async fn dismiss_finished(app: AppHandle) -> Result<usize, String> {
    let st = app.state::<AppState>();
    let snapshot = shown_tasks(&st);
    let dir = st.state_dir();
    let mut n = 0;
    for v in snapshot.iter().filter(|v| v.t.status != "running" && !v.t.dismissed.unwrap_or(false)) {
        if !valid_id(&v.t.id) {
            continue;
        }
        let path = dir.join(format!("{}.json", v.t.id));
        if let Some(mut t) = read_task(&path) {
            t.dismissed = Some(true);
            if write_task(&path, &t).is_ok() {
                n += 1;
            }
        }
    }
    refresh(&app);
    Ok(n)
}

#[tauri::command]
async fn clear_history(app: AppHandle) -> Result<usize, String> {
    let st = app.state::<AppState>();
    let snapshot = shown_tasks(&st);
    let mut n = 0;
    for v in snapshot.iter().filter(|v| v.t.status != "running") {
        delete_task_files(&st, &v.t);
        n += 1;
    }
    refresh(&app);
    Ok(n)
}

#[tauri::command]
fn get_settings(app: AppHandle) -> Settings {
    app.state::<AppState>().settings.lock().unwrap().clone()
}

#[tauri::command]
fn set_settings(app: AppHandle, settings: Settings) -> Result<Settings, String> {
    let st = app.state::<AppState>();
    let mut s = settings;
    if !matches!(s.theme.as_str(), "system" | "light" | "dark") {
        s.theme = "system".into();
    }
    if !matches!(s.notifications.as_str(), "all" | "failures" | "none") {
        s.notifications = "all".into();
    }
    if !matches!(s.language.as_str(), "system" | "fr" | "en") {
        s.language = "system".into();
    }
    let prev = st.settings.lock().unwrap().clone();
    if prev.shortcut != s.shortcut {
        if let Err(e) = apply_shortcut(&app, &s.shortcut) {
            let _ = apply_shortcut(&app, &prev.shortcut); // on garde l'ancien
            return Err(e);
        }
    }
    save_settings(&st, &s)?;
    *st.settings.lock().unwrap() = s.clone();
    if prev.launch_at_startup != s.launch_at_startup {
        apply_autostart(&app, s.launch_at_startup);
    }
    if prev.language != s.language {
        if let (Some(tray), Ok(menu)) = (app.tray_by_id("main"), build_menu(&app, &s)) {
            let _ = tray.set_menu(Some(menu));
        }
        st.inner.lock().unwrap().tray_key.clear(); // force le rafraîchissement de l’infobulle
        refresh(&app);
    }
    if prev.retention_days != s.retention_days {
        let a = app.clone();
        std::thread::spawn(move || {
            purge(&a);
            refresh(&a);
        });
    }
    Ok(s)
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    if !Path::new(&path).is_dir() {
        return Err("Ce dossier n’existe plus.".into());
    }
    Command::new("explorer.exe").arg(&path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    if url != "https://altplus.dev" && !url.starts_with("https://altplus.dev/") {
        return Err("Lien non autorisé.".into());
    }
    Command::new("explorer.exe").arg(&url).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Identifiant de la discussion Claude d'une tâche, s'il est exploitable.
fn session_of(t: &Task) -> Option<&str> {
    t.extra.get("sessionId").and_then(Value::as_str).filter(|s| s.starts_with("local_") && valid_id(s))
}

fn launch_session(session: &str) -> Result<(), String> {
    Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", &format!("claude://code/continue?session={session}")])
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// Ouvre la discussion correspondante dans l'application Claude.
#[tauri::command]
fn open_discussion(app: AppHandle, id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err("Identifiant invalide".into());
    }
    let st = app.state::<AppState>();
    let t = read_task(&st.state_dir().join(format!("{id}.json"))).ok_or("Tâche introuvable")?;
    launch_session(session_of(&t).ok_or("Discussion inconnue")?)?;
    hide_flyout(&app, false);
    Ok(())
}

#[tauri::command]
fn hide_window(app: AppHandle) {
    hide_flyout(&app, false);
}

// ---------------------------------------------------------------- démarrage

fn main() {
    let home = find_home();
    let settings = load_settings(&home.join("settings.json"));
    let _ = fs::create_dir_all(home.join("state"));
    publish_location(&home);

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|a| a == "--show") {
                show_flyout(app, None);
            }
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _sc, ev| {
                    if ev.state() == ShortcutState::Pressed {
                        toggle_flyout(app, None);
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--autostart"])))
        .manage(AppState {
            home,
            settings: Mutex::new(settings),
            inner: Mutex::new(Inner { last_seen_ms: now_ms(), ..Default::default() }),
            autostart_item: Mutex::new(None),
            claude: Mutex::new(Default::default()),
        })
        .invoke_handler(tauri::generate_handler![
            app_info, list_tasks, get_log, search_logs, test_notification, stop_task, rerun_task, dismiss_finished, clear_history,
            get_settings, set_settings, open_folder, open_url, hide_window, open_discussion
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let st = app.state::<AppState>();
            let s = st.settings.lock().unwrap().clone();

            // menu du clic droit
            let menu = build_menu(&handle, &s)?;

            let size = tray_px();
            let img = tauri::image::Image::new_owned(icon::render(icon::TrayState::Idle, taskbar_is_light(), size), size, size);
            TrayIconBuilder::with_id("main")
                .icon(img)
                .tooltip("AI Progress Tracker")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id().as_ref() {
                    "open" => show_flyout(app, None),
                    "dismiss" => {
                        let a = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = dismiss_finished(a).await;
                        });
                    }
                    "autostart" => {
                        let st = app.state::<AppState>();
                        let mut s = st.settings.lock().unwrap().clone();
                        s.launch_at_startup = !s.launch_at_startup;
                        let _ = save_settings(&st, &s);
                        *st.settings.lock().unwrap() = s.clone();
                        apply_autostart(app, s.launch_at_startup);
                        let _ = app.emit("settings-changed", ());
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, rect, .. } = ev {
                        let p = rect.position.to_physical::<f64>(1.0);
                        let sz = rect.size.to_physical::<f64>(1.0);
                        toggle_flyout(tray.app_handle(), Some((p.x + sz.width / 2.0, p.y + sz.height / 2.0)));
                    }
                })
                .build(app)?;

            // le flyout se ferme quand il perd le focus, comme les flyouts de Windows
            if let Some(w) = app.get_webview_window("main") {
                let h = handle.clone();
                w.on_window_event(move |e| match e {
                    WindowEvent::Focused(false) => hide_flyout(&h, true),
                    WindowEvent::CloseRequested { api, .. } => {
                        api.prevent_close();
                        hide_flyout(&h, false);
                    }
                    _ => {}
                });
            }

            // démarrage avec Windows : activé par défaut, resynchronisé à chaque lancement
            if s.launch_at_startup {
                let _ = app.autolaunch().enable();
            }

            // raccourci global d'ouverture (échec silencieux : réglable dans Paramètres)
            register_notification_identity(&handle);
            let _ = apply_shortcut(&handle, &s.shortcut);

            // clignotement de la pastille pendant un travail en cours
            let hb = handle.clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_millis(700));
                let snap = {
                    let st = hb.state::<AppState>();
                    let mut inner = st.inner.lock().unwrap();
                    let min = st.settings.lock().unwrap().min_duration_secs;
                    let any = inner.snapshot.iter().any(|v| v.t.status == "running" && long_enough(v, min));
                    let next = any && !inner.blink_off;
                    if next == inner.blink_off {
                        continue;
                    }
                    inner.blink_off = next;
                    inner.snapshot.clone()
                };
                update_tray(&hb, &snap);
            });

            // boucle de surveillance
            let h = handle.clone();
            std::thread::spawn(move || loop {
                refresh(&h);
                let due = {
                    let st = h.state::<AppState>();
                    let mut inner = st.inner.lock().unwrap();
                    let due = inner.last_purge.map(|t| t.elapsed() > Duration::from_secs(3600)).unwrap_or(true);
                    if due {
                        inner.last_purge = Some(Instant::now());
                    }
                    due
                };
                if due && purge(&h) > 0 {
                    refresh(&h);
                }
                std::thread::sleep(Duration::from_millis(1000));
            });

            let args: Vec<String> = std::env::args().collect();
            if !s.welcomed || args.iter().any(|a| a == "--show") {
                let h = handle.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(600));
                    show_flyout(&h, None);
                });
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("impossible de démarrer AI Progress Tracker");

    app.run(|_app, event| {
        if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
            if code.is_none() {
                api.prevent_exit(); // fenêtre cachée ≠ quitter : l'app reste dans la zone de notification
            }
        }
    });
}
