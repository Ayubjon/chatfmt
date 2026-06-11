import { convert, detectFormat, FORMATS } from './index.js';

export const HELP = `Usage: chatfmt --to <format> [--from <format>] [file]

Convert an LLM chat message payload between provider wire formats.
Reads from a file argument or stdin; writes JSON to stdout.

Formats: ${FORMATS.join(', ')}

Options:
  -t, --to <format>     target format (required)
  -f, --from <format>   source format (auto-detected when omitted)
      --detect          print the detected source format and exit
      --compact         emit minified JSON (default is pretty-printed)
  -h, --help            show this help
  -v, --version         print version

Examples:
  chatfmt --from openai --to anthropic conversation.json
  cat conv.json | chatfmt --to gemini
  chatfmt --detect conv.json`;

export function parseArgs(argv) {
  const opts = {
    from: undefined,
    to: undefined,
    file: undefined,
    compact: false,
    help: false,
    version: false,
    detect: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '-f':
      case '--from':
        opts.from = argv[++i];
        break;
      case '-t':
      case '--to':
        opts.to = argv[++i];
        break;
      case '--detect':
        opts.detect = true;
        break;
      case '--compact':
        opts.compact = true;
        break;
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-v':
      case '--version':
        opts.version = true;
        break;
      default:
        if (!a.startsWith('-')) opts.file = a;
        break;
    }
  }
  return opts;
}

/**
 * Run the CLI against an in-memory input string and return the output string.
 * Pure (no I/O) so it can be unit-tested; bin/chatfmt.js wires up stdin/stdout.
 */
export function runCli({ argv, input, version = '0.1.0' }) {
  const opts = parseArgs(argv);
  if (opts.help) return HELP + '\n';
  if (opts.version) return version + '\n';

  const payload = JSON.parse(input);

  if (opts.detect) return detectFormat(payload) + '\n';

  if (!opts.to) throw new Error('--to is required (one of: ' + FORMATS.join(', ') + ')');
  if (!FORMATS.includes(opts.to)) {
    throw new Error(`unknown target format "${opts.to}" (one of: ${FORMATS.join(', ')})`);
  }

  const result = convert(payload, { from: opts.from, to: opts.to });
  return JSON.stringify(result, null, opts.compact ? 0 : 2) + '\n';
}
