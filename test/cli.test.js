import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, runCli } from '../src/cli.js';

test('parseArgs reads --from/--to and short aliases', () => {
  assert.deepEqual(parseArgs(['-f', 'openai', '-t', 'gemini', 'in.json']), {
    from: 'openai',
    to: 'gemini',
    file: 'in.json',
    compact: false,
    help: false,
    version: false,
    detect: false,
  });
  assert.equal(parseArgs(['--to', 'anthropic']).to, 'anthropic');
  assert.equal(parseArgs(['--compact']).compact, true);
  assert.equal(parseArgs(['--help']).help, true);
});

test('runCli converts stdin JSON from openai to anthropic', () => {
  const input = JSON.stringify([
    { role: 'system', content: 'hi' },
    { role: 'user', content: 'yo' },
  ]);
  const out = runCli({ argv: ['--from', 'openai', '--to', 'anthropic'], input });
  const parsed = JSON.parse(out);
  assert.equal(parsed.system, 'hi');
  assert.equal(parsed.messages[0].content[0].text, 'yo');
});

test('runCli auto-detects the source format', () => {
  const out = runCli({ argv: ['--to', 'gemini'], input: '[{"role":"user","content":"hey"}]' });
  assert.equal(JSON.parse(out).contents[0].role, 'user');
});

test('runCli --detect prints just the detected format', () => {
  const out = runCli({ argv: ['--detect'], input: '{"contents":[]}' });
  assert.equal(out.trim(), 'gemini');
});

test('runCli throws a helpful error when --to is missing', () => {
  assert.throws(() => runCli({ argv: [], input: '[]' }), /--to is required/i);
});

test('runCli --help returns usage text', () => {
  const out = runCli({ argv: ['--help'], input: '' });
  assert.match(out, /Usage: chatfmt/);
});
