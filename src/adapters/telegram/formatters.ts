const MAX_MESSAGE_LENGTH = 4096;
const TELEGRAM_ESCAPE_CHARS = /([_*\[\]()~`>#+\-=|{}.!\\])/g;

/**
 * Escape special characters for Telegram MarkdownV2
 */
export function escapeMarkdownV2(text: string): string {
  return text.replace(TELEGRAM_ESCAPE_CHARS, "\\$1");
}

/**
 * Format text for Telegram, preserving code blocks
 */
export function formatForTelegram(text: string): string {
  let formatted = text;

  // Handle code blocks (preserve them) - use null character as placeholder
  const codeBlocks: string[] = [];
  formatted = formatted.replace(/```[\s\S]*?```/g, (match) => {
    codeBlocks.push(match);
    return `\x00CB${codeBlocks.length - 1}\x00`;
  });

  // Handle inline code (preserve them)
  const inlineCode: string[] = [];
  formatted = formatted.replace(/`[^`]+`/g, (match) => {
    inlineCode.push(match);
    return `\x00IC${inlineCode.length - 1}\x00`;
  });

  // Escape special characters in regular text
  formatted = formatted.replace(/([_*\[\]()~>#+\-=|{}.!\\])/g, "\\$1");

  // Restore code blocks
  codeBlocks.forEach((block, i) => {
    formatted = formatted.replace(`\x00CB${i}\x00`, block);
  });

  // Restore inline code
  inlineCode.forEach((code, i) => {
    formatted = formatted.replace(`\x00IC${i}\x00`, code);
  });

  return formatted;
}

/**
 * Default tool emojis for Claude Code tools
 */
export const DEFAULT_TOOL_EMOJIS: Record<string, string> = {
  Bash: "🖥️",
  Read: "📖",
  Write: "✍️",
  Edit: "✏️",
  Glob: "🔍",
  Grep: "🔎",
  WebFetch: "🌐",
  WebSearch: "🔍",
  Task: "📋",
  AskUserQuestion: "❓",
};

/**
 * Format tool execution status message
 */
export function formatToolExecution(
  toolName: string,
  customEmojis?: Record<string, string>
): string {
  // Merge custom emojis with defaults (custom takes precedence)
  const toolEmojis = customEmojis
    ? { ...DEFAULT_TOOL_EMOJIS, ...customEmojis }
    : DEFAULT_TOOL_EMOJIS;

  // Get emoji for the tool (handle mcp tool names)
  const emoji = toolEmojis[toolName] ?? "⚙️";

  // Format display name (strip mcp__ prefix if present)
  const displayName = toolName.startsWith("mcp__")
    ? toolName.split("__").pop() ?? toolName
    : toolName;

  return `${emoji} Executing ${displayName}...`;
}

/**
 * Format error message
 */
export function formatError(error: Error | string): string {
  const message = typeof error === "string" ? error : error.message;
  return `❌ *Error:* ${escapeMarkdownV2(message)}`;
}

/**
 * Format success message
 */
export function formatSuccess(message: string): string {
  return `✅ ${escapeMarkdownV2(message)}`;
}

/**
 * Format warning message
 */
export function formatWarning(message: string): string {
  return `⚠️ ${escapeMarkdownV2(message)}`;
}

/**
 * Format info message
 */
export function formatInfo(message: string): string {
  return `ℹ️ ${escapeMarkdownV2(message)}`;
}

/**
 * Truncate text to a maximum length
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + "...";
}

/**
 * Split a long message into chunks that fit Telegram's limit
 */
export function splitLongMessage(
  text: string,
  maxLength: number = MAX_MESSAGE_LENGTH
): string[] {
  if (text.length <= maxLength) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }

    // Try to split at a paragraph break
    let splitIndex = remaining.lastIndexOf("\n\n", maxLength);

    // Try to split at a line break
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = remaining.lastIndexOf("\n", maxLength);
    }

    // Try to split at a sentence
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = remaining.lastIndexOf(". ", maxLength);
      if (splitIndex !== -1) splitIndex += 1; // Include the period
    }

    // Try to split at a space
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = remaining.lastIndexOf(" ", maxLength);
    }

    // Hard split if no good break point
    if (splitIndex === -1 || splitIndex < maxLength / 2) {
      splitIndex = maxLength;
    }

    chunks.push(remaining.slice(0, splitIndex).trim());
    remaining = remaining.slice(splitIndex).trim();
  }

  return chunks;
}
