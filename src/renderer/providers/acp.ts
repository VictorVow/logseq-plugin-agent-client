import type { AgentSettings } from '../../settings'
import type {
  ChatRequest,
  Provider,
  StreamEvent,
  ToolCall,
  ToolCallContent,
  ToolCallStatus,
} from './types'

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

interface RawToolCallShape {
  toolCallId?: string
  id?: string
  title?: string
  name?: string
  kind?: string
  status?: string
  rawInput?: unknown
  rawOutput?: unknown
  content?: unknown
}

const normaliseContent = (raw: unknown): ToolCallContent[] => {
  if (!Array.isArray(raw)) return []
  const out: ToolCallContent[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const obj = entry as Record<string, unknown>
    const type = typeof obj.type === 'string' ? obj.type : 'content'
    if (type === 'content') {
      const inner = obj.content as
        | { type?: string; text?: string }
        | undefined
      if (inner && typeof inner.text === 'string') {
        out.push({ type: 'content', text: inner.text })
      }
    } else if (type === 'diff') {
      const oldText =
        typeof (obj as { oldText?: string }).oldText === 'string'
          ? (obj as { oldText?: string }).oldText
          : ''
      const newText =
        typeof (obj as { newText?: string }).newText === 'string'
          ? (obj as { newText?: string }).newText
          : ''
      out.push({
        type: 'diff',
        text: `--- old\n${oldText}\n+++ new\n${newText}`,
      })
    } else if (type === 'terminal') {
      const terminalId =
        typeof (obj as { terminalId?: string }).terminalId === 'string'
          ? (obj as { terminalId?: string }).terminalId
          : undefined
      out.push({ type: 'terminal', terminalId })
    } else if (typeof obj.text === 'string') {
      out.push({ type, text: obj.text })
    }
  }
  return out
}

const coerceStatus = (s: unknown): ToolCallStatus => {
  if (s === 'in_progress' || s === 'completed' || s === 'failed') return s
  return 'pending'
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

  // Map of terminalId → toolCallId so we can route terminal output chunks.
  const terminalIdToCall = new Map<string, string>()
  let seqCounter = 0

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

    while (!done) {
      while (updates.length > 0) {
        const msg = updates.shift()
        if (!msg) continue
        if (msg.method === 'session/update') {
          const params = msg.params as
            | { update?: { sessionUpdate?: string } & Record<string, unknown> }
            | undefined
          const upd = params?.update
          if (!upd) continue
          const kind = upd.sessionUpdate
          if (kind === 'agent_message_chunk') {
            const content = upd.content as
              | { type?: string; text?: string }
              | undefined
            if (content?.type === 'text' && content.text) {
              yield { type: 'text-delta', delta: content.text }
            }
          } else if (kind === 'agent_thought_chunk') {
            const content = upd.content as
              | { type?: string; text?: string }
              | undefined
            if (content?.type === 'text' && content.text) {
              yield { type: 'thought', delta: content.text }
            }
          } else if (kind === 'tool_call') {
            const raw = upd as RawToolCallShape
            const id = raw.toolCallId ?? raw.id ?? `tc-${seqCounter}`
            const content = normaliseContent(raw.content)
            for (const c of content) {
              if (c.type === 'terminal' && c.terminalId) {
                terminalIdToCall.set(c.terminalId, id)
              }
            }
            const terminalContent = content.find((c) => c.type === 'terminal')
            const tc: ToolCall = {
              id,
              name: raw.title ?? raw.name ?? raw.kind ?? 'tool',
              kind: raw.kind,
              status: coerceStatus(raw.status),
              rawInput: raw.rawInput,
              rawOutput: raw.rawOutput,
              content,
              terminalId: terminalContent?.terminalId,
              terminal: '',
              seq: seqCounter++,
            }
            yield { type: 'tool-call', toolCall: tc }
          } else if (kind === 'tool_call_update') {
            const raw = upd as RawToolCallShape
            const id = raw.toolCallId ?? raw.id
            if (!id) continue
            const patch: Partial<ToolCall> = {}
            if (raw.status !== undefined) patch.status = coerceStatus(raw.status)
            if (raw.title) patch.name = raw.title
            if (raw.rawInput !== undefined) patch.rawInput = raw.rawInput
            if (raw.rawOutput !== undefined) patch.rawOutput = raw.rawOutput
            if (raw.content !== undefined) {
              const content = normaliseContent(raw.content)
              patch.content = content
              for (const c of content) {
                if (c.type === 'terminal' && c.terminalId) {
                  terminalIdToCall.set(c.terminalId, id)
                  patch.terminalId = c.terminalId
                }
              }
            }
            yield { type: 'tool-call-update', id, patch }
          } else if (kind === 'plan') {
            // Render plan updates as a synthetic tool call.
            const raw = upd as { entries?: unknown }
            const entries = Array.isArray(raw.entries) ? raw.entries : []
            const text = entries
              .map((e) => {
                if (!e || typeof e !== 'object') return ''
                const obj = e as { content?: string; status?: string }
                const status = obj.status ?? ''
                const mark =
                  status === 'completed'
                    ? '[x]'
                    : status === 'in_progress'
                      ? '[~]'
                      : '[ ]'
                return `${mark} ${obj.content ?? ''}`
              })
              .filter(Boolean)
              .join('\n')
            const id = 'plan'
            yield {
              type: 'tool-call',
              toolCall: {
                id,
                name: 'Plan',
                kind: 'think',
                status: 'in_progress',
                content: [{ type: 'content', text }],
                seq: seqCounter++,
              },
            }
          } else if (
            kind === 'terminal_output' ||
            kind === 'terminal_output_chunk'
          ) {
            const raw = upd as {
              terminalId?: string
              chunk?: string
              output?: string
            }
            const terminalId = raw.terminalId ?? ''
            const chunk = raw.chunk ?? raw.output ?? ''
            const callId = terminalIdToCall.get(terminalId) ?? terminalId
            if (chunk) yield { type: 'terminal-output', id: callId, chunk }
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
