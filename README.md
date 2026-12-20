# Org-SK

Org-SK is a simple, Markdown-native, text-file-based tool for notes and tasks.

It is built and run by a solo founder, free or cheap by default. The project
constitution lives at `.specify/memory/constitution.md` and is the highest
authority here — read it before making decisions about scope, format, storage,
privacy, or cost.

## What's in this repo

| Path | What it is |
| --- | --- |
| `.specify/memory/constitution.md` | Project constitution: the rules every change must follow. |
| `specs/` | Feature specifications, written in Markdown first. |
| `specs/001-github-notes-viewer/` | Spec for the first feature: a web app to read notes from a GitHub repo. |
| `apps/github-notes-viewer/` | That feature: a static two-pane reader (tree on the left, rendered note on the right). |
| `workers/proxy.ts` | A Cloudflare Worker that proxies GitHub OAuth and API calls. |
| `wrangler.toml` | Cloudflare Workers/Pages config for the app above. |

## GitHub Notes Viewer

A front-facing web app that lets you open a GitHub repo and read its Markdown
notes in a clean two-pane layout — a folder/file tree on the left, rendered
Markdown on the right. Notes are bookmarkable: opening one updates the URL.
Private repos can be read by signing in with GitHub OAuth.

Spec: `specs/001-github-notes-viewer/spec.md`.

### Run it locally

From `apps/github-notes-viewer/`:

```bash
npm run dev     # serve the static app at http://localhost:8788
npm run typecheck
```

Deploy (static app on Pages, Worker on the `/auth/*` and `/api/*` routes):

```bash
npm run deploy
```

GitHub OAuth credentials are set on the Worker as secrets, not in the repo:

```bash
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

## How development works

- Changes are proposed as Markdown specs first, then implemented.
- Every behavior change ships with a note explaining why.
- Review is a human act: a second person reads the diff and the note.
- No automated deployment; you decide when and how to ship.
- Tests, where they exist, are text files — readable, diffable, versioned.

## Coming from openspec? (cheatsheet)

If you're used to [openspec](https://openspec.dev), spec-kit (the convention this repo follows) will feel familiar — both are spec-driven and Markdown-native. But the shape is different: openspec has one `openspec` CLI with a propose → apply → archive lifecycle; spec-kit is a set of slash commands (`/speckit-*`, Claude Code skills) that each produce one artifact, with no list/apply/archive lifecycle at all.

### Your openspec flow, translated step by step

| You do this in openspec | Do this in spec-kit | Notes |
| --- | --- | --- |
| `/openspec-propose` | `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` | openspec's one-shot proposal (proposal + specs + design + tasks) is three separate commands here: **specify** writes `spec.md` (the what/why), **plan** writes `plan.md` plus `research.md`, `data-model.md`, `quickstart.md` (the how), **tasks** writes `tasks.md` (ordered, independently testable steps). Run them in that order. |
| Look at proposal, specs, design, tasks | `/speckit-analyze` + human read | `analyze` is a non-destructive cross-check of `spec.md` ↔ `plan.md` ↔ `tasks.md`: gaps, contradictions, drift between artifacts. Then you read the files yourself — review is a human act here. |
| — | `/speckit-clarify` | No openspec equivalent. Asks up to 5 targeted questions about underspecified parts of the spec and writes the answers back into `spec.md` (the "Clarifications" section you see in `specs/001-github-notes-viewer/spec.md`). |
| — | `/speckit-checklist` | No openspec equivalent. Generates a checklist for the feature — "unit tests for English": it tests whether your *requirements* are clear and complete, not whether the code works. Lives in `specs/<feature>/checklists/`. |
| `openspec list` | `ls specs/` | There is no list command. Every feature is a numbered directory: `specs/001-github-notes-viewer/`, `specs/002-.../`. The filesystem *is* the list. |
| `openspec apply` | `/speckit-implement` | Works `tasks.md` top to bottom, checking off each task (`- [ ]` → `- [x]`) as it goes. |
| `openspec archive` | *(nothing — and that's fine)* | spec-kit has no archive phase. Finished artifacts stay in `specs/NNN-feature/` forever as the record of what was built. The closest tool is `/speckit-converge`: it diffs the *current codebase* against spec/plan/tasks and appends any unbuilt work as new tasks — use it instead of archive when you suspect drift. |
| *(project config)* | `/speckit-constitution` | Creates or amends `.specify/memory/constitution.md`. In openspec the closest thing is project-level config; here the constitution is the supreme rulebook (Principles I–VIII) and every command must respect it. |

### Artifact mapping

| openspec | spec-kit (this repo) |
| --- | --- |
| `.openspec/` | `.specify/` (shared: constitution, templates, scripts) + `specs/NNN-feature/` (per-feature artifacts) |
| `changes/<id>/proposal.md` | no separate file — the intent goes into the header and User Stories of `spec.md` |
| `changes/<id>/specs/<capability>/spec.md` | `specs/NNN-feature/spec.md` |
| `changes/<id>/design.md` | `specs/NNN-feature/plan.md` (+ `research.md`, `data-model.md`, `contracts/`) |
| `changes/<id>/tasks.md` | `specs/NNN-feature/tasks.md` — format: `- [ ] T001 [P] [US1] Description with file path` (`[P]` = parallelizable, `[US1]` = which user story) |
| archived `specs/<capability>/spec.md` | the spec never moves — `specs/NNN-feature/spec.md` is permanent history |
| — | `specs/NNN-feature/quickstart.md`, `checklists/` — spec-kit extras with no openspec counterpart |

### The mental shifts

- **One command per artifact, not one command per phase.** `/openspec-propose` promises everything at once; here you run specify → plan → tasks and each one *must* finish before the next, because later artifacts are built from earlier ones.
- **No CLI binary.** The `openspec` tool doesn't exist here. `/speckit-*` are slash commands in Claude Code backed by scripts under `.specify/scripts/`; between commands you just edit the Markdown yourself.
- **No apply/archive lifecycle.** Nothing is "applied" or "archived" — artifacts are files on disk, status is visible in the checkboxes in `tasks.md`, and history is the directory listing of `specs/`.
- **More commands than you're used to, but optional ones.** `clarify`, `analyze`, `checklist`, and `converge` are quality gates you can skip; the core cycle is specify → plan → tasks → implement.
- **Constitution is supreme.** `.specify/memory/constitution.md` (v1.6.0) outranks every other doc — scope, format, storage, privacy, cost. `/speckit-plan` and `/speckit-implement` both check against it before proceeding.

