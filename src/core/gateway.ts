import type { CallbackQuery, Message } from "telegraf/types";
import { ClaudeClient, type ClaudeClientConfig, type ClaudeEvent, type Question } from "../adapters/claude";
import {
  buildQuestionKeyboard,
  formatToolExecution,
  formatError,
  splitLongMessage,
  escapeMarkdownV2,
} from "../adapters/telegram";
import { SessionStore } from "./session";
import type { BotContext, CallbackData, PendingQuestion } from "./types";
import { decodeCallbackData } from "./types";

// Type guard for data callback queries
function isDataCallbackQuery(query: CallbackQuery): query is CallbackQuery.DataQuery {
  return "data" in query;
}

export interface GatewayOptions {
  /** Claude client configuration */
  claude: ClaudeClientConfig;
  /** Session store instance */
  sessionStore: SessionStore;
  /** Throttle time for streaming message updates (ms) */
  streamingThrottleMs?: number;
  /** Show tool execution status messages */
  showToolCalls?: boolean;
  /** Custom tool emojis for status messages */
  toolEmojis?: Record<string, string>;
}

const DEFAULT_THROTTLE_MS = 500;

/**
 * Gateway connecting Claude Agent SDK to Telegram
 */
export class Gateway {
  private claudeClient: ClaudeClient;
  private sessionStore: SessionStore;
  private streamingThrottleMs: number;
  private showToolCalls: boolean;
  private toolEmojis?: Record<string, string>;

  constructor(options: GatewayOptions) {
    this.claudeClient = new ClaudeClient(options.claude);
    this.sessionStore = options.sessionStore;
    this.streamingThrottleMs = options.streamingThrottleMs ?? DEFAULT_THROTTLE_MS;
    this.showToolCalls = options.showToolCalls ?? true;
    this.toolEmojis = options.toolEmojis;
  }

  /**
   * Handle incoming text messages
   */
  async handleMessage(ctx: BotContext): Promise<void> {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    const messageText = (ctx.message as Message.TextMessage)?.text;

    if (!chatId || !userId || !messageText) return;

    const session = this.sessionStore.getOrCreate(chatId, userId);

    // Check if we're waiting for a custom answer
    if (session.state === "waiting_input" && session.pendingQuestion) {
      await this.handleCustomAnswer(ctx, messageText);
      return;
    }

    // Check if session is busy
    if (session.state === "waiting_response") {
      await ctx.reply("Please wait, I'm still processing your previous request...");
      return;
    }

    // Update session state
    this.sessionStore.updateState(chatId, "waiting_response");

    try {
      // Send typing indicator
      await ctx.sendChatAction("typing");

      // Stream Claude response to Telegram
      await this.streamToTelegram(ctx, messageText);
    } catch (error) {
      console.error("Error handling message:", error);
      await ctx.reply(
        formatError(error instanceof Error ? error : new Error(String(error))),
        { parse_mode: "MarkdownV2" }
      );
    } finally {
      // Reset session state if not waiting for something
      const currentSession = this.sessionStore.get(chatId);
      if (currentSession?.state === "waiting_response") {
        this.sessionStore.updateState(chatId, "idle");
      }
    }
  }

  /**
   * Handle callback queries (inline button presses)
   */
  async handleCallback(ctx: BotContext): Promise<void> {
    const query = ctx.callbackQuery;
    if (!query || !isDataCallbackQuery(query)) return;

    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;
    if (!chatId || !userId) return;

    // Ensure session exists
    this.sessionStore.getOrCreate(chatId, userId);

    const data = decodeCallbackData(query.data);
    if (!data) {
      await ctx.answerCbQuery("Invalid callback data");
      return;
    }

    switch (data.type) {
      case "answer":
        await this.handleAnswerCallback(ctx, data);
        break;
      case "menu":
        await this.handleMenuCallback(ctx, data);
        break;
    }
  }

  /**
   * Stream Claude's response to Telegram
   */
  private async streamToTelegram(ctx: BotContext, prompt: string): Promise<void> {
    const chatId = ctx.chat!.id;
    const session = this.sessionStore.get(chatId);

    let messageId: number | undefined;
    let textBuffer = "";
    let lastEditTime = 0;
    let toolStatusMessageId: number | undefined;

    // Get conversation ID for resuming
    const conversationId = session?.conversationId;

    for await (const event of this.claudeClient.chat(prompt, conversationId)) {
      // Store session ID for conversation continuity
      if (event.sessionId && event.type === "init") {
        this.sessionStore.setConversationId(chatId, event.sessionId);
      }

      switch (event.type) {
        case "text":
          if (event.text) {
            textBuffer += event.text;

            // Throttle message edits to avoid rate limits
            const now = Date.now();
            if (now - lastEditTime >= this.streamingThrottleMs) {
              messageId = await this.updateOrSendMessage(ctx, messageId, textBuffer);
              lastEditTime = now;
            }
          }
          break;

        case "tool_start":
        case "tool_progress":
          if (this.showToolCalls && event.toolName) {
            // Delete previous tool status if exists
            if (toolStatusMessageId) {
              try {
                await ctx.telegram.deleteMessage(chatId, toolStatusMessageId);
              } catch {
                // Ignore deletion errors
              }
            }

            const statusMsg = await ctx.reply(formatToolExecution(event.toolName, this.toolEmojis));
            toolStatusMessageId = statusMsg.message_id;
          }
          break;

        case "tool_result":
          // Delete tool status message
          if (toolStatusMessageId) {
            try {
              await ctx.telegram.deleteMessage(chatId, toolStatusMessageId);
              toolStatusMessageId = undefined;
            } catch {
              // Ignore deletion errors
            }
          }
          break;

        case "question":
          if (event.question) {
            // Finalize any pending text
            if (textBuffer && messageId) {
              await this.updateOrSendMessage(ctx, messageId, textBuffer);
            }

            // Show question with inline keyboard
            await this.askQuestion(ctx, event.question);
          }
          break;

        case "error":
          await ctx.reply(
            formatError(event.error || new Error("Unknown error")),
            { parse_mode: "MarkdownV2" }
          );
          break;

        case "result":
          // Finalize any remaining text
          if (textBuffer) {
            const chunks = splitLongMessage(textBuffer);
            for (let i = 0; i < chunks.length; i++) {
              const chunk = chunks[i];
              if (!chunk) continue;
              if (messageId && i === 0) {
                await this.updateOrSendMessage(ctx, messageId, chunk);
              } else {
                await ctx.reply(escapeMarkdownV2(chunk), { parse_mode: "MarkdownV2" });
              }
            }
          }
          break;
      }
    }

    // Clean up any remaining tool status message
    if (toolStatusMessageId) {
      try {
        await ctx.telegram.deleteMessage(chatId, toolStatusMessageId);
      } catch {
        // Ignore deletion errors
      }
    }
  }

  /**
   * Update an existing message or send a new one
   */
  private async updateOrSendMessage(
    ctx: BotContext,
    messageId: number | undefined,
    text: string
  ): Promise<number> {
    const escapedText = escapeMarkdownV2(text);

    if (messageId) {
      try {
        await ctx.telegram.editMessageText(
          ctx.chat!.id,
          messageId,
          undefined,
          escapedText,
          { parse_mode: "MarkdownV2" }
        );
        return messageId;
      } catch {
        // If edit fails (text unchanged), return existing ID
        return messageId;
      }
    } else {
      const sent = await ctx.reply(escapedText, { parse_mode: "MarkdownV2" });
      return sent.message_id;
    }
  }

  /**
   * Ask a question to the user with inline keyboard
   */
  private async askQuestion(ctx: BotContext, question: Question): Promise<void> {
    const chatId = ctx.chat!.id;

    // Store pending question in session
    const pendingQuestion: PendingQuestion = {
      id: question.id,
      text: question.text,
      options: question.options,
      multiSelect: question.multiSelect,
    };

    this.sessionStore.setPendingQuestion(chatId, pendingQuestion);

    // Build and send keyboard
    const keyboard = buildQuestionKeyboard(question.id, question.options);

    let questionText = `❓ *${escapeMarkdownV2(question.text)}*`;

    // Add option descriptions if available
    const descriptions = question.options
      .filter((o) => o.description)
      .map((o, i) => `${i + 1}\\. *${escapeMarkdownV2(o.label)}*: ${escapeMarkdownV2(o.description!)}`)
      .join("\n");

    if (descriptions) {
      questionText += "\n\n" + descriptions;
    }

    await ctx.reply(questionText, {
      parse_mode: "MarkdownV2",
      reply_markup: keyboard,
    });
  }

  /**
   * Handle answer callback from question keyboard
   */
  private async handleAnswerCallback(
    ctx: BotContext,
    data: { type: "answer"; questionId: string; optionIndex: number }
  ): Promise<void> {
    const chatId = ctx.chat!.id;
    const session = this.sessionStore.get(chatId);

    if (!session?.pendingQuestion || session.pendingQuestion.id !== data.questionId) {
      await ctx.answerCbQuery("This question is no longer active.");
      return;
    }

    // Handle "Other" option (custom input)
    if (data.optionIndex === -1) {
      this.sessionStore.update(chatId, { state: "waiting_input" });
      await ctx.answerCbQuery("Please type your custom answer...");
      await ctx.reply("Please type your answer:");
      return;
    }

    const selectedOption = session.pendingQuestion.options[data.optionIndex];
    if (!selectedOption) {
      await ctx.answerCbQuery("Invalid option.");
      return;
    }

    // Clear pending question
    this.sessionStore.clearPendingQuestion(chatId);

    await ctx.answerCbQuery(`Selected: ${selectedOption.label}`);

    // Update the message to show selected option
    try {
      await ctx.editMessageText(
        `✅ Selected: *${escapeMarkdownV2(selectedOption.label)}*`,
        { parse_mode: "MarkdownV2" }
      );
    } catch {
      // Ignore edit errors
    }

    // Continue the conversation with the selected answer
    await this.streamToTelegram(ctx, `I selected: ${selectedOption.label}`);
  }

  /**
   * Handle custom text answer for questions
   */
  private async handleCustomAnswer(ctx: BotContext, answer: string): Promise<void> {
    const chatId = ctx.chat!.id;
    const session = this.sessionStore.get(chatId);

    if (!session?.pendingQuestion) {
      return;
    }

    // Clear pending question
    this.sessionStore.clearPendingQuestion(chatId);

    // Continue conversation with custom answer
    await this.streamToTelegram(ctx, `My answer: ${answer}`);
  }

  /**
   * Handle menu callback
   * Note: Menu callbacks are typically handled in index.ts via bot.hears().
   * This handles inline menu buttons if buildInlineMenuKeyboard is used.
   */
  private async handleMenuCallback(
    ctx: BotContext,
    data: { type: "menu"; action: string }
  ): Promise<void> {
    await ctx.answerCbQuery();

    // Send the action as a prompt to Claude
    // The action string should be descriptive (e.g., "Show help", "Search for X")
    await this.sendPrompt(ctx, data.action);
  }

  /**
   * Send a prompt directly to Claude (for keyboard buttons, commands, etc.)
   */
  async sendPrompt(ctx: BotContext, prompt: string): Promise<void> {
    const chatId = ctx.chat?.id;
    const userId = ctx.from?.id;

    if (!chatId || !userId) return;

    const session = this.sessionStore.getOrCreate(chatId, userId);

    // Check if session is busy
    if (session.state === "waiting_response") {
      await ctx.reply("Please wait, I'm still processing your previous request...");
      return;
    }

    this.sessionStore.updateState(chatId, "waiting_response");

    try {
      await ctx.sendChatAction("typing");
      await this.streamToTelegram(ctx, prompt);
    } catch (error) {
      console.error("Error sending prompt:", error);
      await ctx.reply(
        formatError(error instanceof Error ? error : new Error(String(error))),
        { parse_mode: "MarkdownV2" }
      );
    } finally {
      const currentSession = this.sessionStore.get(chatId);
      if (currentSession?.state === "waiting_response") {
        this.sessionStore.updateState(chatId, "idle");
      }
    }
  }

  /**
   * Abort the current Claude query
   */
  abort(): void {
    this.claudeClient.abort();
  }

  /**
   * Check if Claude is currently processing
   */
  isProcessing(): boolean {
    return this.claudeClient.isRunning();
  }
}

/**
 * Create a new gateway instance
 */
export function createGateway(options: GatewayOptions): Gateway {
  return new Gateway(options);
}
