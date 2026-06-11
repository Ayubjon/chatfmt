#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runCli, parseArgs } from '../src/cli.js';

function readInput(file) {
  if (file && file !== '-') return readFileSync(file, 'utf8');
  return readFileSync(0, 'utf8'); // fd 0 = stdin
}

function getVersion() {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
    return pkg.version;
  } catch {
    return '0.0.0';
  }
}

try {
  const argv = process.argv.slice(2);
  const opts = parseArgs(argv);
  // Help/version don't need any input.
  const needsInput = !opts.help && !opts.version;
  const input = needsInput ? readInput(opts.file) : '';
  process.stdout.write(runCli({ argv, input, version: getVersion() }));
} catch (err) {
  process.stderr.write(`chatfmt: ${err.message}\n`);
  process.exit(1);
}
