import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateConversation, ROLES, PART_TYPES } from '../src/ir.js';

test('validateConversation accepts a minimal conversation', () => {
  const conv = {
    system: null,
    messages: [
      { role: 'user', content: [{ type: 'text', text: 'hi' }] },
    ],
  };
  assert.equal(validateConversation(conv), true);
});

test('validateConversation rejects a non-object', () => {
  assert.throws(() => validateConversation(null), /conversation/i);
  assert.throws(() => validateConversation('nope'), /conversation/i);
});

test('validateConversation rejects messages that are not an array', () => {
  assert.throws(
    () => validateConversation({ messages: 'x' }),
    /messages must be an array/i,
  );
});

test('validateConversation rejects an unknown role', () => {
  assert.throws(
    () => validateConversation({ messages: [{ role: 'wizard', content: [] }] }),
    /unknown role/i,
  );
});

test('validateConversation rejects an unknown part type', () => {
  assert.throws(
    () =>
      validateConversation({
        messages: [{ role: 'user', content: [{ type: 'sploosh' }] }],
      }),
    /unknown part type/i,
  );
});

test('ROLES and PART_TYPES expose the known vocabulary', () => {
  assert.ok(ROLES.includes('system'));
  assert.ok(ROLES.includes('tool'));
  assert.ok(PART_TYPES.includes('text'));
  assert.ok(PART_TYPES.includes('tool_use'));
  assert.ok(PART_TYPES.includes('tool_result'));
  assert.ok(PART_TYPES.includes('image'));
});
