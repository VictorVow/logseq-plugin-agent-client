import type { AgentSettings } from '../../settings'
import type { ChatRequest, Provider, StreamEvent } from './types'

interface JsonRpcMessage {
  jsonrpc?: '2.0'
  id?: number | string
  method?: string
  params?: unknown
  result?: unknown
  error?: { code: number; message: string }
}

interface PromptContentBlockText {
  type: 'text'
  text: string
}

const PROTOCOL_VERSION = 1

class AcpConnection {
  private ws: WebSocket
  private nextId = 1
  private pending = new Map<number, (msg: JsonRpcMessage) => void>()
  private pushUpdate: ((msg: JsonRpcMessage) => void) | null = null
  readonly ready: Promise<void>

  constructor(url: string) {
    this.ws = new WebSocket(url)
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve())
      this.ws.addEventListener('error', () =>
        reject(new Error(`Could not connect to sidecar at ${url}`)),
      )
    })
    this.ws.addEventListener('message', (ev) => this.handleMessage(ev))
  }

  private handleMessage(ev: MessageEvent) {
    let msg: JsonRpcMessage
    try {
      msg = JSON.parse(
        typeof ev.data === 'string' ? ev.data : ev.data.toString(),
      )
    } catch {
      return
    }
    if (
      msg.id !== undefined &&
      (msg.result !== undefined || msg.error !== undefined)
    ) {
      const cb = this.pending.get(msg.id as number)
      if (cb) {
        this.pending.delete(msg.id as number)
        cb(msg)
        return
      }
    }
    this.pushUpdate?.(msg)
  }

  setUpdateHandler(fn: (msg: JsonRpcMessage) => void) {
    this.pushUpdate = fn
  }

  call<T>(method: string, params: unknown): Promise<T> {
    const id = this.nextId++
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params })
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, (msg) => {
        if (msg.error) reject(new Error(`${method}: ${msg.error.message}`))
        else resolve(msg.result as T)
      })
      this.ws.send(payload)
    })
  }

  notify(method: string, params: unknown) {
    this.ws.send(JSON.stringify({ jsonrpc: '2.0', method, params }))
  }

  close() {
    try {
      this.ws.close()
    } catch {
      /* ignore */
    }
  }
}

async function* streamAcp(
  settings: AgentSettings,
  req: ChatRequest,
): AsyncGenerator<StreamEvent> {
  let conn: AcpConnection
  try {
    conn = new AcpConnection(settings.acpSidecarUrl)
    await conn.ready
  } catch (err) {
    yield { type: 'error', message: (err as Error).message }
    return
  }

  const updates: JsonRpcMessage[] = []
  let resolveWait: (() => void) | null = null
  conn.setUpdateHandler((msg) => {
    updates.push(msg)
    resolveWait?.()
    resolveWait = null
  })

  try {
    await conn.call('initialize', {
      protocolVersion: PROTOCOL_VERSION,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } },
    })

    const sessionResult = await conn.call<{ sessionId: string }>(
      'session/new',
      {
        cwd: '/',
        mcpServers: [],
      },
    )

    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user')
    const promptBlocks: PromptContentBlockText[] = []
    if (req.systemPrompt)
      promptBlocks.push({ type: 'text', text: req.systemPrompt })
    if (lastUser) promptBlocks.push({ type: 'text', text: lastUser.content })

    const abort = () => {
      conn.notify('session/cancel', { sessionId: sessionResult.sessionId })
    }
    req.signal?.addEventListener('abort', abort, { once: true })

    const promptPromise = conn.call<{ stopReason?: string }>('session/prompt', {
      sessionId: sessionResult.sessionId,
      prompt: promptBlocks,
    })

    let done = false
    let toolNoticeYielded = false

    while (!done) {
      while (updates.length > 0) {
        const msg = updates.shift()
        if (!msg) continue
        if (msg.method === 'session/update') {
          const params = msg.params as
            | { update?: { sessionUpdate?: string; content?: unknown } }
            | undefined
          const upd = params?.update
          if (!upd) continue
          const kind = upd.sessionUpdate
          const content = upd.content as
            | { type?: string; text?: string }
            | undefined
          if (
            kind === 'agent_message_chunk' &&
            content?.type === 'text' &&
            content.text
          ) {
            yield { type: 'text-delta', delta: content.text }
          } else if (
            kind === 'agent_thought_chunk' &&
            content?.type === 'text' &&
            content.text
          ) {
            yield { type: 'thought', delta: content.text }
          } else if (
            kind === 'tool_call' ||
            kind === 'tool_call_update' ||
            kind === 'plan' ||
            kind === 'terminal_output'
          ) {
            if (!toolNoticeYielded) {
              toolNoticeYielded = true
              yield { type: 'tool-call', id: 'tool-notice', name: kind }
            }
          }
        }
      }

      const settled = await Promise.race([
        promptPromise.then(() => 'done' as const).catch(() => 'done' as const),
        new Promise<'tick'>((r) => {
          resolveWait = () => r('tick')
        }),
      ])
      if (settled === 'done') done = true
    }

    await promptPromise.catch(() => {
      /* swallow — error already reported via updates if relevant */
    })
    yield { type: 'done' }
  } catch (err) {
    yield { type: 'error', message: (err as Error).message }
  } finally {
    conn.close()
  }
}

export const createAcpProvider = (settings: AgentSettings): Provider => ({
  id: 'acp',
  chat: (req) => streamAcp(settings, req),
})
