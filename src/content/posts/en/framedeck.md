---
title: 'FrameDeck: pulling local AI video generation into one workbench'
date: '2026.12.11'
category: 'projects'
tags: ['FrameDeck', 'Tauri', 'Rust', 'Local AI']
featured: true
summary: 'Scripts, storyboards, assets, generation tasks, a timeline and export normally live in five different tools. FrameDeck puts them in one Windows workbench — without binding your project to a single engine.'
read: 11
order: 1
---

Video generation tooling is fragmented by default: prompts in a notes app, storyboards in a spreadsheet, assets in folders, models inside a workflow tool, queue status in a browser tab. One generation means switching windows five times and remembering which model and which parameters you used last time.

FrameDeck (帧导台) attacks exactly that fragmentation: scripts, scenes, storyboards, assets, generation tasks, timeline and export, in one local desktop workbench.

## What it is

> A local AI video workstation for Windows: projects, models, tasks and hardware stay on your machine, and inference runs in a separate engine process.

It is not a thin front end for a cloud service, and not a reskinned node editor. The core object is a **project**: it stores script, scenes, storyboards, assets and generation history. A canvas organises node relationships, the director desk handles preview and timeline, and a task centre owns queue, progress, cancellation, retry and history.

## Why not "front end + cloud"

Three practical reasons:

1. **Cost.** Per-generation pricing makes iteration expensive. Local inference has near-zero marginal cost once the GPU exists.
2. **Continuity.** Cloud platforms change prices, models and APIs — or shut down. User projects should not break with them.
3. **Diagnosability.** A cloud failure gives you "task failed". Locally you get logs, VRAM curves, engine exit codes and stage checkpoints.

## Architecture: four layers and one boundary

```text
Vue 3 + TypeScript      UI, canvas, director desk, task views
        ↕ Tauri IPC     Command + Event
Rust Core               command orchestration, task state machine, persistence, hardware probing
        ↕ Engine Adapter
Tela / FFmpeg / SQLite  inference, media handling, local data
```

Constraints I set for myself:

- No `invoke` inside components; every IPC call goes through one `services/tauri` outlet.
- Every backend command returns an `ApiResult<T>` envelope, identical shape on success and failure.
- Modules talk only through defined contracts; components never read the database directly.
- The engine is an **optional external dependency**, managed by an adapter that owns install, process, task and result handling.

That last point is what keeps the project maintainable: Tela can upgrade, change versions, or be unavailable, and the platform's workflow semantics, assets and task records are unaffected.

## What runs today

| Scope | State |
| --- | --- |
| Tauri 2 + Vue 3 + Rust skeleton, SQLite migrations | Done |
| Creation workbench, project creation and entry | MVP done |
| Settings, storage paths, engine and model configuration | MVP done |
| Model library (Hugging Face / ModelScope) and downloads | MVP done |
| Task centre, logs and diagnostics | MVP done |
| Tela install and detection (`doctor` / `serve`) | Real path done |
| Infinite canvas and node editing | In progress |
| Director desk and timeline | In progress |
| ComfyUI workflow import | In progress |
| Real end-to-end generation | Waiting for weights |

That last row is deliberate: the dev machine is missing the ~27.86 GB minimum INT4 weight set, so the status stays "waiting for weights" instead of claiming support. Same rule for detection: no engine, no "ready" badge.

## Stack

- **Shell**: Tauri 2 (Windows window, IPC, file pickers, permission boundary)
- **Front end**: Vue 3 + TypeScript + Tailwind + in-house components, Pinia for state
- **Service layer**: Rust (orchestration, task state machine, process management, hardware probing)
- **Data**: SQLite (rusqlite bundled) with a migration skeleton
- **Media**: FFmpeg / FFprobe (external)
- **Inference**: Tela (optional, externally installed, behind an adapter)

## Boundaries

FrameDeck does not ship model weights, does not bundle an inference engine, and does not upload user projects. ComfyUI import is explicitly not lossless: mappable nodes convert with a compatibility report, unmappable nodes stay but are marked non-executable, and script nodes are never executed.

For the design details, read [Making inference backends replaceable](/blog/en/posts/fdri-fdrg/).
