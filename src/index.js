/**
 * chatfmt — convert LLM chat message arrays between provider wire formats.
 *
 * Every conversion routes through the canonical IR:
 *   provider A payload --(parse)--> IR --(emit)--> provider B payload
 */
import { fromOpenAI, toOpenAI } from './openai.js';
import { fromAnthropic, toAnthropic } from './anthropic.js';
import { fromGemini, toGemini } from './gemini.js';
import { validateConversation } from './ir.js';

export const FORMATS = ['openai', 'anthropic', 'gemini'];

const PARSERS = { openai: fromOpenAI, anthropic: fromAnthropic, gemini: fromGemini };
const EMITTERS = { openai: toOpenAI, anthropic: toAnthropic, gemini: toGemini };

/** Best-effort detection of a payload's provider format. */
export function detectFormat(input) {
  if (Array.isArray(input)) return 'openai';
  if (input && typeof input === 'object') {
    if ('contents' in input || 'systemInstruction' in input) return 'gemini';
    if ('messages' in input) return 'anthropic';
  }
  throw new Error('could not detect chat format; pass { from } explicitly');
}

/** Parse a provider payload into the canonical IR. */
export function toIR(input, format) {
  const parser = PARSERS[format];
  if (!parser) throw new Error(`unknown source format "${format}"`);
  const conv = parser(input);
  validateConversation(conv);
  return conv;
}

/** Emit a provider payload from the canonical IR. */
export function fromIR(conv, format) {
  const emitter = EMITTERS[format];
  if (!emitter) throw new Error(`unknown target format "${format}"`);
  validateConversation(conv);
  return emitter(conv);
}

/**
 * Convert a chat payload from one provider format to another.
 * @param {*} input  payload in the source format
 * @param {{from?: string, to: string}} opts  `from` auto-detected if omitted
 */
export function convert(input, { from, to } = {}) {
  const source = from ?? detectFormat(input);
  return fromIR(toIR(input, source), to);
}

export { fromOpenAI, toOpenAI, fromAnthropic, toAnthropic, fromGemini, toGemini };
export { validateConversation } from './ir.js';
