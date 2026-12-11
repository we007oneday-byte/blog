---
title: 'Making inference backends replaceable: FDRI / FDRG in FrameDeck'
date: '2026.12.11'
category: 'engineering'
tags: ['FDRI', 'FDRG', 'Local inference', 'Architecture']
featured: true
summary: 'A local video platform should not bind its workflows, task state, and assets to one engine. How FrameDeck keeps semantics in the platform, turns capability into a contract, and treats resources as a vector.'
read: 14
order: 3
---

The easy shortcut in local AI video generation is to hard-code workflows, parameters, and task state against one engine’s interface. It ships fast and hurts later: the engine changes versions, changes its API, stops being maintained — and user projects break with it.

FrameDeck does the opposite. **The platform owns its own workflow semantics, assets, and task lifecycle first; which engine to plug in comes second.** Two layers make that concrete: FDIR (engine-independent inference orchestration) and FDRG (dynamic resource governance).

![FrameDeck FDRI / FDRG overview: input and state encoding, execution context and resource budget, the unified orchestration core, then backend execution and verified output](/blog/images/fdri-fdrg-architecture.png)

## 1. The problem is not the engine, it is the boundary

What makes a video generation task hard is not "call a model once". It is four things happening at the same time:

- A workflow has structure — nodes, ports, dependencies, parameters — and may be imported from ComfyUI.
- The same workflow may need to run on different backends: a local engine, another version of it, a future native kernel.
- One task consumes VRAM, host memory, disk, CPU and I/O. Any of them can kill it.
- A task may run for tens of minutes: it must be cancellable, observable, and explainable when it fails.

If all four are delegated to the engine, the platform is just a shell. So the first boundary is drawn here: **workflow semantics belong to the platform; execution details belong to the backend.**

## 2. FDIR: compile workflows into a verifiable DAG

FDIR is FrameDeck’s engine-independent workflow representation. What the user draws — or imports from ComfyUI — does not become a backend request directly. It is compiled first:

1. **Schema validation** — node types, port types and required parameters are checked up front; type mismatches fail here.
2. **Graph building** — the workflow becomes a versioned DAG with nodes, ports, edges and policies stored separately.
3. **Dependency checks** — missing models, missing assets and cycles are rejected at compile time instead of halfway through execution.

The compiled artifact is **versioned**. This is not pedantry: schemas evolve, and old projects must still open and still be explainable. A version tag lets us say "this project was saved under v1, some nodes need migration" instead of silently applying new semantics and producing something the user did not ask for.

Only after compilation does the DAG reach the scheduler, which cares about the READY queue, dependency order, backend filtering and route cost — none of which requires knowing what Tela or ComfyUI parameters look like.

## 3. Capability is not a boolean

The classic mistake is declaring capability too coarsely: the docs say "supports image-to-video", the user tries it, and discovers no first/last-frame support, no specific resolution, no cancellation. So FrameDeck requires every backend to publish a **Capability Manifest** with decidable fields:

| Dimension | What it declares |
| --- | --- |
| Operations | Supported operation types (T2V, first/last frame, reference material, …) |
| Model families | Which models or weight digests are usable |
| Parameters | Supported parameters, ranges, mutual exclusions |
| Resources | How VRAM and memory demand are estimated, peak characteristics |
| Lifecycle | Cancellation, checkpointing, recovery |
| Build | Backend build id, used to bucket resource profiles |

Compatibility is classified into four levels instead of true/false:

- **EXACT** — parameters and semantics map one-to-one.
- **ADAPTABLE** — semantically equivalent, but needs conversion (renames, default filling).
- **DEGRADED** — it runs, but loses quality or features; the user must be told in advance.
- **UNSUPPORTED** — it does not run, and is refused explicitly rather than "given a try".

The point of four levels: **every downgrade is explicit**. Better to say "this workflow can only run in degraded mode on the current backend" than to silently drop parameters and hand back something that looks successful but is not.

## 4. FDRG: resources are not one VRAM number

Resource governance tends to collapse into "check free VRAM, launch if it fits". On a target machine with 6 GB VRAM and 16 GB RAM, that fails, because peak demand comes from several directions.

![Hardware data flow: NVMe, host memory, PCIe and GPU VRAM, plus the telemetry-to-budget loop](/blog/images/hardware-dataflow.png)

FDRG treats resources as a vector:

- **Multi-source telemetry** — DXGI gives application-side budget, NVML gives device-side counters, plus Windows memory counters, CPU, disk space and I/O, and peaks reported by the backend. Every sample carries a timestamp, unit and quality flag; conflicting sources push the budget toward conservative values.
- **Upper-bound prediction** — profiles are bucketed by backend build, model digest, operation, precision, resolution, frame count and offload mode. Cold starts use a static bound with a safety factor; later samples are corrected with EWMA, variance and empirical quantiles.
- **Admission and atomic reservation** — before launch, validate the capability contract, asset integrity, quality limits and remaining budget, then reserve atomically. Otherwise two tasks that each "just fit" collectively blow the budget.
- **Pressure state machine** — NORMAL → WARM → PRESSURED → CRITICAL. The further right, the harder the action: throttle background tasks, reclaim idle components, pause auxiliary I/O, then block new tasks.
- **Tiered reclamation** — a KeepScore decides which caches are worth keeping; idle assets unload on timeout. "Clear everything" is not a strategy.

One frequently misunderstood point: **offload is not free VRAM**. It moves pressure to host memory and the PCIe path — the peak may simply relocate. Pinned RAM must be budgeted separately, not treated as ordinary pageable memory. Optimization has to look at the whole system, not squeeze one number.

## 5. Tasks must be explainable and deliverable

The task lifecycle follows one event spine:

```text
TASK_ACCEPTED → IR_VALIDATED → BACKEND_SELECTED → RESOURCE_RESERVED
→ BACKEND_STARTED → PROGRESS / CHECKPOINT_WRITTEN
→ OUTPUT_VALIDATED → RESULT_COMMITTED → RESOURCE_RELEASED
```

![Data interaction model: control plane, execution plane, persistence and output verification](/blog/images/data-interaction.png)

Control plane and execution plane are separate: the control service owns task snapshots, budgets, scheduling and event projection; the backend loads models and runs inference in its own process. A backend crash does not take the UI with it, and a busy UI does not stall a running task.

Delivery does three things that look redundant: output validation (existence, size, media probing, duration and frame count, SHA-256), atomic commit (write to staging, then move into the final outputs directory), and resource release as its own event. The reason is simple — **the user only cares whether the final file is correct**, and "should be fine" is not an answer.

Cross-backend recovery gets an explicit boundary too: recovery is **never assumed lossless**. It is allowed only when state compatibility has been verified; otherwise the task is re-run rather than delivering an artifact of unknown origin.

## 6. What this design refuses to do

- Never fake engine state. If the engine is not installed, the UI says undetected, not a fabricated "ready".
- Never use mock data to claim a real generation. Before model weights are available, integration status stays "waiting for weights".
- Never promise lossless import of arbitrary third-party nodes. Map what maps; keep the rest and mark it non-executable.
- Never turn compatibility into "it seems to run". Degradation belongs in the report.

## 7. Closing

FDIR and FDRG together solve one problem: **keeping the platform explainable in the worst case**. Engines can change, break, or stop being maintained — workflow semantics, asset ownership, task records and output verification stay on the platform side.

All of this is still an MVP skeleton; node editing and timeline are under active iteration. But the direction is settled: take the semantics back first, then improve performance and backend coverage.
