import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromOpenAI, toOpenAI } from '../src/openai.js';

test('fromOpenAI lifts system message into conversation.system', () => {
  const conv = fromOpenAI([
    { role: 'system', content: 'You are helpful.' },
    { role: 'user', content: 'Hi' },
  ]);
  assert.equal(conv.system, 'You are helpful.');
  assert.equal(conv.messages.length, 1);
  assert.deepEqual(conv.messages[0], {
    role: 'user',
    content: [{ type: 'text', text: 'Hi' }],
  });
});

test('fromOpenAI parses multimodal user content with an image url', () => {
  const conv = fromOpenAI([
    {
      role: 'user',
      content: [
        { type: 'text', text: 'what is this' },
        { type: 'image_url', image_url: { url: 'https://x/y.png' } },
      ],
    },
  ]);
  assert.deepEqual(conv.messages[0].content, [
    { type: 'text', text: 'what is this' },
    { type: 'image', url: 'https://x/y.png' },
  ]);
});

test('fromOpenAI parses assistant tool_calls into tool_use parts', () => {
  const conv = fromOpenAI([
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'call_1',
          type: 'function',
          function: { name: 'get_weather', arguments: '{"city":"Paris"}' },
        },
      ],
    },
  ]);
  assert.deepEqual(conv.messages[0].content, [
    { type: 'tool_use', id: 'call_1', name: 'get_weather', input: { city: 'Paris' } },
  ]);
});

test('fromOpenAI parses a tool role message into a tool_result', () => {
  const conv = fromOpenAI([
    { role: 'tool', tool_call_id: 'call_1', content: '15C and sunny' },
  ]);
  const part = conv.messages[0].content[0];
  assert.equal(conv.messages[0].role, 'tool');
  assert.equal(part.type, 'tool_result');
  assert.equal(part.toolUseId, 'call_1');
  assert.deepEqual(part.content, [{ type: 'text', text: '15C and sunny' }]);
});

test('toOpenAI emits system, text, tool_calls and tool messages', () => {
  const conv = {
    system: 'sys',
    messages: [
      { role: 'user', content: [{ type: 'text', text: 'hi' }] },
      {
        role: 'assistant',
        content: [
          { type: 'tool_use', id: 'c1', name: 'f', input: { a: 1 } },
        ],
      },
      {
        role: 'tool',
        content: [
          { type: 'tool_result', toolUseId: 'c1', content: [{ type: 'text', text: 'ok' }] },
        ],
      },
    ],
  };
  const out = toOpenAI(conv);
  assert.deepEqual(out[0], { role: 'system', content: 'sys' });
  assert.deepEqual(out[1], { role: 'user', content: 'hi' });
  assert.equal(out[2].role, 'assistant');
  assert.equal(out[2].tool_calls[0].function.name, 'f');
  assert.equal(out[2].tool_calls[0].function.arguments, '{"a":1}');
  assert.deepEqual(out[3], { role: 'tool', tool_call_id: 'c1', content: 'ok' });
});

test('OpenAI round-trips a multimodal + tool conversation', () => {
  const original = [
    { role: 'system', content: 'be brief' },
    {
      role: 'user',
      content: [
        { type: 'text', text: 'see this' },
        { type: 'image_url', image_url: { url: 'https://a/b.jpg' } },
      ],
    },
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        { id: 'c9', type: 'function', function: { name: 'look', arguments: '{}' } },
      ],
    },
    { role: 'tool', tool_call_id: 'c9', content: 'done' },
  ];
  const round = toOpenAI(fromOpenAI(original));
  assert.deepEqual(round, original);
});
