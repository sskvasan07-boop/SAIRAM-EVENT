//! MediPulse Queue — High-Performance Weighted ETA Engine (Rust / Vercel Fluid Compute)
//! Built by Team Ctrl + Alt + Defeat
//!
//! Computes dynamic queue ETAs using:
//! - Emergency = 20m base
//! - Standard (normal) = 6m base
//! - Follow-up = 3m base
//! - Blended with the rolling average of the last 3 consultations.

use serde::{Deserialize, Serialize};
use vercel_runtime::{run, Body, Error, Request, Response, StatusCode};

const EMERGENCY_BASE_MINS: f64 = 20.0;
const STANDARD_BASE_MINS: f64 = 6.0;
const FOLLOWUP_BASE_MINS: f64 = 3.0;

#[derive(Debug, Deserialize, Clone)]
struct QueueItem {
    token_number: String,
    priority: String, // "emergency" | "normal" | "followup"
    status: String,   // "waiting" | "serving" | "completed" | "skipped"
    created_at: String,
}

#[derive(Debug, Deserialize)]
struct EtaRequest {
    queue: Vec<QueueItem>,
    #[serde(default)]
    last_consult_durations: Vec<f64>,
    #[serde(default = "default_fallback_avg")]
    fallback_avg_mins: f64,
}

fn default_fallback_avg() -> f64 {
    STANDARD_BASE_MINS
}

#[derive(Debug, Serialize)]
struct VisitEtaResult {
    token_number: String,
    position: usize,
    eta_minutes: i64,
    priority: String,
    base_minutes: i64,
}

#[derive(Debug, Serialize)]
struct EtaResponse {
    rolling_avg_consult_mins: f64,
    emergency_delay_mins: i64,
    queue_etas: Vec<VisitEtaResult>,
    computed_by: &'static str,
}

fn priority_base(priority: &str) -> f64 {
    match priority {
        "emergency" => EMERGENCY_BASE_MINS,
        "followup" => FOLLOWUP_BASE_MINS,
        _ => STANDARD_BASE_MINS,
    }
}

fn compute_rolling_avg(durations: &[f64], fallback: f64) -> f64 {
    let valid: Vec<f64> = durations
        .iter()
        .copied()
        .filter(|m| m.is_finite() && *m > 0.0 && *m <= 60.0)
        .collect();

    if valid.is_empty() {
        return fallback;
    }

    let start = valid.len().saturating_sub(3);
    let slice = &valid[start..];
    let avg = slice.iter().sum::<f64>() / (slice.len() as f64);
    (avg * 10.0).round() / 10.0
}

fn calculate_etas(req: &EtaRequest) -> EtaResponse {
    let rolling_avg = compute_rolling_avg(&req.last_consult_durations, req.fallback_avg_mins);

    let serving = req.queue.iter().find(|i| i.status == "serving");
    let mut waiting: Vec<QueueItem> = req
        .queue
        .iter()
        .filter(|i| i.status == "waiting")
        .cloned()
        .collect();

    // Emergency tokens always jump to Position 0; tie-break by created_at ascending
    waiting.sort_by(|a, b| {
        let a_emg = if a.priority == "emergency" { 0 } else { 1 };
        let b_emg = if b.priority == "emergency" { 0 } else { 1 };
        a_emg.cmp(&b_emg).then_with(|| a.created_at.cmp(&b.created_at))
    });

    let mut cumulative_mins: f64 = 0.0;
    if let Some(active) = serving {
        let remaining = if active.priority == "emergency" {
            (EMERGENCY_BASE_MINS * 0.5).round().max(8.0)
        } else {
            (rolling_avg * 0.5).round().max(2.0)
        };
        cumulative_mins += remaining;
    }

    let mut emergency_delay_mins: f64 = 0.0;
    let mut queue_etas = Vec::with_capacity(waiting.len());

    for (idx, item) in waiting.iter().enumerate() {
        let base = priority_base(&item.priority);
        let weighted = if item.priority == "emergency" {
            emergency_delay_mins += EMERGENCY_BASE_MINS;
            base
        } else {
            (base * 0.6 + rolling_avg * 0.4).round().max(2.0)
        };

        let eta = cumulative_mins.round().max(0.0) as i64;
        cumulative_mins += weighted;

        queue_etas.push(VisitEtaResult {
            token_number: item.token_number.clone(),
            position: idx + 1,
            eta_minutes: eta,
            priority: item.priority.clone(),
            base_minutes: weighted.round() as i64,
        });
    }

    if let Some(active) = serving {
        if active.priority == "emergency" && emergency_delay_mins < EMERGENCY_BASE_MINS {
            emergency_delay_mins = EMERGENCY_BASE_MINS;
        }
    }

    EtaResponse {
        rolling_avg_consult_mins: rolling_avg,
        emergency_delay_mins: emergency_delay_mins.round() as i64,
        queue_etas,
        computed_by: "rust",
    }
}

pub async fn handler(req: Request) -> Result<Response<Body>, Error> {
    let body_bytes = req.body().as_ref();
    let payload: EtaRequest = match serde_json::from_slice(body_bytes) {
        Ok(p) => p,
        Err(_) => {
            return Ok(Response::builder()
                .status(StatusCode::BAD_REQUEST)
                .header("content-type", "application/json")
                .body(
                    serde_json::json!({
                        "error": "Invalid JSON body for Rust ETA engine."
                    })
                    .to_string()
                    .into(),
                )?);
        }
    };

    let result = calculate_etas(&payload);
    let json = serde_json::to_string(&result)?;

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header("content-type", "application/json")
        .header("x-compute-engine", "rust-vercel-runtime")
        .body(json.into())?)
}

#[tokio::main]
async fn main() -> Result<(), Error> {
    run(handler).await
}
