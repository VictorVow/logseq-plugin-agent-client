#!/usr/bin/env node
import { spawn } from 'node:child_process'

/**
 * Agent Client sidecar.
 *
 * Bridges WebSocket clients (the Logseq plugin renderer) to a locally-spawned
 * ACP agent over stdin/stdout, using newline-delimited JSON in both directions.
 *
 * Env vars:
 *   PORT     — bind port (default 8765)
 *   ACP_CMD  — command to spawn (default `claude-agent-acp`)
 *   ACP_ARGS — space-separated args (default '')
 *
 * Binds to 127.0.0.1 only — do NOT expose this on a LAN.
 */
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT ?? 8765)
const ACP_CMD = process.env.ACP_CMD ?? 'claude-agent-acp'
const ACP_ARGS = (process.env.ACP_ARGS ?? '').split(/\s+/).filter(Boolean)

const wss = new WebSocketServer({ host: '127.0.0.1', port: PORT })

wss.on('connection', (ws, req) => {
  const peer = req.socket.remoteAddress
  console.log(
    `[sidecar] connect from ${peer} — spawning ${ACP_CMD} ${ACP_ARGS.join(' ')}`,
  )

  let child
  try {
    child = spawn(ACP_CMD, ACP_ARGS, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    })
  } catch (err) {
    console.error(`[sidecar] spawn failed: ${err.message}`)
    ws.close(1011, `spawn failed: ${err.message}`)
    return
  }

  let buf = ''
  child.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8')
    let nl = buf.indexOf('\n')
    while (nl !== -1) {
      const line = buf.slice(0, nl)
      buf = buf.slice(nl + 1)
      nl = buf.indexOf('\n')
      const trimmed = line.trim()
      if (trimmed && ws.readyState === ws.OPEN) ws.send(trimmed)
    }
  })

  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[acp] ${chunk}`)
  })

  child.on('exit', (code, signal) => {
    console.log(`[sidecar] acp exited code=${code} signal=${signal}`)
    if (ws.readyState === ws.OPEN)
      ws.close(1011, `acp exited ${code ?? signal}`)
  })

  child.on('error', (err) => {
    console.error(`[sidecar] acp error: ${err.message}`)
    if (ws.readyState === ws.OPEN) ws.close(1011, `acp error: ${err.message}`)
  })

  ws.on('message', (data) => {
    try {
      const text = data.toString('utf8').trim()
      if (!text) return
      child.stdin.write(`${text}\n`)
    } catch (err) {
      console.error(`[sidecar] write to acp failed: ${err.message}`)
    }
  })

  ws.on('close', () => {
    console.log('[sidecar] ws closed — killing acp')
    try {
      child.kill('SIGTERM')
    } catch {
      /* ignore */
    }
  })
})

wss.on('listening', () => {
  console.log(`agent-client sidecar listening on ws://127.0.0.1:${PORT}`)
})

wss.on('error', (err) => {
  console.error(`[sidecar] ws server error: ${err.message}`)
  process.exit(1)
})

const shutdown = () => {
  console.log('[sidecar] shutting down')
  wss.close(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
