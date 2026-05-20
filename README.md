# Logseq Agent Client

A chat-with-an-agent pane for [Logseq](https://logseq.com), modelled on
[`obsidian-agent-client`](https://github.com/Tristan-Workman/obsidian-agent-client)
and built into a resizable right pane using the technique from
[`logseq-vimeditor-plugin`](https://github.com/benjypng/logseq-vimeditor-plugin).

The plugin speaks the [Agent Client Protocol](https://github.com/zed-industries/agent-client-protocol)
over a tiny Node WebSocket bridge in [`sidecar/`](sidecar/) that spawns
`claude-agent-acp` (or any other ACP binary) and pipes ndjson back into the
plugin.

## Table of contents

- [Features](#features)
- [Install (development)](#install-development)
- [Configure](#configure)
- [Run the ACP sidecar](#run-the-acp-sidecar)
- [How it works](#how-it-works)
- [DB graphs only](#db-graphs-only)
- [Ideas for future enhancements](#ideas-for-future-enhancements)
- [License](#license)

## Features

- Resizable right pane with persisted width (drag the left edge).
- Streaming chat — text deltas arrive incrementally from the agent.
- `@`-mentions for Logseq pages and blocks (with autocomplete), plus the
  virtual `@here` (current block) and `@page` (current page) tokens.
- Mention expansion at send time — page/block content is inlined as
  `<page>` / `<block>` XML tags before being sent to the model. The display
  keeps the original `@[[…]]` so the chat stays readable.
- Conversation history persisted to IndexedDB inside the iframe.
- Slash command **`/Ask agent about this block`** opens the pane and pre-fills
  the input with `@here `.
- Toolbar icon + command-palette entries to toggle the pane.
- **Tool-call rendering** — each tool call shows up as a collapsible card with
  status icon, kind, input, content, and raw output (instead of a single
  italic note).
- **Terminal output blocks** — stdout/stderr from `execute`-kind tool calls
  streams into a dark monospaced block attached to the originating call.
- **Virtualised message list** — only message bubbles near the viewport are
  mounted, so long sessions stay snappy. Toggleable via settings.
- **Multi-agent picker** — define multiple ACP backends in the `agents` JSON
  setting and switch between them per session via a header dropdown.
- **Floating window** — detach the pane from the right edge into a draggable,
  resizable floating window via the `⤢` header button.
- **Session fork** — every assistant message has a `⑂ fork` button that
  clones the conversation up to that point into a brand-new session.
- **Markdown export** — the `⇩ md` header button downloads the active session
  (including tool calls and terminal output) as a markdown file. Each message
  also has a `⧉ copy` button that copies its markdown form to the clipboard.

## Install (development)

```sh
bun install
bun run build
```

In Logseq → **Settings → Advanced → Developer mode**, then
**Settings → Plugins → Load unpacked plugin** and point at this repo root.

For HMR while you iterate, run `bun run dev` instead — `vite-plugin-logseq`
serves the assets straight into Logseq.

## Configure

Open the plugin's settings panel from Logseq's plugins list. The relevant keys:

| key               | default                       | meaning                                                            |
| ----------------- | ----------------------------- | ------------------------------------------------------------------ |
| `acpSidecarUrl`   | `ws://127.0.0.1:8765`         | Fallback sidecar URL when no `agents` entry matches.               |
| `agents`          | `[{id, label, url}, …]` JSON  | List of selectable ACP backends. Shown in the header picker.       |
| `defaultAgentId`  | `claude`                      | Which agent id new sessions start with.                            |
| `paneWidth`       | `480`                         | Updated automatically when you drag the resize handle.             |
| `mentionMaxChars` | `4000`                        | Per-mention truncation when expanding `@here`/`@[[…]]`.            |
| `systemPrompt`    | (empty)                       | Optional prefix prepended to every conversation.                   |
| `floatingMode`    | `false`                       | Detach the pane into a floating window. Toggle via the `⤢` button. |
| `floatingBounds`  | `{x, y, width, height}` JSON  | Updated automatically when you drag/resize the floating window.    |
| `virtualised`     | `true`                        | Only mount visible message bubbles (recommended for long sessions). |

## Run the ACP sidecar

```sh
cd sidecar
bun install
node server.js
```

See [`sidecar/README.md`](sidecar/README.md) for full instructions, including
`PORT` / `ACP_CMD` / `ACP_ARGS` overrides and an optional systemd-user unit.

## How it works

```
Logseq main window
  └─ plugin iframe (React renderer)
       ├─ ChatPanel UI
       ├─ AcpSidecarProvider ──► WebSocket ──► localhost:8765
       └─ IndexedDB (session history)

User-run sidecar (separate Node process)
  ws://127.0.0.1:8765 ◄──► claude-agent-acp (stdio, ndjson)
```

The right pane is built by injecting a flex-row CSS rule into Logseq's `<body>`
(see `src/pane.ts`) and pinning the plugin's iframe at a fixed pixel width with
`logseq.setMainUIInlineStyle`. The resize handle in the iframe posts `resize-live`
and `resize-commit` messages to the parent window via `postMessage`. The parent
re-applies the style live and persists the final width with
`logseq.updateSettings`.

## DB graphs only

This plugin targets Logseq's DB-graph mode. File-based graphs are not supported —
the mention resolver's data-access calls assume DB-graph API shapes.

## Ideas for future enhancements

A grab-bag of things that would round out the experience but aren't built yet.
Listed by area so contributors can pick something self-contained.

### Conversation UX

- **Inline message editing** — edit a past user message and replay from there
  (re-uses the same machinery as session fork).
- **Regenerate response** — re-run the last user turn against the agent without
  having to retype it.
- **Per-tool-call cancel** — let the user reject a specific pending tool call
  via the ACP `session/cancel` plus a tool-call id filter.
- **Approval prompts** — surface ACP `permission/request` updates as a UI
  prompt instead of letting the sidecar auto-approve.
- **Search across sessions** — full-text search over the IndexedDB-stored
  history, with hit highlighting.
- **Pinned / starred sessions** — keep a few important conversations at the
  top of the history list.
- **Auto-titling via the agent** — ask the model for a 4-word title after the
  first reply instead of using the truncated first prompt.

### Logseq integration

- **Insert reply into a block** — slash-command / context-menu action to paste
  the latest assistant text (or a selected message) as child blocks under the
  current block.
- **`/Continue from selection`** — start a new chat with the highlighted text
  as the user message.
- **Push-to-Logseq for tool outputs** — when a tool emits structured content
  (e.g. file contents, diff), offer a one-click "save to a new page" action.
- **File-based graph support** — fix the mention resolver so it doesn't depend
  on DB-graph-only API shapes (currently called out as a hard limitation).
- **Backlink injection** — when a session is forked or exported, drop a
  reference block into the originating Logseq block so the conversation can
  be found from the graph.

### Multi-agent & sessions

- **Per-agent default system prompts** — extend the `agents` JSON with an
  optional `systemPrompt`; the current global `systemPrompt` becomes a
  fallback.
- **Session templates** — saveable starter system prompts + initial messages
  (e.g. "code reviewer", "logseq tutor").
- **Compare mode** — send the same prompt to two agents side-by-side and
  diff their responses.
- **Session merging** — pull selected assistant messages from one session
  into another (counterpart to fork).

### Tool calls & rendering

- **Diff renderer** — turn `diff`-type tool content into a proper red/green
  diff view instead of a plain monospaced block.
- **Image / resource content blocks** — ACP allows binary content; render
  inline thumbnails for image-type tool outputs.
- **Tool-call timing** — track elapsed time per tool call (start → completed)
  and show it next to the status badge.
- **Token / cost meter** — surface the `usage` block from `done` events as a
  small badge under the response.
- **Syntax-highlighted code** — feed `<pre><code class="language-…">` blocks
  through Prism or Shiki so streamed code is highlighted incrementally.

### Performance & reliability

- **Streaming JSON parser** — the WebSocket bridge currently expects full
  newline-delimited messages; switching to a streaming parser would tolerate
  large tool outputs better.
- **Background reconnect** — auto-reconnect to the sidecar with backoff when
  the WebSocket drops mid-stream, instead of surfacing an error.
- **Bounded session storage** — eviction policy (LRU by size) for IndexedDB
  to keep huge transcripts from filling browser storage.
- **Web Worker for markdown** — move `marked` parsing off the main thread for
  very long messages.

### Floating window polish

- **Snap-to-edges** — when dragging near a screen edge, snap to half-screen
  or full-height profiles.
- **Always-on-top toggle** — pin the floating window above other Logseq
  modals.
- **Multiple floating panes** — independent windows for different sessions
  (requires lifting the iframe singleton).

### Export & sharing

- **Logseq page export** — alternative to the markdown download, write the
  session into a fresh Logseq page with proper block structure.
- **Shareable transcript link** — POST the markdown export to a paste service
  (Gist / 0x0.st) and copy the link, gated behind user consent.
- **PDF / HTML export** — for sharing with people who don't run Logseq.

### Developer experience

- **Unit tests** — `mentions/parser`, the markdown exporter, and the virtual
  list math are all pure functions and good first test targets.
- **CI build** — wire `bunx biome check` + `tsc --noEmit` + `vite build`
  into a GitHub Action so PRs are auto-verified.
- **Sidecar protocol mock** — a recorded fixture of an ACP session that the
  renderer can replay in dev to iterate on UI without a live model.

## License

MIT
