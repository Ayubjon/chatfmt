import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, toIR, FORMATS } from '../src/index.js';

const OPENAI = [
  { role: 'system', content: 'You are concise.' },
  { role: 'user', content: 'Weather in Paris?' },
  {
    role: 'assistant',
    content: null,
    tool_calls: [
      { id: 'c1', type: 'function', function: { name: 'get_weather', arguments: '{"city":"Paris"}' } },
    ],
  },
  { role: 'tool', tool_call_id: 'c1', content: '{"tempC":18}' },
  { role: 'assistant', content: 'It is 18C in Paris.' },
];

// The IR is the source of truth; hopping through any provider must not change it
// (modulo synthetic tool-call ids, which Gemini does not carry).
function normalizeIds(conv) {
  return {
    system: conv.system,
    messages: conv.messages.map((m) => ({
      role: m.role,
      content: m.content.map((p) =>
        p.type === 'tool_use'
          ? { ...p, id: 'ID' }
          : p.type === 'tool_result'
            ? { ...p, toolUseId: 'ID', name: undefined }
            : p,
      ),
    })),
  };
}

test('IR is invariant across every single-hop conversion', () => {
  const baseIR = normalizeIds(toIR(OPENAI, 'openai'));
  for (const target of FORMATS) {
    const converted = convert(OPENAI, { from: 'openai', to: target });
    const hoppedIR = normalizeIds(toIR(converted, target));
    assert.deepEqual(hoppedIR, baseIR, `IR drifted after hop through ${target}`);
  }
});

test('IR survives a full openai -> anthropic -> gemini -> openai loop', () => {
  const a = convert(OPENAI, { from: 'openai', to: 'anthropic' });
  const g = convert(a, { from: 'anthropic', to: 'gemini' });
  const o = convert(g, { from: 'gemini', to: 'openai' });

  const start = normalizeIds(toIR(OPENAI, 'openai'));
  const end = normalizeIds(toIR(o, 'openai'));
  assert.deepEqual(end, start);
});
