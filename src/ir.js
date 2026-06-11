/**
 * Canonical intermediate representation (IR) for a chat conversation.
 *
 * Every provider format is parsed *into* this shape and emitted *out of* it,
 * so adding a provider is O(1): one parser + one emitter, no N x N matrix.
 *
 * Conversation:
 *   {
 *     system: string | null,      // merged system / developer instructions
 *     messages: Message[]
 *   }
 *
 * Message:
 *   { role: 'system' | 'user' | 'assistant' | 'tool', content: Part[] }
 *
 * Part is one of:
 *   { type: 'text', text }
 *   { type: 'image', mediaType, data }          // base64-encoded bytes
 *   { type: 'image', url }                        // remote URL
 *   { type: 'tool_use', id, name, input }         // assistant invokes a tool
 *   { type: 'tool_result', toolUseId, name?, content, isError? }
 *
 * `content` on a tool_result is an array of Parts (usually a single text part).
 */

export const ROLES = ['system', 'user', 'assistant', 'tool'];
export const PART_TYPES = ['text', 'image', 'tool_use', 'tool_result'];

/** @returns {object} */
export function text(value) {
  return { type: 'text', text: String(value ?? '') };
}

export function image({ mediaType, data, url }) {
  if (url) return { type: 'image', url };
  return { type: 'image', mediaType, data };
}

export function toolUse({ id, name, input }) {
  return { type: 'tool_use', id, name, input: input ?? {} };
}

export function toolResult({ toolUseId, name, content, isError }) {
  const parts = Array.isArray(content) ? content : [text(content)];
  const part = { type: 'tool_result', toolUseId, content: parts };
  if (name !== undefined) part.name = name;
  if (isError) part.isError = true;
  return part;
}

/**
 * Validate a conversation object. Throws a descriptive Error on the first
 * problem found; returns `true` when the shape is well-formed.
 */
export function validateConversation(conv) {
  if (conv === null || typeof conv !== 'object' || Array.isArray(conv)) {
    throw new Error('conversation must be a plain object');
  }
  if (!Array.isArray(conv.messages)) {
    throw new Error('conversation.messages must be an array');
  }
  conv.messages.forEach((msg, i) => {
    if (msg === null || typeof msg !== 'object') {
      throw new Error(`message[${i}] must be an object`);
    }
    if (!ROLES.includes(msg.role)) {
      throw new Error(`message[${i}] has unknown role "${msg.role}"`);
    }
    if (!Array.isArray(msg.content)) {
      throw new Error(`message[${i}].content must be an array of parts`);
    }
    msg.content.forEach((part, j) => {
      if (part === null || typeof part !== 'object') {
        throw new Error(`message[${i}].content[${j}] must be an object`);
      }
      if (!PART_TYPES.includes(part.type)) {
        throw new Error(
          `message[${i}].content[${j}] has unknown part type "${part.type}"`,
        );
      }
    });
  });
  return true;
}
