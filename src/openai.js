/**
 * OpenAI Chat Completions <-> IR.
 *
 * Notable quirks handled here:
 *  - `system` (and `developer`) messages are hoisted to conversation.system.
 *  - assistant `tool_calls[].function.arguments` is a JSON *string*.
 *  - tool results are their own `{ role: 'tool', tool_call_id, content }`.
 *  - user content may be a plain string or an array of typed parts.
 */
import { text, image, toolUse, toolResult } from './ir.js';

function partsToText(parts) {
  return parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function parseContent(content) {
  if (content == null) return [];
  if (typeof content === 'string') {
    return content === '' ? [] : [text(content)];
  }
  const parts = [];
  for (const item of content) {
    if (item.type === 'text') {
      parts.push(text(item.text));
    } else if (item.type === 'image_url') {
      const url = typeof item.image_url === 'string' ? item.image_url : item.image_url.url;
      if (url.startsWith('data:')) {
        const m = /^data:([^;]+);base64,(.*)$/.exec(url);
        if (m) {
          parts.push(image({ mediaType: m[1], data: m[2] }));
          continue;
        }
      }
      parts.push(image({ url }));
    } else if (item.type === 'input_text') {
      parts.push(text(item.text));
    }
  }
  return parts;
}

export function fromOpenAI(messages) {
  const systems = [];
  const out = [];
  for (const msg of messages) {
    if (msg.role === 'system' || msg.role === 'developer') {
      systems.push(typeof msg.content === 'string' ? msg.content : partsToText(parseContent(msg.content)));
      continue;
    }
    if (msg.role === 'tool') {
      out.push({
        role: 'tool',
        content: [toolResult({ toolUseId: msg.tool_call_id, content: msg.content })],
      });
      continue;
    }
    const content = parseContent(msg.content);
    if (msg.role === 'assistant' && Array.isArray(msg.tool_calls)) {
      for (const tc of msg.tool_calls) {
        let input = {};
        try {
          input = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          input = { _raw: tc.function.arguments };
        }
        content.push(toolUse({ id: tc.id, name: tc.function.name, input }));
      }
    }
    out.push({ role: msg.role, content });
  }
  return { system: systems.length ? systems.join('\n\n') : null, messages: out };
}

function emitContent(parts) {
  const visual = parts.filter((p) => p.type === 'text' || p.type === 'image');
  // A pure single text block collapses to a string (OpenAI's common shape).
  if (visual.length === 1 && visual[0].type === 'text') return visual[0].text;
  if (visual.length === 0) return null;
  return visual.map((p) => {
    if (p.type === 'text') return { type: 'text', text: p.text };
    const url = p.url ?? `data:${p.mediaType};base64,${p.data}`;
    return { type: 'image_url', image_url: { url } };
  });
}

export function toOpenAI(conv) {
  const out = [];
  if (conv.system) out.push({ role: 'system', content: conv.system });
  for (const msg of conv.messages) {
    if (msg.role === 'tool') {
      for (const part of msg.content) {
        if (part.type !== 'tool_result') continue;
        out.push({
          role: 'tool',
          tool_call_id: part.toolUseId,
          content: partsToText(part.content),
        });
      }
      continue;
    }
    if (msg.role === 'system') {
      out.push({ role: 'system', content: partsToText(msg.content) });
      continue;
    }
    const toolCalls = msg.content
      .filter((p) => p.type === 'tool_use')
      .map((p) => ({
        id: p.id,
        type: 'function',
        function: { name: p.name, arguments: JSON.stringify(p.input ?? {}) },
      }));
    const message = { role: msg.role, content: emitContent(msg.content) };
    if (toolCalls.length) message.tool_calls = toolCalls;
    out.push(message);
  }
  return out;
}
