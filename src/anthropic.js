/**
 * Anthropic Messages API <-> IR.
 *
 * The Anthropic "format" is the request payload: `{ system, messages }`.
 * Quirks handled here:
 *  - `system` is a top-level string (or array of text blocks), not a message.
 *  - tool results live as `tool_result` blocks inside a *user* message; the IR
 *    splits them into a dedicated `tool` message and the emitter coalesces
 *    adjacent same-role messages back into one user turn.
 *  - images use `source: { type: 'base64' | 'url', ... }`.
 */
import { text, image, toolUse, toolResult } from './ir.js';

function partsToText(parts) {
  return parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function systemToString(system) {
  if (system == null) return null;
  if (typeof system === 'string') return system;
  if (Array.isArray(system)) return system.map((b) => b.text ?? '').join('\n\n');
  return String(system);
}

function parseBlocks(content) {
  if (typeof content === 'string') return content === '' ? [] : [text(content)];
  const parts = [];
  for (const block of content) {
    switch (block.type) {
      case 'text':
        parts.push(text(block.text));
        break;
      case 'image': {
        const src = block.source ?? {};
        if (src.type === 'url') parts.push(image({ url: src.url }));
        else parts.push(image({ mediaType: src.media_type, data: src.data }));
        break;
      }
      case 'tool_use':
        parts.push(toolUse({ id: block.id, name: block.name, input: block.input }));
        break;
      case 'tool_result': {
        const inner =
          typeof block.content === 'string'
            ? [text(block.content)]
            : parseBlocks(block.content ?? []);
        parts.push(
          toolResult({ toolUseId: block.tool_use_id, content: inner, isError: block.is_error }),
        );
        break;
      }
      default:
        break;
    }
  }
  return parts;
}

export function fromAnthropic(payload) {
  const system = systemToString(payload.system);
  const out = [];
  for (const msg of payload.messages ?? []) {
    const parts = parseBlocks(msg.content);
    if (msg.role === 'assistant') {
      out.push({ role: 'assistant', content: parts });
      continue;
    }
    // user turn: separate tool_result parts from the rest.
    const toolParts = parts.filter((p) => p.type === 'tool_result');
    const rest = parts.filter((p) => p.type !== 'tool_result');
    if (toolParts.length) out.push({ role: 'tool', content: toolParts });
    if (rest.length || !toolParts.length) out.push({ role: 'user', content: rest });
  }
  return { system, messages: out };
}

function emitBlocks(parts) {
  const blocks = [];
  for (const p of parts) {
    if (p.type === 'text') {
      blocks.push({ type: 'text', text: p.text });
    } else if (p.type === 'image') {
      const source = p.url
        ? { type: 'url', url: p.url }
        : { type: 'base64', media_type: p.mediaType, data: p.data };
      blocks.push({ type: 'image', source });
    } else if (p.type === 'tool_use') {
      blocks.push({ type: 'tool_use', id: p.id, name: p.name, input: p.input ?? {} });
    } else if (p.type === 'tool_result') {
      const block = {
        type: 'tool_result',
        tool_use_id: p.toolUseId,
        content: emitBlocks(p.content),
      };
      if (p.isError) block.is_error = true;
      blocks.push(block);
    }
  }
  return blocks;
}

export function toAnthropic(conv) {
  const messages = [];
  for (const msg of conv.messages) {
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    const blocks = emitBlocks(msg.content);
    const last = messages[messages.length - 1];
    if (last && last.role === role) {
      last.content.push(...blocks);
    } else {
      messages.push({ role, content: blocks });
    }
  }
  const out = { messages };
  if (conv.system) out.system = conv.system;
  return out;
}
