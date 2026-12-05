use crate::managers::model::{ModelInfo, ModelManager, ModelSource};
use crate::managers::transcription::{ModelStateEvent, TranscriptionManager};
use crate::settings::{get_settings, write_settings, ModelUnloadTimeout};
use log::{debug, error};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[tauri::command]
#[specta::specta]
pub async fn get_available_models(
    model_manager: State<'_, Arc<ModelManager>>,
) -> Result<Vec<ModelInfo>, String> {
    Ok(model_manager.get_available_models())
}

#[tauri::command]
#[specta::specta]
pub async fn get_model_info(
    model_manager: State<'_, Arc<ModelManager>>,
    model_id: String,
) -> Result<Option<ModelInfo>, String> {
    Ok(model_manager.get_model_info(&model_id))
}

/// Re-scan local sources (custom models dir + shared HF cache) for models added
/// since launch
#[tauri::command]
#[specta::specta]
pub async fn rescan_local_models(
    model_manager: State<'_, Arc<ModelManager>>,
) -> Result<(), String> {
    let mm = model_manager.inner().clone();
    tokio::task::spawn_blocking(move || mm.rescan_local_models())
        .await
        .map_err(|e| format!("rescan task panicked: {e}"))?
        .map_err(|e| e.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn import_transcription_model(
    model_manager: State<'_, Arc<ModelManager>>,
    source_path: String,
) -> Result<ModelInfo, String> {
    let manager = model_manager.inner().clone();
    tokio::task::spawn_blocking(move || manager.import_model_file(&PathBuf::from(source_path)))
        .await
        .map_err(|error| format!("Import task stopped unexpectedly: {error}"))?
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn link_transcription_model(
    model_manager: State<'_, Arc<ModelManager>>,
    url: String,
) -> Result<ModelInfo, String> {
    model_manager
        .link_model_from_url(url.trim())
        .await
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn get_model_source_overrides(
    model_manager: State<'_, Arc<ModelManager>>,
) -> Result<HashMap<String, String>, String> {
    Ok(model_manager.get_model_source_overrides())
}

#[tauri::command]
#[specta::specta]
pub async fn set_model_source_override(
    model_manager: State<'_, Arc<ModelManager>>,
    model_id: String,
    url: String,
) -> Result<(), String> {
    model_manager
        .set_model_source_override(&model_id, &url)
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn clear_model_source_override(
    model_manager: State<'_, Arc<ModelManager>>,
    model_id: String,
) -> Result<(), String> {
    model_manager
        .clear_model_source_override(&model_id)
        .map_err(|error| error.to_string())
}

#[tauri::command]
#[specta::specta]
pub async fn download_model(
    app_handle: AppHandle,
    model_manager: State<'_, Arc<ModelManager>>,
    model_id: String,
) -> Result<(), String> {
    let result = model_manager
        .download_model(&model_id)
        .await
        .map_err(|e| e.to_string());

    if let Err(ref error) = result {
        // Log as well as emit: the toast is transient, and failed downloads have
        // historically been undiagnosable because logs showed nothing (#1579).
        error!("Model download failed for {}: {}", model_id, error);
        let _ = app_handle.emit(
            "model-download-failed",
            serde_json::json!({ "model_id": &model_id, "error": error }),
        );
    }

    result
}

#[tauri::command]
#[specta::specta]
pub async fn delete_model(
    app_handle: AppHandle,
    model_manager: State<'_, Arc<ModelManager>>,
    transcription_manager: State<'_, Arc<TranscriptionManager>>,
    model_id: String,
) -> Result<(), String> {
    // If deleting the active model, unload it and clear the setting
    let settings = get_settings(&app_handle);
    if settings.selected_model == model_id {
        transcription_manager
            .unload_model()
            .map_err(|e| format!("Failed to unload model: {}", e))?;

        let mut settings = get_settings(&app_handle);
        settings.selected_model = String::new();
        write_settings(&app_handle, settings);
    }

    model_manager
        .delete_model(&model_id)
        .map_err(|e| e.to_string())
}

/// Shared logic for switching the active model, used by both the Tauri command
/// and the tray menu handler.
///
/// Validates the model, updates the persisted setting, and loads the model
/// unless the unload timeout is set to "Immediately" (in which case the model
/// will be loaded on-demand during the next transcription).
pub fn switch_active_model(app: &AppHandle, model_id: &str) -> Result<(), String> {
    let model_manager = app.state::<Arc<ModelManager>>();
    let transcription_manager = app.state::<Arc<TranscriptionManager>>();

    // Atomically claim the loading slot — prevents concurrent model loads
    // from tray double-clicks or overlapping commands. The guard resets the
    // flag on drop (including early returns, errors, and panics).
    let _loading_guard = transcription_manager
        .try_start_loading()
        .ok_or_else(|| "Model load already in progress".to_string())?;

    // Check if model exists and is available
    let model_info = model_manager
        .get_model_info(model_id)
        .ok_or_else(|| format!("Model not found: {}", model_id))?;

    if !model_info.is_downloaded {
        return Err(format!("Model not downloaded: {}", model_id));
    }

    let settings = get_settings(app);
    let unload_timeout = settings.model_unload_timeout;
    let old_model = settings.selected_model.clone();
    let old_onboarding_completed = settings.onboarding_completed;

    // Persist the new selection early so the frontend sees the correct model
    // when it reacts to events emitted by load_model.
    let mut settings = settings;
    settings.selected_model = model_id.to_string();
    settings.onboarding_completed = true;

    write_settings(app, settings);

    // Skip eager loading if unload is set to "Immediately" — the model
    // will be loaded on-demand during the next transcription.
    if unload_timeout == ModelUnloadTimeout::Immediately {
        // Notify frontend — load_model won't be called so no events
        // would otherwise be emitted.
        let _ = app.emit(
            "model-state-changed",
            ModelStateEvent {
                event_type: "selection_changed".to_string(),
                model_id: Some(model_id.to_string()),
                model_name: Some(model_info.name.clone()),
                error: None,
            },
        );
        log::info!(
            "Model selection changed to {} (not loading — unload set to Immediately).",
            model_id
        );
        return Ok(());
    }

    // Load the model. On failure, revert the persisted selection.
    if let Err(e) = transcription_manager.load_model(model_id) {
        let mut settings = get_settings(app);
        settings.selected_model = old_model;
        settings.onboarding_completed = old_onboarding_completed;
        write_settings(app, settings);
        return Err(e.to_string());
    }

    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn set_active_model(app_handle: AppHandle, model_id: String) -> Result<(), String> {
    // Loading a model performs synchronous native work (GGUF parsing, memory
    // mapping, and accelerator setup). Keep it off Tauri's async worker: some
    // native backends can stall that command indefinitely when run directly
    // inside the async handler, leaving the selector stuck in "loading".
    tauri::async_runtime::spawn_blocking(move || switch_active_model(&app_handle, &model_id))
        .await
        .map_err(|error| format!("Model loading task failed: {error}"))?
}

#[tauri::command]
#[specta::specta]
pub async fn get_current_model(app_handle: AppHandle) -> Result<String, String> {
    let settings = get_settings(&app_handle);
    Ok(settings.selected_model)
}

#[tauri::command]
#[specta::specta]
pub async fn get_transcription_model_status(
    transcription_manager: State<'_, Arc<TranscriptionManager>>,
) -> Result<Option<String>, String> {
    Ok(transcription_manager.get_current_model())
}

#[tauri::command]
#[specta::specta]
pub async fn is_model_loading(
    transcription_manager: State<'_, Arc<TranscriptionManager>>,
) -> Result<bool, String> {
    // Check if transcription manager has a loaded model
    let current_model = transcription_manager.get_current_model();
    Ok(current_model.is_none())
}

#[tauri::command]
#[specta::specta]
pub async fn cancel_download(
    model_manager: State<'_, Arc<ModelManager>>,
    model_id: String,
) -> Result<(), String> {
    model_manager
        .cancel_download(&model_id)
        .map_err(|e| e.to_string())
}

const UPSTREAM_CATALOG_URL: &str =
    "https://raw.githubusercontent.com/cjpais/Handy/main/src-tauri/src/catalog/catalog.json";
const CURRENT_ENGINE_MAJOR_MINOR: (u32, u32) = (0, 2);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "snake_case")]
pub enum ModelUpgradeReason {
    Faster,
    MoreAccurate,
    FasterAndMoreAccurate,
    NewerRevision,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct ModelUpgradeSuggestion {
    pub id: String,
    pub name: String,
    pub description: String,
    pub reason: ModelUpgradeReason,
    pub supports_streaming: bool,
    pub accuracy_score: f32,
    pub speed_score: f32,
    pub in_local_catalog: bool,
    pub requires_app_update: bool,
    pub download_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Type)]
pub struct ModelCatalogCheckResult {
    pub source: String,
    pub checked_at_ms: f64,
    pub current_model_id: String,
    pub current_model_name: String,
    pub current_supports_streaming: bool,
    pub is_best_available: bool,
    pub upgrades: Vec<ModelUpgradeSuggestion>,
}

#[derive(Debug, Deserialize)]
struct RemoteCatalogRoot {
    #[serde(default)]
    models: Vec<RemoteCatalogModel>,
    #[serde(default)]
    results: HashMap<String, RemoteModelResult>,
}

#[derive(Debug, Deserialize)]
struct RemoteCatalogModel {
    id: String,
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    repository: String,
    #[serde(default)]
    revision: String,
    #[serde(default)]
    languages: Vec<String>,
    #[serde(default)]
    capabilities: RemoteCatalogCaps,
    #[serde(default)]
    quant: Option<String>,
    #[serde(default)]
    role: Option<String>,
    #[serde(rename = "minEngine", default)]
    min_engine: Option<String>,
    #[serde(default)]
    files: HashMap<String, RemoteQuantFile>,
}

#[derive(Debug, Default, Deserialize)]
struct RemoteCatalogCaps {
    #[serde(default)]
    streaming: bool,
}

#[derive(Debug, Deserialize)]
struct RemoteQuantFile {
    filename: String,
}

#[derive(Debug, Deserialize)]
struct RemoteModelResult {
    #[serde(default)]
    accuracy: HashMap<String, RemoteAccuracyEntry>,
    #[serde(default)]
    performance: Option<RemotePerformanceEntry>,
}

#[derive(Debug, Deserialize)]
struct RemoteAccuracyEntry {
    error: f32,
}

#[derive(Debug, Deserialize)]
struct RemotePerformanceEntry {
    accelerated: Option<f32>,
    cpu: Option<f32>,
}

fn normalize_lang(code: &str) -> String {
    let lower = code.trim().to_ascii_lowercase();
    if lower == "zh-hans" || lower == "zh-hant" {
        return "zh".to_string();
    }
    lower.split('-').next().unwrap_or(&lower).to_string()
}

fn model_supports_lang(languages: &[String], target_lang: &str) -> bool {
    if target_lang.is_empty() || target_lang == "auto" {
        return true;
    }
    let target = normalize_lang(target_lang);
    languages.iter().any(|lang| normalize_lang(lang) == target)
}

fn parse_engine_major_minor(spec: &str) -> Option<(u32, u32)> {
    let mut parts = spec.trim().trim_start_matches('v').split('.');
    let major = parts.next()?.parse::<u32>().ok()?;
    let minor = parts.next()?.parse::<u32>().ok()?;
    Some((major, minor))
}

fn requires_newer_engine(min_engine: Option<&str>) -> bool {
    min_engine
        .and_then(parse_engine_major_minor)
        .map(|ver| ver > CURRENT_ENGINE_MAJOR_MINOR)
        .unwrap_or(false)
}

/// Evaluate Pareto dominance: same accuracy (within epsilon) and strictly faster,
/// same speed (within epsilon) and strictly more accurate, or strictly better on both.
fn pareto_upgrade_reason(
    cur_acc: f32,
    cur_spd: f32,
    cand_acc: f32,
    cand_spd: f32,
    acc_eps: f32,
    spd_eps: f32,
) -> Option<ModelUpgradeReason> {
    let strictly_more_accurate = cand_acc > cur_acc + acc_eps;
    let strictly_faster = cand_spd > cur_spd + spd_eps;
    let at_least_as_accurate = cand_acc + acc_eps >= cur_acc;
    let at_least_as_fast = cand_spd + spd_eps >= cur_spd;

    match (
        strictly_more_accurate,
        strictly_faster,
        at_least_as_accurate,
        at_least_as_fast,
    ) {
        (true, true, _, _) => Some(ModelUpgradeReason::FasterAndMoreAccurate),
        (true, false, _, true) => Some(ModelUpgradeReason::MoreAccurate),
        (false, true, true, _) => Some(ModelUpgradeReason::Faster),
        _ => None,
    }
}

fn reason_priority(reason: ModelUpgradeReason) -> u8 {
    match reason {
        ModelUpgradeReason::FasterAndMoreAccurate => 0,
        ModelUpgradeReason::MoreAccurate => 1,
        ModelUpgradeReason::Faster => 2,
        ModelUpgradeReason::NewerRevision => 3,
    }
}

fn is_legacy_blob_model(model: &ModelInfo) -> bool {
    !model.is_custom && matches!(model.source, ModelSource::Url { .. })
}

fn find_local_pareto_upgrades(
    current: &ModelInfo,
    models: &[ModelInfo],
    selected_language: &str,
) -> Vec<ModelUpgradeSuggestion> {
    if current.accuracy_score <= 0.0 && current.speed_score <= 0.0 {
        return Vec::new();
    }

    let mut out = Vec::new();
    for candidate in models {
        if candidate.id == current.id || is_legacy_blob_model(candidate) {
            continue;
        }
        if candidate.accuracy_score <= 0.0 && candidate.speed_score <= 0.0 {
            continue;
        }
        // Keep live-streaming parity when the user is on a streaming model.
        if current.supports_streaming && !candidate.supports_streaming {
            continue;
        }
        if !model_supports_lang(&candidate.supported_languages, selected_language) {
            continue;
        }

        if let Some(reason) = pareto_upgrade_reason(
            current.accuracy_score,
            current.speed_score,
            candidate.accuracy_score,
            candidate.speed_score,
            0.005,
            0.005,
        ) {
            out.push(ModelUpgradeSuggestion {
                id: candidate.id.clone(),
                name: candidate.name.clone(),
                description: candidate.description.clone(),
                reason,
                supports_streaming: candidate.supports_streaming,
                accuracy_score: candidate.accuracy_score,
                speed_score: candidate.speed_score,
                in_local_catalog: true,
                requires_app_update: false,
                download_url: None,
            });
        }
    }
    out
}

fn remote_benchmark_for_lang(result: &RemoteModelResult, lang: &str) -> Option<(f32, f32)> {
    let target = if lang.is_empty() || lang == "auto" {
        "en".to_string()
    } else {
        normalize_lang(lang)
    };
    let acc_entry = result
        .accuracy
        .get(&target)
        .or_else(|| result.accuracy.get("en"))?;
    let perf = result.performance.as_ref()?;
    let speed = perf.accelerated.or(perf.cpu)?;
    let accuracy = (100.0 - acc_entry.error).clamp(0.0, 100.0);
    Some((accuracy, speed))
}

fn find_remote_pareto_upgrades(
    current: &ModelInfo,
    local_models: &[ModelInfo],
    remote: &RemoteCatalogRoot,
    selected_language: &str,
) -> Vec<ModelUpgradeSuggestion> {
    let (current_repo, current_rev) = match &current.source {
        ModelSource::HuggingFace { repo_id, revision } => {
            (Some(repo_id.as_str()), Some(revision.as_str()))
        }
        _ => (None, None),
    };

    let local_by_repo: HashMap<&str, &ModelInfo> = local_models
        .iter()
        .filter_map(|m| match &m.source {
            ModelSource::HuggingFace { repo_id, .. } => Some((repo_id.as_str(), m)),
            _ => None,
        })
        .collect();

    let current_remote = current_repo.and_then(|repo| {
        remote
            .models
            .iter()
            .find(|m| m.repository.eq_ignore_ascii_case(repo))
    });
    let current_bench = current_remote
        .and_then(|m| remote.results.get(&m.id))
        .and_then(|r| remote_benchmark_for_lang(r, selected_language));

    let mut out = Vec::new();
    for candidate in &remote.models {
        if candidate.role.as_deref() != Some("asr") {
            continue;
        }
        let needs_update = requires_newer_engine(candidate.min_engine.as_deref());
        let local_match = local_by_repo.get(candidate.repository.as_str()).copied();
        let default_file = candidate
            .quant
            .as_deref()
            .and_then(|q| candidate.files.get(q))
            .or_else(|| candidate.files.values().next());
        let download_url = default_file.and_then(|file| {
            if candidate.repository.is_empty() || candidate.revision.is_empty() {
                None
            } else {
                Some(format!(
                    "https://huggingface.co/{}/resolve/{}/{}",
                    candidate.repository, candidate.revision, file.filename
                ))
            }
        });
        let suggestion_id = local_match
            .map(|m| m.id.clone())
            .or_else(|| default_file.map(|f| format!("{}/{}", candidate.repository, f.filename)))
            .unwrap_or_else(|| candidate.id.clone());

        // Check for a newer revision of the exact model the user is running.
        if let (Some(cur_repo), Some(cur_rev)) = (current_repo, current_rev) {
            if candidate.repository.eq_ignore_ascii_case(cur_repo)
                && !candidate.revision.is_empty()
                && cur_rev != "main"
                && candidate.revision != cur_rev
            {
                out.push(ModelUpgradeSuggestion {
                    id: suggestion_id,
                    name: candidate.name.clone(),
                    description: candidate.description.clone(),
                    reason: ModelUpgradeReason::NewerRevision,
                    supports_streaming: candidate.capabilities.streaming,
                    accuracy_score: current.accuracy_score,
                    speed_score: current.speed_score,
                    in_local_catalog: local_match.is_some(),
                    requires_app_update: needs_update,
                    download_url,
                });
                continue;
            }
        }

        // Skip self
        if current_repo
            .map(|repo| candidate.repository.eq_ignore_ascii_case(repo))
            .unwrap_or(false)
        {
            continue;
        }
        if current.supports_streaming && !candidate.capabilities.streaming {
            continue;
        }
        if !model_supports_lang(&candidate.languages, selected_language) {
            continue;
        }

        let Some((cur_acc, cur_spd)) = current_bench else {
            continue;
        };
        let Some((cand_acc, cand_spd)) = remote
            .results
            .get(&candidate.id)
            .and_then(|r| remote_benchmark_for_lang(r, selected_language))
        else {
            continue;
        };

        // Use meaningful deltas (0.15% WER / 0.5x realtime) so benchmark noise
        // doesn't trigger false upgrade nags.
        if let Some(reason) = pareto_upgrade_reason(cur_acc, cur_spd, cand_acc, cand_spd, 0.15, 0.5)
        {
            out.push(ModelUpgradeSuggestion {
                id: suggestion_id,
                name: candidate.name.clone(),
                description: candidate.description.clone(),
                reason,
                supports_streaming: candidate.capabilities.streaming,
                accuracy_score: (cand_acc / 100.0).clamp(0.0, 1.0),
                speed_score: local_match
                    .map(|m| m.speed_score)
                    .unwrap_or_else(|| (cand_spd / 30.0).clamp(0.0, 1.0)),
                in_local_catalog: local_match.is_some(),
                requires_app_update: needs_update,
                download_url,
            });
        }
    }
    out
}

/// Compare the active model against both the bundled catalog and (when online)
/// the live upstream Handy model catalog, surfacing any model that is strictly
/// faster at the same/better accuracy, strictly more accurate at the same/better
/// speed, or a newer revision of the active model.
#[tauri::command]
#[specta::specta]
pub async fn check_model_catalog_updates(
    app_handle: AppHandle,
    model_manager: State<'_, Arc<ModelManager>>,
) -> Result<ModelCatalogCheckResult, String> {
    let settings = get_settings(&app_handle);
    let models = model_manager.get_available_models();
    let current = models
        .iter()
        .find(|m| m.id == settings.selected_model)
        .cloned();

    let checked_at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as f64;

    let Some(current) = current else {
        return Ok(ModelCatalogCheckResult {
            source: "bundled".to_string(),
            checked_at_ms,
            current_model_id: settings.selected_model,
            current_model_name: String::new(),
            current_supports_streaming: false,
            is_best_available: true,
            upgrades: Vec::new(),
        });
    };

    let mut suggestions =
        find_local_pareto_upgrades(&current, &models, &settings.selected_language);
    let mut source = "bundled".to_string();

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent(concat!("LocalDictate/", env!("CARGO_PKG_VERSION")))
        .build();

    if let Ok(client) = client {
        match client.get(UPSTREAM_CATALOG_URL).send().await {
            Ok(resp) if resp.status().is_success() => {
                match resp.json::<RemoteCatalogRoot>().await {
                    Ok(remote) => {
                        source = "remote".to_string();
                        let remote_suggestions = find_remote_pareto_upgrades(
                            &current,
                            &models,
                            &remote,
                            &settings.selected_language,
                        );
                        suggestions.extend(remote_suggestions);
                    }
                    Err(err) => {
                        debug!("Failed to parse upstream model catalog: {err}");
                    }
                }
            }
            Ok(resp) => {
                debug!(
                    "Upstream model catalog returned HTTP {}; using bundled catalog",
                    resp.status()
                );
            }
            Err(err) => {
                debug!("Could not reach upstream model catalog (offline?): {err}");
            }
        }
    }

    // Deduplicate by model id (preferring higher-priority reason) and sort.
    suggestions.sort_by(|a, b| {
        reason_priority(a.reason)
            .cmp(&reason_priority(b.reason))
            .then_with(|| a.requires_app_update.cmp(&b.requires_app_update))
            .then_with(|| {
                b.accuracy_score
                    .partial_cmp(&a.accuracy_score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .then_with(|| {
                b.speed_score
                    .partial_cmp(&a.speed_score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });

    let mut seen = HashSet::new();
    suggestions.retain(|item| seen.insert(item.id.clone()));

    Ok(ModelCatalogCheckResult {
        source,
        checked_at_ms,
        current_model_id: current.id,
        current_model_name: current.name,
        current_supports_streaming: current.supports_streaming,
        is_best_available: suggestions.is_empty(),
        upgrades: suggestions,
    })
}

#[cfg(test)]
mod model_advisor_tests {
    use super::*;
    use crate::managers::model::EngineType;

    fn sample_model(id: &str, acc: f32, spd: f32, streaming: bool, langs: &[&str]) -> ModelInfo {
        ModelInfo {
            id: id.to_string(),
            name: id.to_string(),
            description: String::new(),
            filename: format!("{id}.gguf"),
            source: ModelSource::HuggingFace {
                repo_id: format!("handy-computer/{id}"),
                revision: "abc123".to_string(),
            },
            size_mb: 500,
            is_downloaded: false,
            is_downloading: false,
            partial_size: 0,
            is_directory: false,
            engine_type: EngineType::TranscribeCpp,
            accuracy_score: acc,
            speed_score: spd,
            supports_translation: false,
            is_recommended: false,
            supported_languages: langs.iter().map(|s| s.to_string()).collect(),
            supports_language_selection: true,
            is_custom: false,
            supports_streaming: streaming,
            supports_language_detection: false,
        }
    }

    #[test]
    fn pareto_rules_flag_only_strict_improvements() {
        let current = sample_model("current", 0.85, 0.80, true, &["en"]);
        let faster_same_acc = sample_model("faster", 0.85, 0.90, true, &["en"]);
        let more_acc_same_spd = sample_model("accurate", 0.91, 0.80, true, &["en"]);
        let strictly_both = sample_model("both", 0.92, 0.88, true, &["en"]);
        let tradeoff_faster = sample_model("tradeoff-fast", 0.82, 0.95, true, &["en"]);
        let tradeoff_acc = sample_model("tradeoff-acc", 0.95, 0.65, true, &["en"]);
        let offline_only = sample_model("offline", 0.95, 0.95, false, &["en"]);
        let wrong_lang = sample_model("russian", 0.95, 0.95, true, &["ru"]);

        let pool = vec![
            current.clone(),
            faster_same_acc,
            more_acc_same_spd,
            strictly_both,
            tradeoff_faster,
            tradeoff_acc,
            offline_only,
            wrong_lang,
        ];

        let upgrades = find_local_pareto_upgrades(&current, &pool, "en");
        let by_id: HashMap<&str, ModelUpgradeReason> =
            upgrades.iter().map(|u| (u.id.as_str(), u.reason)).collect();

        assert_eq!(by_id.len(), 3);
        assert_eq!(by_id.get("faster"), Some(&ModelUpgradeReason::Faster));
        assert_eq!(
            by_id.get("accurate"),
            Some(&ModelUpgradeReason::MoreAccurate)
        );
        assert_eq!(
            by_id.get("both"),
            Some(&ModelUpgradeReason::FasterAndMoreAccurate)
        );
    }

    #[test]
    fn parakeet_unified_has_no_local_streaming_pareto_upgrade() {
        let parakeet = sample_model("parakeet-unified", 0.90, 0.79, true, &["en"]);
        let nemotron = sample_model("nemotron", 0.82, 0.84, true, &["en"]);
        let canary_offline = sample_model("canary-1b-flash", 0.90, 0.83, false, &["en"]);
        let cohere_offline = sample_model("cohere", 0.92, 0.63, false, &["en"]);

        let upgrades = find_local_pareto_upgrades(
            &parakeet,
            &[parakeet.clone(), nemotron, canary_offline, cohere_offline],
            "en",
        );
        assert!(upgrades.is_empty());
    }
}
