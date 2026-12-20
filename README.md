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
