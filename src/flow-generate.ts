/**
 * Reads the answer of POST /flows/generate. The endpoint answers with a
 * server-sent event stream, not a JSON flow: each event is one `data:` line
 * holding a JSON object with a `type`:
 *
 *   progress { message }   what the AI is doing
 *   text     { content }   the AI's own words, in pieces
 *   flow     { id, name }  the flow it saved as a draft
 *   error    { message, code }
 *   done                   the last event
 */

import { SociaHiveError } from './errors'
import { safeParseJson } from './transport'
import type { GeneratedFlow } from './types'

interface StreamEvent {
  type?: unknown
  message?: unknown
  content?: unknown
  id?: unknown
  name?: unknown
  code?: unknown
}

/** The `data` of each event in an event stream, parsed as JSON. Lines that are not JSON are skipped. */
export function parseEventStream(text: string): StreamEvent[] {
  const events: StreamEvent[] = []
  let data: string[] = []
  const flush = () => {
    if (data.length > 0) {
      const parsed = safeParseJson(data.join('\n'))
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) events.push(parsed as StreamEvent)
    }
    data = []
  }
  for (const line of text.split(/\r\n|\r|\n/)) {
    if (line === '') flush()
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  flush()
  return events
}

/**
 * The saved flow of a generate stream. A `flow` event means the flow was
 * saved, so it is returned even when an `error` event came before it.
 * Without one, the first `error` event is thrown; a stream with neither
 * throws `no_flow` with the AI's text as the message. Both errors carry
 * status 200: the stream itself was answered with 200.
 */
export function flowFromStream(text: string): GeneratedFlow {
  const status = 200
  let flow: { id: string; name: string } | undefined
  let error: { message: string; code?: string } | undefined
  let said = ''
  for (const event of parseEventStream(text)) {
    if (event.type === 'text' && typeof event.content === 'string') said += event.content
    else if (event.type === 'flow' && typeof event.id === 'string' && event.id) {
      flow = { id: event.id, name: typeof event.name === 'string' ? event.name : '' }
    } else if (event.type === 'error' && !error) {
      error = {
        message: typeof event.message === 'string' && event.message ? event.message : 'The flow could not be generated',
        code: typeof event.code === 'string' ? event.code : undefined,
      }
    }
  }
  if (flow) return { ...flow, text: said }
  if (error) throw new SociaHiveError(error.message, status, text, error.code ?? 'generation_failed')
  const reply = said.trim()
  throw new SociaHiveError(
    reply ? `No flow was generated. The AI answered: ${reply}` : 'No flow was generated',
    status,
    text,
    'no_flow',
  )
}
