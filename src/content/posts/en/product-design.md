---
title: 'From node graph to task canvas: seven product decisions behind FrameDeck'
date: '2026.12.11'
category: 'product'
tags: ['Product design', 'FrameDeck', 'Information architecture', 'Interaction']
featured: true
summary: 'ComfyUI asks users to wire up a VAE and a sampler. FrameDeck wants them to say "I need this shot". Node semantics, @ references, asset identity and a dark workbench — seven calls I had to make myself.'
read: 15
order: 2
---

FrameDeck is a local AI video workbench for Windows. After the product definition and the third prototype revision, the hard part was never "which model to plug in". It was a chain of design questions nobody answers for you: what actually sits on the canvas, whether connections stay, what identity a file has, how failure gets explained.

This is not a principles essay. It is a record of trade-offs, including why the alternatives were rejected.

## 1. Decide the people before the interface

Four kinds of users, with conflicting demands:

| Role | Main goal | What they really care about |
| --- | --- | --- |
| Newcomer | One sentence to a finished clip | Templates, defaults, device detection, plain-language errors |
| Advanced creator | Precise control over prompt, model, references | Visible parameters, reusable workflows, comparable runs |
| Editor | Assemble clips into a timeline | Scene order, in/out points, audio sync, export |
| Technical user | Manage models, debug failures | Diagnostics, logs, resource curves, configurable paths |

Newcomers want "don't make me choose". Advanced users want "let me choose everything". One default screen cannot serve both, so the resolution is **one canvas, two depths**: nodes are created with every parameter collapsed into a summary, and the full form only appears in the right-hand inspector. A beginner can finish the main flow without ever opening the inspector; an advanced user lives in it.

## 2. Decision one: the canvas holds tasks, not operators

A ComfyUI graph is elegant to engineers and hostile to creators: `Checkpoint Loader → CLIP Text Encode → KSampler → VAE Decode → Save Image`. Five nodes, and only the first and last relate to "what I want to make".

FrameDeck replaces the vocabulary entirely and keeps six node types:

| Node | Core inputs | Output | Runnable |
| --- | --- | --- | --- |
| `image.generate` | prompt, optional refs, capability params | image asset | yes |
| `video.generate` | prompt, refs, duration/frames/size | video asset | yes |
| `image.edit` | source image, prompt, edit params | edited image | yes |
| `video.edit` | source video, prompt, edit params | edited video | yes |
| `asset.image/video/audio/file` | asset_id | asset reference | no |
| `text.prompt` | text and @ refs | structured prompt | no |

The constraint is written into the spec: **no VAE, Sampler, CLIP or Text Encoder in the standard mode**. Those are not "advanced options", they belong to a different layer of abstraction and should never appear in a creation surface.

The cost is real: if someone wants to reproduce the exact sampler settings of a ComfyUI graph, FrameDeck cannot help. That capability is deliberately given up — exposing the bottom layer would turn the product into another ComfyUI skin.

## 3. Decision two: connections become optional

This is the most counter-intuitive call in the whole design.

In a node graph, no connection means no output. FrameDeck changes that: **task nodes own their input slots, filling them is enough to run, and a connection only expresses an optional dependency.**

- Task nodes show explicit empty slots — "add first frame / reference image" — not a bare port;
- Dragging output A onto slot B creates a tracked dependency that can be inspected, removed and traced;
- Deleting a node removes the canvas reference only, never the global asset, unless the user deletes the file in the library.

The canvas stops being a grammar you must learn first and becomes a table you can throw things onto. A newcomer can generate something in the first minute; a power user starts using dependencies in week two.

## 4. Decision three: no output node

The prototype had an `Output MP4` node. I deleted it.

Output is not a step in the flow, it is the run's result asset. Keeping an explicit output node carries a hidden tax: users must remember to attach one, or the result "goes nowhere". In reality the result should land in the asset library automatically and be written back to the node's result area.

One node fewer, and one fewer failure path: the state "ran successfully but had no output node" simply no longer exists.

## 5. Decision four: right-click is the only entry

Right-click on empty canvas opens the node picker at the pointer, in five FrameDeck-defined categories:

**Generate** (image, video) · **Edit** (image, video) · **Source** (image/video/audio/file) · **Text** (prompt fragment) · **Organise** (groups, later)

The picker supports search, recents and favourites, closes on `Esc`, and creates the node at canvas coordinates rather than viewport centre.

Keyboard behaviour is fixed alongside it:

- `Space` + drag to pan, `Ctrl` + wheel to zoom anchored at the pointer, `F` to fit;
- `Ctrl+Z` / `Ctrl+Shift+Z` to undo and redo, `Delete` to remove;
- **canvas shortcuts are disabled whenever a text field or dialog has focus** — skip this and typing a space starts panning the board.

## 6. Decision five: assets are global, identity is asset_id

Projects should not own files. The library owns files; projects hold references.

```
FrameDeckData/
├─ Projects/{project_id}/project.json
├─ AssetLibrary/Images/2026/12/11/{asset_id}_{safe_name}.png
├─ Cache/{Thumbnails,VideoProxies,Temp}
├─ Database/framedek.db
└─ Logs/{app,runtime,tasks}
```

Every asset carries `asset_id`, `sha256`, `relative_path` and `availability`. Paths move, display names change, `asset_id` does not — and that single fact is what makes the `@` reference possible.

Ingesting a generated result takes seven steps, and no step is allowed to leave a fake success behind:

1. the engine writes into `Cache/Temp`;
2. verify MIME, size, readability and metadata (dimensions, duration, codec);
3. compute SHA-256;
4. atomically move into the dated directory;
5. write the asset record;
6. write the reference back to the node;
7. update run status and logs.

What if the file gets moved externally? Mark it `missing`, block submission, offer relocation. **Never silently substitute a same-named file** — that is the most common disguise for data corruption.

## 7. Decision six: @ is a structured reference, not text

Typing `@` in a prompt opens the asset matcher; picking an item inserts a token with a thumbnail. It looks like a chat mention. Underneath it is not a string:

```json
{
  "version": 1,
  "segments": [
    { "type": "text", "text": "Let " },
    { "type": "asset_ref", "token_id": "tok_01", "asset_id": "a1f3…", "expected_media_type": "image" },
    { "type": "text", "text": " walk through a rainy street." }
  ]
}
```

The database stores segments, not `@Character A`. Renaming does not break the reference, two files with the same name cannot be confused, and cross-project reuse points at the right bytes.

Translation happens at the engine boundary. Tela's video API takes a `refs` array plus `<Picture 1>` markers, so:

```
Internal: Let @CharacterA walk through @SceneB.
Submit:   prompt = "Let <Picture 1> walk through <Picture 2>."
          refs   = ["…/a1f3_character-a.png", "…/b2d4_scene-b.png"]
```

**The UI never produces `<Picture N>`.** Index allocation belongs to the adapter, stable within a single run snapshot, and the `asset_id ↔ index` mapping has to be written into the task log — otherwise nobody can reconstruct what happened.

## 8. Decision seven: the state machine belongs to the platform

Tela returns its own status enums; the UI must not consume them directly. A normalisation layer sits in between:

```
draft → validating → ready → queued → submitting → running → succeeded → archived

branches: validating → blocked
          queued/running → cancel_requested → cancelled
          submitting/running → failed → retryable
          succeeded → output_missing
```

Paired with the **Run Snapshot**: the moment you hit generate, the `prompt_document`, the resolved prompt, every referenced `asset_id` and SHA-256, the `model_id`, parameters, Tela version and output directory are frozen. Editing node parameters afterwards does not rewrite history, and retry replays the snapshot instead of "whatever the form says now".

The practical payoff is simple: a retry that reproduces. A retry without a snapshot is just another gamble.

## 9. Visuals: a dark cinematic workbench, one theme only

FrameDeck ships dark only. That is not taste, it is the job: previews, thumbnails and the timeline are all about judging an image, and a bright surround drags your eye's adaptation point away.

Tokens are centralised, and page CSS cannot introduce unregistered colours:

| Use | Value |
| --- | --- |
| App background | `#0B0E14` |
| Sidebar | `#10141C` |
| Main panel | `#151A23` |
| Card / popover | `#1B2230` |
| Border | `#2B3545` |
| Primary text | `#E8EDF5` |
| Brand accent | `#718BFF` |

Sizes are fixed too: sidebar 224px (collapsible to 64), top bar 52, workspace title bar 48, inspector 304, status bar 26. Motion runs 120–180ms `ease-out`, interaction feedback never exceeds 220ms.

Explicitly banned: neon cyberpunk, glassmorphism, large gradients, random corner radii, per-page palettes, decorative particle motion. Those are fun in a personal project and permanently expensive in a production tool.

## 10. Four things deliberately not built

Non-goals say more about a product than the feature list:

1. **No cloud inference.** No login, no uploading prompts or footage; models local, tasks local, failure logs local.
2. **No accounts, no collaboration.** No team spaces in v1, therefore no permission model and no sync conflicts.
3. **No promise of 100% ComfyUI conversion.** UI JSON and API JSON are parsed on separate paths; unmapped nodes keep their original payload and are marked non-executable, never dropped silently.
4. **Not a professional NLE.** The timeline stops at scene ordering, in/out trimming, basic audio tracks and concatenated export; transitions, subtitles and grading come later.

Also written as constraints: no arbitrary Python nodes, no arbitrary filesystem access, no arbitrary shell from the front end. Tauri capabilities are minimal, and every path and argument is re-validated on the Rust side.

## 11. What this design does not solve yet

Three open problems, honestly:

**Progress cannot be invented.** When the engine gives no percentage, the UI shows "working" and elapsed time. That is a hard rule in the spec — fake progress destroys the credibility of every other status message once someone notices.

**ComfyUI mapping coverage.** Common nodes map; custom nodes can only be preserved. How much is enough depends on what real users' existing graphs look like, and there are not enough samples yet.

**VRAM and long clips.** 6GB can start a job and not finish it. That is a hardware fact, not a bug. The product can make the preflight accurate and the advice specific — lower resolution, fewer frames, switch to a quantised model — instead of claiming "minimum VRAM runs smoothly".

The design docs stop at the V1.1 review baseline and the code sits between milestones M1 and M2. But the seven decisions above will not change: they decide whether this is a workbench for creators, or ComfyUI wearing a coat.
