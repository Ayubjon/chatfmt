/**
 * Google Gemini generateContent <-> IR.
 *
 * The Gemini "format" is the request payload: `{ systemInstruction, contents }`.
 * Quirks handled here:
 *  - roles are `user` / `model` (assistant maps to `model`).
 *  - `systemInstruction` is a top-level `{ parts: [{ text }] }`.
 *  - tool calls/results have NO ids; we synthesize ids on import (Gemini
 *    correlates by function name) and drop them on export.
 *  - `functionResponse.response` is an object; we serialize the IR text payload
 *    to/from JSON so cross-provider tool results survive the trip.
 */
import { text, image, toolUse, toolResult } from './ir.js';

function partsToText(parts) {
  return parts
    .filter((p) => p.type === 'text')
    .map((p) => p.text)
    .join('');
}

function systemToString(si) {
  if (si == null) return null;
  if (typeof si === 'string') return si;
  if (Array.isArray(si.parts)) return si.parts.map((p) => p.text ?? '').join('\n\n');
  return null;
}

export function fromGemini(payload) {
  const system = systemToString(payload.systemInstruction);
  const out = [];
  let callSeq = 0;
  for (const item of payload.contents ?? []) {
    const role = item.role === 'model' ? 'assistant' : 'user';
    const parts = [];
    const toolParts = [];
    for (const part of item.parts ?? []) {
      if (part.text != null) {
        parts.push(text(part.text));
      } else if (part.inlineData) {
        parts.push(image({ mediaType: part.inlineData.mimeType, data: part.inlineData.data }));
      } else if (part.fileData) {
        parts.push(image({ url: part.fileData.fileUri }));
      } else if (part.functionCall) {
        parts.push(
          toolUse({
            id: `gemini_call_${callSeq++}`,
            name: part.functionCall.name,
            input: part.functionCall.args ?? {},
          }),
        );
      } else if (part.functionResponse) {
        toolParts.push(
          toolResult({
            toolUseId: part.functionResponse.name,
            name: part.functionResponse.name,
            content: [text(JSON.stringify(part.functionResponse.response ?? {}))],
          }),
        );
      }
    }
    if (role === 'user' && toolParts.length) {
      out.push({ role: 'tool', content: toolParts });
      if (parts.length) out.push({ role: 'user', content: parts });
    } else {
      out.push({ role, content: parts });
    }
  }
  return { system, messages: out };
}

function toResponseObject(parts) {
  const raw = partsToText(parts);
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    /* not JSON; fall through */
  }
  return { result: raw };
}

function emitParts(parts) {
  const out = [];
  for (const p of parts) {
    if (p.type === 'text') {
      out.push({ text: p.text });
    } else if (p.type === 'image') {
      if (p.url) out.push({ fileData: { fileUri: p.url } });
      else out.push({ inlineData: { mimeType: p.mediaType, data: p.data } });
    } else if (p.type === 'tool_use') {
      out.push({ functionCall: { name: p.name, args: p.input ?? {} } });
    } else if (p.type === 'tool_result') {
      out.push({
        functionResponse: { name: p.name ?? p.toolUseId, response: toResponseObject(p.content) },
      });
    }
  }
  return out;
}

export function toGemini(conv) {
  const contents = [];
  for (const msg of conv.messages) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    const parts = emitParts(msg.content);
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push(...parts);
    } else {
      contents.push({ role, parts });
    }
  }
  const out = {};
  if (conv.system) out.systemInstruction = { parts: [{ text: conv.system }] };
  out.contents = contents;
  return out;
}
