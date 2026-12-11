---
title: 'SOFTSEEK: what an Android AI client looks like without a web wrapper'
date: '2026.12.11'
category: 'projects'
tags: ['SOFTSEEK', 'Android', 'Compose', 'Local first']
featured: true
summary: 'No WebView, no self-hosted backend, keys stay on device. SOFTSEEK treats native and local-first as hard constraints — the price is rebuilding everything by hand.'
read: 10
order: 3
---

Most third-party AI clients are wrappers: a web page inside a WebView, a floating button, and the browser does the rest. It works, but you get no system integration and no consistent experience.

SOFTSEEK (SK) takes the other road: **pure Android native, Kotlin + Jetpack Compose, no wrapper, no self-hosted backend, no data upload.** The price is straightforward — everything has to be implemented from scratch.

## Three hard constraints

These are not slogans; they are acceptance lines in the README, and reasons to reject a PR:

1. **No WebView.** Every screen is native Compose. No React Native, no Flutter, no web shell.
2. **No self-hosted backend.** The client talks directly to the provider you configure. No proxy, no relay, no shared keys, no "free quota".
3. **No data upload.** API keys, chats and memory pools stay on device; plaintext never touches disk.

Plus minimal permissions: requested per feature, and the microphone is declared optional — devices without one can still install.

## What is already built

### Local data and memory pools

Four Room tables (`memory_pool_blocks`, `memory_heap_nodes`, `message_attachments`, `memory_pool_config`) with cascading foreign keys, enum converters and exported schemas. Pools can be created, renamed, pinned, soft-deleted and restored. The cleanup engine is off by default; manual runs preview before confirming, with configurable thresholds, grace periods and pinned-item exclusion. Deleted items go to a recycle bin, and a daily worker permanently removes anything older than seven days.

Context assembly lives here too: system prompt, reverse-order truncation, reasoning stripped, images estimated at 384 tokens — then estimate drift is corrected against real usage.

### Keys and security

Keys are encrypted with Android Keystore AES/GCM, support multiple entries with notes, switching and deletion, and never appear in plaintext. Base URLs must be HTTPS; proxy and timeouts are configurable and apply on the next request.

### Multimodal input and parameters

PhotoPicker multi-select, EXIF rotation, long edge capped at 1568, JPEG 85, up to eight images, 100 MB cache ceiling. The model list is fetched from `/models`, cached, and any model ID can be typed manually. Model, reasoning effort and max output can be switched inside a conversation; parameter presets can be saved, applied and exported as JSON.

### Offline voice calls

The largest chunk of engineering: record → Vosk streaming Chinese ASR → streaming reply → system TTS sentence by sentence → back to listening.

The details all hurt once: resumable model download with SHA-256, zip-slip protection and atomic replacement; 16 kHz/16-bit/mono recording preferring `VOICE_COMMUNICATION` with echo cancellation when available; `MODE_IN_COMMUNICATION` plus audio focus; `setCommunicationDevice` on Android 12+ with a fallback for older versions; a foreground service with a persistent notification and a two-hour wake lock; proximity sensor dimming.

TTS is the easiest place to break: every segment carries an `utteranceId`, only callbacks from the current session are honoured, sentences split on terminal punctuation with an 80-character hard cut — otherwise the previous utterance's late callback cuts off the current one.

## Where it stands

**Alpha. Features, data structures and UI are all still moving.** Overall progress is roughly 66–68% by the task book — a workload number, not a usability number. Real-device validation of voice calls (echo, latency, interruption, long-session battery) is unfinished; import/export, full version coverage and release flow have not started.

`main` keeps a traceable stable baseline; the multi-protocol work (OpenAI-compatible / Anthropic Messages) and ten visual themes live on the `AlphaT` branch, not yet merged.

## Stack

Kotlin 2.0 + Jetpack Compose (Material3) + Hilt + Room + DataStore + Retrofit/OkHttp + kotlinx.serialization + Vosk + WorkManager; `minSdk 30`, `targetSdk 36`, JDK 21. The quality gate is `ktlintCheck`, `lintDebug` and `testDebugUnitTest` — currently 60 unit tests and zero lint issues.

## Why bother

Because "local first" is not a slogan, it is a series of concrete trade-offs: key encryption means writing a Keystore layer, offline voice means writing model management and a state machine, no wrapper means implementing every interaction yourself.

What you get back: it works offline, your data stays yours, and the experience matches the platform. A wrapper cannot offer any of the three.
