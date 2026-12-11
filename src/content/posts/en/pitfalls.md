---
title: 'Six mistakes I actually made while putting AI into desktop and mobile apps'
date: '2026.12.11'
category: 'notes'
tags: ['Field notes', 'Tauri', 'Android', 'Engineering']
featured: true
summary: 'Enough VRAM but the task still fails, a "finished" model download that is corrupt, an old TTS callback cutting off a new sentence, two very different ComfyUI JSON formats — none of these are algorithm problems.'
read: 12
order: 4
---

No architecture here, just scars. Every one of these happened in my own projects, and I only wrote them down after fixing them.

## 1. "Enough VRAM" and "finishes successfully" are different claims

My first resource check was simple: read free VRAM, launch if it exceeds the model’s requirement. On a 6 GB / 16 GB machine, tasks died halfway all the time.

Three reasons, none of which is plainly "not enough VRAM":

- **Different sources do not measure the same thing.** DXGI reports application-side video memory budget; NVML reports device-side counters. Under WDDM their accounting differs, so substituting one for the other gives badly wrong conclusions.
- **Pinned RAM needs its own budget.** It is locked into physical memory and cannot be estimated like ordinary pageable memory.
- **Offload only moves the peak.** VRAM headroom improves, while host memory pressure and PCIe transfer cost go up — often slower, and easier to get squeezed by other processes.

The fix was to treat resources as a vector (VRAM / host RAM / pinned / disk / CPU / I/O), budget each one, and admit based on the tightest constraint; conflicting sources fall back to conservative values. With atomic reservation, two tasks that each pass individually no longer enter together.

## 2. A "successful" model download that is corrupt

Model files are gigabytes, so resumable downloads are mandatory. What actually broke tasks were files that looked complete:

- An interrupted transfer leaves half a file with the wrong size.
- Archives contain `../` paths (zip slip), or an entry count that does not match expectations.
- Decompressed size explodes and fills the disk.
- Some required files are missing, and the failure only appears when loading the model — with an unreadable error.

The final design uses four layers: record the exact file size, verify SHA-256, check a required-file manifest, and constrain entry count plus total size during extraction with path normalization. Failed downloads keep a `.part` file. **A finished download is not an installed model** — only a verified one gets atomically swapped into place.

## 3. TTS interrupting itself

The Android voice-call pipeline is: record → offline ASR → model request → sentence-by-sentence TTS. One very typical bug appeared in the last step: **the previous playback callback cut off the sentence currently being spoken**.

TTS completion and error callbacks return asynchronously. When the user interrupts, re-asks, or the reply gets shorter, callbacks from old utterances arrive late. If the state machine only checks "playback finished → back to listening", it derails.

The fix is small but must be complete:

- Every spoken segment carries a unique `utteranceId`; callbacks from other sessions are dropped.
- Split on sentence-ending punctuation, hard-cut anything over 80 characters, so no single sentence blocks interruption for half a minute.
- On hang-up or interruption, explicitly `stop` and release instead of waiting for the queue to drain.
- Use `MODE_IN_COMMUNICATION` with audio focus; on Android 12+ switch routes via `setCommunicationDevice`, with a fallback for older versions.

The same class of bug shows up in audio routing: without explicitly enabling echo cancellation while recording and playing at once, call quality collapses.

## 4. ComfyUI’s UI JSON and API JSON are not the same file

"Import support" is easy to underestimate. ComfyUI exports at least two shapes:

- **UI JSON** — canvas layout, node positions, widget state; built for humans.
- **API JSON** — closer to the execution graph, with an entirely different node field structure.

Parsing only one shape produced "some files import, some do not". The fix was to detect format first, then branch, with explicit boundaries:

- Mappable nodes convert, with a compatibility report.
- Unmappable nodes are **kept and marked non-executable** — never silently dropped. Silent dropping is the worst outcome: the user thinks it ran, but a step is missing.
- Script nodes, Python nodes and plugins of unknown origin are not executed.
- No promise of lossless conversion for arbitrary third-party nodes.

## 5. "Time spent answering" is not trustworthy data

For an assessment platform, per-question timing seems obvious. In practice it misleads: a user switches to another app for ten minutes, comes back, and that question looks like deep thinking.

So collection has to be behavioural: active accumulated time per question, first appearance, first answer, number of selections, number of changes, and the option sequence (value plus a timestamp relative to exam start). Listening sections additionally track play count and accumulated playback duration per clip. Section-level timings are stored separately and cross-checked against per-question timings — a mismatch means the client reported something wrong.

Storage ends up three-layered: the full audit JSON on the submission, per-question and per-section tables, and a separate resume backup. Analysis reads aggregates first and drops to raw detail only when verifying.

## 6. AI output must not block the main flow

After submission the platform generates a paper brief and a mentor diagnosis, both model calls. The first version called them synchronously — a slow model made the scoring page spin, even though scoring itself is computed locally.

Going async is only half the fix; the states must be legible: `pending / running / done / failed`, retryable, and retrying never changes the score. A failed brief does not affect results or review. The mentor prompt reads the brief first, then the timing profile, using wrong-answer samples only for verification — which keeps the model from improvising.

In one line: **AI is an enhancement, not a dependency.** It may be slow or fail, but it must not drag down the features that do not need it.

## Closing

All six share one trait: they are not model-capability problems, they are problems of a system meeting the real world. Validation, budgets, state machines, declared boundaries — none of it feels rewarding to write, but skipping any one of them means a user hits a failure someday with no explanation.
