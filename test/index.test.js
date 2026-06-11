import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, detectFormat, FORMATS, toIR, fromIR } from '../src/index.js';

test('FORMATS lists the three supported providers', () => {
  assert.deepEqual([...FORMATS].sort(), ['anthropic', 'gemini', 'openai']);
});

test('detectFormat recognizes each provider payload', () => {
  assert.equal(detectFormat([{ role: 'user', content: 'hi' }]), 'openai');
  assert.equal(detectFormat({ contents: [] }), 'gemini');
  assert.equal(detectFormat({ systemInstruction: {}, contents: [] }), 'gemini');
  assert.equal(detectFormat({ system: 's', messages: [] }), 'anthropic');
});

test('convert turns OpenAI into Anthropic', () => {
  const out = convert(
    [
      { role: 'system', content: 'be brief' },
      { role: 'user', content: 'hello' },
    ],
    { from: 'openai', to: 'anthropic' },
  );
  assert.equal(out.system, 'be brief');
  assert.deepEqual(out.messages[0], { role: 'user', content: [{ type: 'text', text: 'hello' }] });
});

test('convert turns Anthropic into Gemini', () => {
  const out = convert(
    { system: 'go', messages: [{ role: 'user', content: 'hi' }] },
    { from: 'anthropic', to: 'gemini' },
  );
  assert.deepEqual(out.systemInstruction, { parts: [{ text: 'go' }] });
  assert.equal(out.contents[0].role, 'user');
});

test('convert auto-detects the source format when from is omitted', () => {
  const out = convert([{ role: 'user', content: 'yo' }], { to: 'gemini' });
  assert.equal(out.contents[0].role, 'user');
  assert.deepEqual(out.contents[0].parts, [{ text: 'yo' }]);
});

test('convert throws on an unknown target format', () => {
  assert.throws(() => convert([], { from: 'openai', to: 'cohere' }), /unknown.*format|cohere/i);
});

test('toIR and fromIR are exposed and compose into convert', () => {
  const ir = toIR([{ role: 'user', content: 'hi' }], 'openai');
  const out = fromIR(ir, 'anthropic');
  assert.equal(out.messages[0].content[0].text, 'hi');
});
