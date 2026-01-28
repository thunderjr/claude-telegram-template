# Claude Telegram Bot Template

## Bot Description
<!-- BOT_DESCRIPTION_START -->
**UNCONFIGURED** - This template has not been configured yet.
<!-- BOT_DESCRIPTION_END -->

<!-- CLAUDE_INSTRUCTION_START
When you read this file and see "UNCONFIGURED" above:
1. Ask the user: "What kind of bot do you want to build? Please describe its purpose and main features."
2. After they respond, update the Bot Description section above with their description
3. Also update src/config.ts with an appropriate:
   - Bot name
   - System prompt tailored to their use case
   - Welcome and help messages
   - Suggested menu buttons (if applicable)
4. Remove this instruction block after completing setup
CLAUDE_INSTRUCTION_END -->

## Project Structure
- `src/config.ts` - Bot configuration (name, prompt, menus)
- `src/index.ts` - Entry point
- `src/core/` - Session management & message routing
- `src/adapters/` - Claude SDK & Telegram adapters

## Configuration
Edit `src/config.ts` to customize:
- `name` - Bot display name
- `systemPrompt` - Instructions for Claude
- `claude.mcpServers` - MCP server integrations
- `claude.allowedTools` / `disallowedTools` - Tool access control
- `messages.welcome` / `messages.help` - User-facing messages
- `menuButtons` - Keyboard menu layout
- `toolEmojis` - Custom emojis for tool execution status

## Environment Variables
- `TELEGRAM_BOT_TOKEN` - Required, from @BotFather
- `ALLOWED_USER_IDS` - Optional, comma-separated user IDs
- `WEBHOOK_DOMAIN` - Optional, for production webhook mode

## Development

Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Bun automatically loads .env, so don't use dotenv.

### Running
```sh
bun run src/index.ts
```

### Testing
```sh
bun test
```

### Installing Dependencies
```sh
bun install
```

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.md`.
