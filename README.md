# Logseq Agent Client

A chat-with-an-agent pane for [Logseq](https://logseq.com), modelled on
[`obsidian-agent-client`](https://github.com/Tristan-Workman/obsidian-agent-client)
and built into a resizable right pane using the technique from
[`logseq-vimeditor-plugin`](https://github.com/benjypng/logseq-vimeditor-plugin).

The plugin speaks the [Agent Client Protocol](https://github.com/zed-industries/agent-client-protocol)
over a tiny Node WebSocket bridge in [`sidecar/`](sidecar/) that spawns
`claude-agent-acp` (or any other ACP binary) and pipes ndjson back into the
plugin.

## Features (MVP)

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

Out of scope for this MVP: tool-call rendering, terminal output blocks, virtualised
message list, multi-agent picker, floating window, session fork, markdown export.
When the agent emits a tool call the chat shows a single italic
*"(agent is using tools…)"* note until the next text chunk arrives.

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

| key               | default                 | meaning                                                 |
| ----------------- | ----------------------- | ------------------------------------------------------- |
| `acpSidecarUrl`   | `ws://127.0.0.1:8765`   | Where the sidecar is listening.                         |
| `paneWidth`       | `480`                   | Updated automatically when you drag the resize handle.  |
| `mentionMaxChars` | `4000`                  | Per-mention truncation when expanding `@here`/`@[[…]]`. |
| `systemPrompt`    | (empty)                 | Optional prefix prepended to every conversation.        |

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

## License

MIT
