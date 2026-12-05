//! Soft synthesized audio cue played the moment the microphone starts
//! delivering samples. Uses `cpal`'s default output device directly with an
//! in-memory waveform — zero bundled audio files and zero external playback
//! crates.

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use log::debug;
use std::f32::consts::TAU;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

const PING_DURATION_SECS: f32 = 0.115;
const ATTACK_SECS: f32 = 0.010;
const DECAY_TAU_SECS: f32 = 0.032;
const RELEASE_SECS: f32 = 0.018;
const PEAK_GAIN: f32 = 0.095;

/// Synthesize a gentle, click-free mono chime at `sample_rate` Hz.
///
/// Warm E5 fundamental (`660 Hz`) with subtle harmonic overtones (`990 Hz`
/// fifth and `1320 Hz` octave) shaped by a half-cosine fade-in, exponential
/// bell decay, and smooth cosine tail to zero.
pub fn synthesize_ready_ping(sample_rate: u32) -> Vec<f32> {
    let rate = sample_rate.max(8_000) as f32;
    let total_samples = (PING_DURATION_SECS * rate).round().max(1.0) as usize;
    let attack_samples = (ATTACK_SECS * rate).max(1.0);
    let release_samples = (RELEASE_SECS * rate).max(1.0);

    let mut samples = Vec::with_capacity(total_samples);
    for i in 0..total_samples {
        let idx = i as f32;
        let t = idx / rate;

        // Smooth half-cosine attack prevents any start-of-buffer click.
        let attack = if idx < attack_samples {
            0.5 * (1.0 - (std::f32::consts::PI * idx / attack_samples).cos())
        } else {
            1.0
        };

        // Smooth cosine tail fade guarantees the buffer ends cleanly at 0.0.
        let remaining = (total_samples.saturating_sub(1) - i) as f32;
        let release = if remaining < release_samples {
            0.5 * (1.0 - (std::f32::consts::PI * remaining / release_samples).cos())
        } else {
            1.0
        };

        let decay = (-t / DECAY_TAU_SECS).exp();
        let envelope = attack * decay * release;

        // Slight upward micro-glide on the fundamental makes the ping feel
        // crisp and inviting rather than a flat test tone.
        let fundamental = (TAU * 660.0 * t).sin();
        let fifth = 0.24 * (TAU * 990.0 * t).sin();
        let octave = 0.08 * (TAU * 1320.0 * t).sin();

        let value = (fundamental + fifth + octave) * (PEAK_GAIN / 1.32) * envelope;
        samples.push(value.clamp(-1.0, 1.0));
    }
    samples
}

fn write_frames<T: Copy>(
    output: &mut [T],
    channels: usize,
    mono: &[f32],
    cursor: &AtomicUsize,
    convert: impl Fn(f32) -> T,
) {
    let channels = channels.max(1);
    let frames = output.len() / channels;
    let start = cursor.fetch_add(frames, Ordering::Relaxed);
    for frame in 0..frames {
        let sample = mono.get(start + frame).copied().unwrap_or(0.0);
        let encoded = convert(sample);
        let base = frame * channels;
        for ch in 0..channels {
            output[base + ch] = encoded;
        }
    }
}

/// Play the soft ready ping synchronously on the current thread (~140 ms).
///
/// Used when `mute_while_recording` is enabled so the cue finishes cleanly
/// right before system audio is muted, while the microphone is already
/// recording in parallel.
pub fn play_ready_ping_blocking() {
    if let Err(err) = play_ready_ping_inner() {
        debug!("Skipping voice-ready ping (output device unavailable): {err}");
    }
}

/// Play the soft ready ping asynchronously on a short-lived background thread.
pub fn play_ready_ping_async() {
    std::thread::spawn(play_ready_ping_blocking);
}

fn play_ready_ping_inner() -> Result<(), String> {
    let host = crate::audio_toolkit::get_cpal_host();
    let device = host
        .default_output_device()
        .ok_or_else(|| "no default output device".to_string())?;
    let default_config = device
        .default_output_config()
        .map_err(|e| format!("failed to query output config: {e}"))?;

    let sample_rate = default_config.sample_rate().0;
    let channels = default_config.channels() as usize;
    let sample_format = default_config.sample_format();
    let config: cpal::StreamConfig = default_config.into();

    let mono = Arc::new(synthesize_ready_ping(sample_rate));
    let cursor = Arc::new(AtomicUsize::new(0));
    let err_fn = |err| debug!("Voice-ready ping output stream error: {err}");

    let mono_clone = Arc::clone(&mono);
    let cursor_clone = Arc::clone(&cursor);

    let stream = match sample_format {
        SampleFormat::F32 => device.build_output_stream(
            &config,
            move |data: &mut [f32], _| {
                write_frames(data, channels, &mono_clone, &cursor_clone, |s| s);
            },
            err_fn,
            None,
        ),
        SampleFormat::I16 => device.build_output_stream(
            &config,
            move |data: &mut [i16], _| {
                write_frames(data, channels, &mono_clone, &cursor_clone, |s| {
                    (s.clamp(-1.0, 1.0) * i16::MAX as f32) as i16
                });
            },
            err_fn,
            None,
        ),
        SampleFormat::U16 => device.build_output_stream(
            &config,
            move |data: &mut [u16], _| {
                write_frames(data, channels, &mono_clone, &cursor_clone, |s| {
                    let norm = (s.clamp(-1.0, 1.0) * 0.5 + 0.5) * u16::MAX as f32;
                    norm as u16
                });
            },
            err_fn,
            None,
        ),
        other => return Err(format!("unsupported sample format: {other:?}")),
    }
    .map_err(|e| format!("failed to build output stream: {e}"))?;

    stream
        .play()
        .map_err(|e| format!("failed to start output stream: {e}"))?;

    // Wait just slightly past the waveform length so the final cosine tail
    // drains cleanly to silence before dropping the stream.
    let wait_ms = ((PING_DURATION_SECS * 1000.0).ceil() as u64) + 35;
    std::thread::sleep(Duration::from_millis(wait_ms));
    drop(stream);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn synthesized_ping_is_soft_bounded_and_click_free() {
        let samples = synthesize_ready_ping(48_000);
        assert!(samples.len() > 4_000 && samples.len() < 8_000);
        assert!(samples.iter().all(|s| s.is_finite()));

        // Click-free endpoints
        assert!(samples[0].abs() < 1e-4, "start sample should be ~0");
        assert!(
            samples[samples.len() - 1].abs() < 1e-4,
            "end sample should be ~0"
        );

        // Audible yet genuinely soft
        let peak = samples.iter().fold(0.0_f32, |acc, s| acc.max(s.abs()));
        assert!(peak > 0.02, "ping should be audible (peak={peak})");
        assert!(peak <= 0.12, "ping should stay very soft (peak={peak})");
    }
}
