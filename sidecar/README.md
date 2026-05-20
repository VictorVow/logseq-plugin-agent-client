# Agent Client Sidecar

A small Node.js WebSocket → stdio bridge so the Logseq plugin (which runs in a
sandboxed browser iframe with no `child_process` access) can talk to a locally
installed [`claude-agent-acp`](https://www.npmjs.com/package/@zed-industries/claude-code-acp)
or any other [Agent Client Protocol](https://github.com/zed-industries/agent-client-protocol)
agent binary.

## Install

```sh
cd sidecar
bun install        # or: npm install
```

You'll also need an ACP-compatible agent on your `PATH`, e.g.:

```sh
npm install -g @zed-industries/claude-code-acp
```

## Run

```sh
node server.js
```

You should see:

```
agent-client sidecar listening on ws://127.0.0.1:8765
```

In Logseq, open the Agent Client settings and set:

- **Provider** → `acp`
- **ACP sidecar URL** → `ws://127.0.0.1:8765` (default)

Then open the pane and chat.

## Configuration

| env var    | default            | meaning                                              |
| ---------- | ------------------ | ---------------------------------------------------- |
| `PORT`     | `8765`             | WebSocket port (always binds to `127.0.0.1`).        |
| `ACP_CMD`  | `claude-agent-acp` | Command to spawn. Use an absolute path if not on `PATH`. |
| `ACP_ARGS` | (empty)            | Space-separated args appended to the spawn command.  |

Example: pin to a specific binary and verbose logs:

```sh
ACP_CMD=/usr/local/bin/claude-agent-acp ACP_ARGS="--log-level debug" node server.js
```

## Security

The server binds to **loopback only** (`127.0.0.1`). There is no auth — anyone
with local access can connect, so don't run it on a multi-user machine you don't
trust. Don't change the bind address unless you fully understand the risk.

## Run as a background service (Linux/systemd-user)

Create `~/.config/systemd/user/logseq-agent-client-sidecar.service`:

```ini
[Unit]
Description=Logseq Agent Client sidecar
After=default.target

[Service]
ExecStart=/usr/bin/node /absolute/path/to/sidecar/server.js
Restart=on-failure
Environment=ACP_CMD=claude-agent-acp

[Install]
WantedBy=default.target
```

Then:

```sh
systemctl --user daemon-reload
systemctl --user enable --now logseq-agent-client-sidecar
journalctl --user -u logseq-agent-client-sidecar -f
```

## Troubleshooting

- **`ENOENT: claude-agent-acp`** — the agent isn't on `PATH`. Install it or set `ACP_CMD` to an absolute path.
- **`acp exited 1` immediately** — run the binary in a separate terminal first to see its stderr. The sidecar also forwards stderr to its own stderr (prefixed `[acp]`).
- **Plugin shows "Could not connect to sidecar"** — confirm the sidecar is running and the URL in plugin settings matches the listening address.
- **Tool calls never render in the chat** — that's expected in the MVP. The provider emits a single "(agent is using tools…)" placeholder; the full tool-call UI is a follow-up.
