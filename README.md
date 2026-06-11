# chatfmt

> Convert LLM chat message arrays between **OpenAI**, **Anthropic**, and **Gemini** wire formats. Zero dependencies, no API key, CLI + library.

![chatfmt architecture](assets/architecture.svg)

You have a conversation saved in one provider's format and need it in another — to migrate an app, replay a logged conversation against a different model, or debug a request body. Doing this by hand is fiddly: each provider models **system prompts**, **multimodal content**, **tool calls**, and **tool results** differently. `chatfmt` does it for you, losslessly, through a single canonical intermediate representation.

```
OpenAI  ─┐                       ┌─►  OpenAI
Anthropic├──► canonical IR ──────┤    Anthropic
Gemini  ─┘   (parse)     (emit)  └─►  Gemini
```

Adding a provider is one parser + one emitter — never an N×N matrix of converters.

## Why not just an SDK?

Libraries like the Vercel AI SDK or LangChain abstract the conversation *away* behind their own client. `chatfmt` does the opposite: it takes a **raw payload you already have** (a logged request body, a fixture, an export) and re-emits it as another provider's **raw payload** — no client, no network, no keys. Perfect for migrations, test fixtures, and debugging.

## Install

```bash
npm install chatfmt
# or run without installing:
npx chatfmt --help
```

Requires Node.js ≥ 18. No transitive dependencies.

## CLI

```bash
# Convert an OpenAI conversation to Anthropic's Messages format
chatfmt --from openai --to anthropic conversation.json

# Pipe from stdin; source format is auto-detected when --from is omitted
cat conversation.json | chatfmt --to gemini

# Just tell me what format this is
chatfmt --detect conversation.json   # -> openai
```

![chatfmt terminal demo](assets/demo.svg)

```
Usage: chatfmt --to <format> [--from <format>] [file]

Options:
  -t, --to <format>     target format (required): openai | anthropic | gemini
  -f, --from <format>   source format (auto-detected when omitted)
      --detect          print the detected source format and exit
      --compact         emit minified JSON (default is pretty-printed)
  -h, --help            show this help
  -v, --version         print version
```

## Library

```js
import { convert, detectFormat, toIR, fromIR } from 'chatfmt';

const openai = [
  { role: 'system', content: 'You are concise.' },
  { role: 'user', content: 'Weather in Paris?' },
];

// One-shot conversion
const anthropic = convert(openai, { from: 'openai', to: 'anthropic' });
// { system: 'You are concise.', messages: [ { role: 'user', content: [ { type: 'text', text: 'Weather in Paris?' } ] } ] }

// Source format is optional — it can be detected
const gemini = convert(openai, { to: 'gemini' });

// Or work with the intermediate representation directly
const ir = toIR(openai, 'openai');
const back = fromIR(ir, 'anthropic');

detectFormat(openai); // 'openai'
```

## What gets converted

| Feature                    | OpenAI                         | Anthropic                       | Gemini                              |
| -------------------------- | ------------------------------ | ------------------------------- | ----------------------------------- |
| System prompt              | `system` / `developer` message | top-level `system`              | top-level `systemInstruction`       |
| Roles                      | `user` / `assistant`           | `user` / `assistant`            | `user` / `model`                    |
| Text content               | string or `text` parts         | `text` blocks                   | `text` parts                        |
| Images                     | `image_url` (URL or data URI)  | `image` (`base64` / `url`)      | `inlineData` / `fileData`           |
| Tool / function calls      | `tool_calls` (JSON-string args)| `tool_use` blocks               | `functionCall` parts                |
| Tool / function results    | `role: "tool"` message         | `tool_result` block in a turn   | `functionResponse` part             |

Provider quirks are normalized automatically — OpenAI's JSON-string tool arguments are parsed into objects, Anthropic's tool results (which live inside a user turn) are split out and re-merged, and Gemini's id-less function calls get synthetic ids on the way in and drop them on the way out.

## How it works

Every payload is **parsed** into a canonical IR — a normalized `{ system, messages }` shape where each message has a `role` and an array of typed `content` parts (`text`, `image`, `tool_use`, `tool_result`). Emitters turn that IR back into a provider's exact wire format. Because the IR is the single source of truth, the test suite asserts that a conversation's IR is **invariant** across any conversion hop (and across a full OpenAI → Anthropic → Gemini → OpenAI loop).

## Development

```bash
npm test   # node --test, zero dependencies
```

## License

[MIT](LICENSE) © 2026 Ayubjon

## Support

If this project is useful to you, you can support its development with a crypto tip — thank you!

**USDT — Ethereum (ERC-20):**

`0xad39bdf2df0b8dd6991150fcea0a156150ed19b8`

[View / verify on Etherscan](https://etherscan.io/address/0xad39bdf2df0b8dd6991150fcea0a156150ed19b8)

> Send only on the **Ethereum (ERC-20)** network.
