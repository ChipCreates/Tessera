fn main() {
    // Declare the app's own commands so Tauri's ACL can grant them in
    // capabilities/default.json (allow-storage-get-all, etc.).
    let attributes = tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new()
            .commands(&["storage_get_all", "storage_set", "storage_delete"]),
    );
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
