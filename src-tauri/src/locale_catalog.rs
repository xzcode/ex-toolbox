use serde_json::Value;
use std::sync::OnceLock;

fn catalog() -> &'static Value {
    static CATALOG: OnceLock<Value> = OnceLock::new();
    CATALOG.get_or_init(|| {
        serde_json::from_str(include_str!("../../src/i18n/native.json"))
            .expect("bundled locale catalog")
    })
}
pub fn valid_locale(locale: &str) -> bool {
    catalog().get(locale).is_some()
}
pub fn valid_choice(choice: &str) -> bool {
    choice == "system" || valid_locale(choice)
}
pub fn resolve_locale(raw: &str) -> &'static str {
    let normalized = raw
        .split(['.', '@'])
        .next()
        .unwrap_or("")
        .replace('_', "-")
        .to_lowercase();
    let parts: Vec<&str> = normalized.split('-').collect();
    match parts.first().copied().unwrap_or("") {
        "zh" if parts
            .iter()
            .any(|p| matches!(*p, "hant" | "tw" | "hk" | "mo")) =>
        {
            "zh-TW"
        }
        "zh" => "zh-CN",
        "ja" => "ja",
        "ko" => "ko",
        "de" => "de",
        "fr" => "fr",
        "es" => "es",
        "pt" => "pt",
        "ru" => "ru",
        "id" | "in" => "id",
        "ms" => "ms",
        _ => "en",
    }
}
pub fn startup_locale() -> String {
    ["LC_ALL", "LC_MESSAGES", "LANG"]
        .iter()
        .find_map(|key| std::env::var(key).ok().filter(|v| !v.is_empty()))
        .map(|v| resolve_locale(&v).to_owned())
        .unwrap_or_else(|| "en".into())
}
pub fn effective_locale(choice: &str, system: &str) -> String {
    if choice != "system" && valid_locale(choice) {
        choice.to_owned()
    } else if valid_locale(system) {
        system.to_owned()
    } else {
        startup_locale()
    }
}
pub fn text(locale: &str, key: &str) -> String {
    catalog()[locale]["tray"][key]
        .as_str()
        .or_else(|| catalog()["en"]["tray"][key].as_str())
        .unwrap_or(key)
        .to_owned()
}
pub fn tool_name(locale: &str, id: &str) -> String {
    catalog()[locale]["tools"][id]
        .as_str()
        .or_else(|| catalog()["en"]["tools"][id].as_str())
        .unwrap_or(id)
        .to_owned()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn detects_script_regions_and_supported_languages() {
        assert_eq!(resolve_locale("zh_HK.UTF-8"), "zh-TW");
        assert_eq!(resolve_locale("zh-Hans-CN"), "zh-CN");
        assert_eq!(resolve_locale("pt-BR"), "pt");
        assert_eq!(resolve_locale("ja_JP"), "ja");
        assert_eq!(resolve_locale("unknown"), "en");
    }
    #[test]
    fn locales_and_tray_tools_are_complete() {
        let locales = catalog().as_object().unwrap();
        assert_eq!(locales.len(), 12);
        for (locale, v) in locales {
            assert_eq!(v["tools"].as_object().unwrap().len(), 33);
            assert_eq!(v["tray"].as_object().unwrap().len(), 5);
            assert!(valid_choice(locale));
        }
        assert!(!valid_choice("../en"));
        assert_eq!(tool_name("en", "bank-card"), "Bank card validation");
        assert_eq!(effective_locale("ja", "en"), "ja");
        assert_eq!(effective_locale("system", "ms"), "ms");
        assert_eq!(tool_name("en", "unknown"), "unknown");
    }
}
