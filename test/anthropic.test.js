import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromAnthropic, toAnthropic } from '../src/anthropic.js';

test('fromAnthropic reads top-level system and text blocks', () => {
  const conv = fromAnthropic({
    system: 'be nice',
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
  });
  assert.equal(conv.system, 'be nice');
  assert.deepEqual(conv.messages[0], {
    role: 'user',
    content: [{ type: 'text', text: 'hi' }],
  });
});

test('fromAnthropic accepts string content shorthand', () => {
  const conv = fromAnthropic({ messages: [{ role: 'user', content: 'yo' }] });
  assert.deepEqual(conv.messages[0].content, [{ type: 'text', text: 'yo' }]);
});

test('fromAnthropic parses base64 image blocks', () => {
  const conv = fromAnthropic({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
        ],
      },
    ],
  });
  assert.deepEqual(conv.messages[0].content[0], {
    type: 'image',
    mediaType: 'image/png',
    data: 'AAAA',
  });
});

test('fromAnthropic splits tool_result blocks into a tool message', () => {
  const conv = fromAnthropic({
    messages: [
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'tu1', content: 'sunny', is_error: false },
        ],
      },
    ],
  });
  assert.equal(conv.messages[0].role, 'tool');
  const part = conv.messages[0].content[0];
  assert.equal(part.type, 'tool_result');
  assert.equal(part.toolUseId, 'tu1');
  assert.deepEqual(part.content, [{ type: 'text', text: 'sunny' }]);
});

test('toAnthropic hoists system and coalesces tool result into a user turn', () => {
  const conv = {
    system: 'sys',
    messages: [
      {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 't1', name: 'f', input: { a: 1 } }],
      },
      {
        role: 'tool',
        content: [{ type: 'tool_result', toolUseId: 't1', content: [{ type: 'text', text: 'ok' }] }],
      },
    ],
  };
  const out = toAnthropic(conv);
  assert.equal(out.system, 'sys');
  assert.equal(out.messages[0].role, 'assistant');
  assert.deepEqual(out.messages[0].content[0], {
    type: 'tool_use',
    id: 't1',
    name: 'f',
    input: { a: 1 },
  });
  assert.equal(out.messages[1].role, 'user');
  assert.equal(out.messages[1].content[0].type, 'tool_result');
  assert.equal(out.messages[1].content[0].tool_use_id, 't1');
});

test('Anthropic round-trips a tool_result + text user turn', () => {
  const original = {
    system: 'brief',
    messages: [
      {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'x', content: [{ type: 'text', text: 'r' }] },
          { type: 'text', text: 'thanks' },
        ],
      },
    ],
  };
  const round = toAnthropic(fromAnthropic(original));
  assert.deepEqual(round, original);
});
