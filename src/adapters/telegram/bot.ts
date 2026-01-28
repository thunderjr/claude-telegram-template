import { Telegraf, session } from "telegraf";
import type { BotContext, BotSessionData } from "../../core/types";

export interface BotConfig {
  token: string;
  webhookDomain?: string;
  webhookPath?: string;
  allowedUserIds?: number[];
}

export function createBot(config: BotConfig): Telegraf<BotContext> {
  const bot = new Telegraf<BotContext>(config.token);

  // Middleware to check allowed users (if configured)
  if (config.allowedUserIds && config.allowedUserIds.length > 0) {
    bot.use((ctx, next) => {
      const userId = ctx.from?.id;
      if (!userId || !config.allowedUserIds!.includes(userId)) {
        return ctx.reply("Sorry, you are not authorized to use this bot.");
      }
      return next();
    });
  }

  // Error handling
  bot.catch((err, ctx) => {
    console.error(`Error for ${ctx.updateType}:`, err);
    ctx.reply("An error occurred. Please try again later.").catch(console.error);
  });

  return bot;
}

export function setupSession(bot: Telegraf<BotContext>): void {
  // Use Telegraf's built-in session middleware
  bot.use(session({
    defaultSession: (): BotSessionData => ({
      state: "idle",
      createdAt: new Date(),
      lastActivityAt: new Date(),
    }),
  }));

  // Update session metadata on each request
  bot.use((ctx, next) => {
    if (ctx.session) {
      ctx.session.chatId = ctx.chat?.id;
      ctx.session.userId = ctx.from?.id;
      ctx.session.lastActivityAt = new Date();
    }
    return next();
  });
}

export async function startPolling(bot: Telegraf<BotContext>): Promise<void> {
  console.log("Starting bot in polling mode...");
  await bot.launch();
  console.log("Bot started successfully");

  // Enable graceful stop
  const shutdown = () => {
    console.log("Shutting down bot...");
    bot.stop("SIGINT");
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

export async function startWebhook(
  bot: Telegraf<BotContext>,
  domain: string,
  path: string,
  port: number = 3000
): Promise<void> {
  console.log(`Starting bot in webhook mode on ${domain}${path}...`);

  await bot.launch({
    webhook: {
      domain,
      path,
      port,
    },
  });

  console.log("Bot webhook started successfully");

  // Enable graceful stop
  const shutdown = () => {
    console.log("Shutting down bot...");
    bot.stop("SIGINT");
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

export type { Telegraf };
