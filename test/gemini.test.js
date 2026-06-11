import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromGemini, toGemini } from '../src/gemini.js';

test('fromGemini reads systemInstruction and maps model -> assistant', () => {
  const conv = fromGemini({
    systemInstruction: { parts: [{ text: 'be terse' }] },
    contents: [
      { role: 'user', parts: [{ text: 'hi' }] },
      { role: 'model', parts: [{ text: 'hello' }] },
    ],
  });
  assert.equal(conv.system, 'be terse');
  assert.equal(conv.messages[0].role, 'user');
  assert.equal(conv.messages[1].role, 'assistant');
  assert.deepEqual(conv.messages[1].content, [{ type: 'text', text: 'hello' }]);
});

test('fromGemini parses inlineData into a base64 image', () => {
  const conv = fromGemini({
    contents: [
      { role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'ZZ' } }] },
    ],
  });
  assert.deepEqual(conv.messages[0].content[0], {
    type: 'image',
    mediaType: 'image/jpeg',
    data: 'ZZ',
  });
});

test('fromGemini maps functionCall to a tool_use part', () => {
  const conv = fromGemini({
    contents: [
      { role: 'model', parts: [{ functionCall: { name: 'getWeather', args: { city: 'NYC' } } }] },
    ],
  });
  const part = conv.messages[0].content[0];
  assert.equal(part.type, 'tool_use');
  assert.equal(part.name, 'getWeather');
  assert.deepEqual(part.input, { city: 'NYC' });
  assert.ok(part.id, 'a synthetic id is assigned');
});

test('fromGemini maps a functionResponse turn to a tool message', () => {
  const conv = fromGemini({
    contents: [
      {
        role: 'user',
        parts: [{ functionResponse: { name: 'getWeather', response: { temp: 15 } } }],
      },
    ],
  });
  assert.equal(conv.messages[0].role, 'tool');
  const part = conv.messages[0].content[0];
  assert.equal(part.type, 'tool_result');
  assert.equal(part.name, 'getWeather');
});

test('toGemini emits systemInstruction, model role and functionCall', () => {
  const conv = {
    system: 'sys',
    messages: [
      { role: 'assistant', content: [{ type: 'tool_use', id: 'i', name: 'f', input: { a: 1 } }] },
    ],
  };
  const out = toGemini(conv);
  assert.deepEqual(out.systemInstruction, { parts: [{ text: 'sys' }] });
  assert.equal(out.contents[0].role, 'model');
  assert.deepEqual(out.contents[0].parts[0], { functionCall: { name: 'f', args: { a: 1 } } });
});

test('Gemini round-trips a function call/response exchange', () => {
  const original = {
    systemInstruction: { parts: [{ text: 'go' }] },
    contents: [
      { role: 'user', parts: [{ text: 'weather?' }] },
      { role: 'model', parts: [{ functionCall: { name: 'getWeather', args: { city: 'NYC' } } }] },
      {
        role: 'user',
        parts: [{ functionResponse: { name: 'getWeather', response: { temp: 15 } } }],
      },
      { role: 'model', parts: [{ text: 'It is 15 degrees.' }] },
    ],
  };
  const round = toGemini(fromGemini(original));
  assert.deepEqual(round, original);
});
