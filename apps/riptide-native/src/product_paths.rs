use std::path::PathBuf;

// Keep the native shell aligned with @humanlayer/product-config/paths.
pub fn reef_home() -> PathBuf {
    let home = dirs::home_dir().expect("Could not determine the home directory");
    let configured = ["REEF_HOME", "HUMANLAYER_RIPTIDE_HOME"]
        .iter()
        .find_map(|key| std::env::var(key).ok().filter(|value| !value.is_empty()));
    let path = match configured {
        None => home.join(".reef"),
        Some(value) if value == "~" => home,
        Some(value) if value.starts_with("~/") => home.join(&value[2..]),
        Some(value) => PathBuf::from(value),
    };
    assert!(path.is_absolute(), "REEF_HOME must be an absolute path");
    path
}
