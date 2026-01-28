import { createBot, setupSession, startPolling, startWebhook, buildMenuKeyboard } from "./adapters/telegram";
import { createSessionStore } from "./core/session";
import { createGateway } from "./core/gateway";
import type { BotContext } from "./core/types";
import type { ClaudeClientConfig, SystemPromptConfig } from "./adapters/claude";
import { config } from "./config";

// Configuration from environment
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_DOMAIN = process.env.WEBHOOK_DOMAIN;
const WEBHOOK_PATH = process.env.WEBHOOK_PATH || "/webhook";
const PORT = parseInt(process.env.PORT || "3000", 10);
const ALLOWED_USER_IDS = process.env.ALLOWED_USER_IDS
  ? process.env.ALLOWED_USER_IDS.split(",").map((id) => parseInt(id.trim(), 10))
  : undefined;

// Build Claude client configuration from user config
function buildClaudeConfig(): ClaudeClientConfig {
  const systemPrompt: SystemPromptConfig = config.claude.systemPrompt ?? {
    type: "text",
    text: config.systemPrompt,
  };

  return {
    systemPrompt,
    mcpServers: config.claude.mcpServers ?? {},
    allowedTools: config.claude.allowedTools,
    disallowedTools: config.claude.disallowedTools ?? ["Bash", "Write", "Edit", "NotebookEdit"],
    permissionMode: config.claude.permissionMode ?? "dontAsk",
    cwd: config.claude.cwd ?? process.cwd(),
    maxTurns: config.claude.maxTurns ?? 20,
    maxBudgetUsd: config.claude.maxBudgetUsd ?? 1.0,
    includePartialMessages: config.claude.includePartialMessages ?? true,
  };
}

// Extract menu button texts for the keyboard
function getMenuButtonTexts(): string[][] {
  if (!config.menuButtons || config.menuButtons.length === 0) {
    return [];
  }
  return config.menuButtons.map((row) => row.map((btn) => btn.text));
}

async function main() {
  // Validate required environment variables
  if (!BOT_TOKEN) {
    console.error("Error: TELEGRAM_BOT_TOKEN environment variable is required");
    process.exit(1);
  }

  console.log(`Starting ${config.name}...`);

  // Initialize session store
  const sessionStore = createSessionStore({
    ttlMs: 24 * 60 * 60 * 1000, // 24 hours
  });

  // Create bot instance
  const bot = createBot({
    token: BOT_TOKEN,
    allowedUserIds: ALLOWED_USER_IDS,
  });

  // Setup session middleware
  setupSession(bot);

  // Create gateway for Claude integration
  const claudeConfig = buildClaudeConfig();
  const gateway = createGateway({
    claude: claudeConfig,
    sessionStore,
    showToolCalls: true,
    streamingThrottleMs: 500,
    toolEmojis: config.toolEmojis,
  });

  // Build menu keyboard from config
  const menuKeyboard = buildMenuKeyboard(getMenuButtonTexts());

  // Register command handlers
  bot.command("start", async (ctx) => {
    await ctx.reply(config.messages.welcome, { reply_markup: menuKeyboard });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply(config.messages.help);
  });

  // Register menu button handlers from config
  if (config.menuButtons) {
    for (const row of config.menuButtons) {
      for (const button of row) {
        bot.hears(button.text, async (ctx) => {
          if (button.handler === "help") {
            await ctx.reply(config.messages.help);
          } else if (button.prompt) {
            await gateway.sendPrompt(ctx as BotContext, button.prompt);
          } else if (button.handler) {
            // Custom handlers can be extended here
            console.log(`Custom handler triggered: ${button.handler}`);
          }
        });
      }
    }
  }

  // Handle callback queries (inline button presses)
  bot.on("callback_query", async (ctx) => {
    await gateway.handleCallback(ctx as BotContext);
  });

  // Handle regular text messages (forward to Claude)
  bot.on("text", async (ctx) => {
    await gateway.handleMessage(ctx as BotContext);
  });

  // Error handling
  bot.catch((err, ctx) => {
    console.error(`Error for ${ctx.updateType}:`, err);
  });

  // Start the bot
  if (WEBHOOK_DOMAIN) {
    await startWebhook(bot, WEBHOOK_DOMAIN, WEBHOOK_PATH, PORT);
  } else {
    startPolling(bot);
  }

  console.log("Bot is running!");
}

// Handle uncaught errors
process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

// Start the application
main().catch((error) => {
  console.error("Failed to start bot:", error);
  process.exit(1);
});
