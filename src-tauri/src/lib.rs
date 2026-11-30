mod red;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/
#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(red::RedState::default())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            red::red_interfaces,
            red::red_iniciar,
            red::red_detener,
            red::red_estado,
            red::red_tomar,
            red::red_responder,
        ]   )
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
