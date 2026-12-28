fn main() {
    let r = tauri_winrt_notification::Toast::new("dev.progresstracker.app").title("Essai natif <1> & 2").text1("Toast natif de AI Progress Tracker").show();
    println!("{r:?}");
    std::thread::sleep(std::time::Duration::from_secs(2));
}
