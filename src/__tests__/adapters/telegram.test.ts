import { describe, test, expect } from "bun:test";
import {
  buildQuestionKeyboard,
  buildMenuKeyboard,
  buildInlineMenuKeyboard,
  buildConfirmKeyboard,
  escapeMarkdownV2,
  formatForTelegram,
  formatToolExecution,
  formatError,
  formatSuccess,
  formatWarning,
  formatInfo,
  truncateText,
  splitLongMessage,
} from "../../adapters/telegram";

describe("keyboards", () => {
  describe("buildQuestionKeyboard", () => {
    test("should build keyboard from options", () => {
      const options = [
        { label: "Option A", description: "First option" },
        { label: "Option B", description: "Second option" },
      ];

      const keyboard = buildQuestionKeyboard("q1", options);

      expect(keyboard).toBeDefined();
      expect(keyboard.inline_keyboard).toBeDefined();
      // Options + "Other" button
      expect(keyboard.inline_keyboard.length).toBe(3);
    });

    test("should truncate long option labels", () => {
      const options = [
        { label: "This is a very long option label that should be truncated" },
      ];

      const keyboard = buildQuestionKeyboard("q1", options);
      const firstRow = keyboard.inline_keyboard[0];
      const firstButton = firstRow?.[0];
      expect(firstButton).toBeDefined();
      expect(firstButton!.text.length).toBeLessThanOrEqual(30);
    });

    test("should add Other option for custom input", () => {
      const options = [{ label: "Option A" }];

      const keyboard = buildQuestionKeyboard("q1", options);
      const lastRow = keyboard.inline_keyboard[keyboard.inline_keyboard.length - 1];

      expect(lastRow).toBeDefined();
      expect(lastRow![0]!.text).toContain("Other");
    });
  });

  describe("buildMenuKeyboard", () => {
    test("should build menu from button array", () => {
      const buttons = [["Button 1", "Button 2"], ["Button 3"]];
      const keyboard = buildMenuKeyboard(buttons);

      expect(keyboard).toBeDefined();
      expect(keyboard!.keyboard).toBeDefined();
      const allOptions = keyboard!.keyboard.flat();

      expect(allOptions.length).toBe(3);
    });

    test("should return undefined for empty buttons", () => {
      const keyboard = buildMenuKeyboard([]);
      expect(keyboard).toBeUndefined();
    });

    test("should return undefined when no buttons provided", () => {
      const keyboard = buildMenuKeyboard();
      expect(keyboard).toBeUndefined();
    });
  });

  describe("buildInlineMenuKeyboard", () => {
    test("should build inline menu from button array", () => {
      const buttons = [
        [{ text: "Browse", action: "browse" }],
        [{ text: "Help", action: "help" }],
      ];
      const keyboard = buildInlineMenuKeyboard(buttons);

      expect(keyboard).toBeDefined();
      expect(keyboard!.inline_keyboard).toBeDefined();
      expect(keyboard!.inline_keyboard.length).toBe(2);
    });

    test("should return undefined for empty buttons", () => {
      const keyboard = buildInlineMenuKeyboard([]);
      expect(keyboard).toBeUndefined();
    });

    test("should return undefined when no buttons provided", () => {
      const keyboard = buildInlineMenuKeyboard();
      expect(keyboard).toBeUndefined();
    });
  });

  describe("buildConfirmKeyboard", () => {
    test("should build confirmation keyboard", () => {
      const keyboard = buildConfirmKeyboard("action-1");

      expect(keyboard.inline_keyboard).toBeDefined();
      expect(keyboard.inline_keyboard.length).toBe(1);

      const buttons = keyboard.inline_keyboard[0];
      expect(buttons?.length).toBe(2);
      expect(buttons?.[0]?.text).toContain("Confirm");
      expect(buttons?.[1]?.text).toContain("Cancel");
    });
  });
});

describe("formatters", () => {
  describe("escapeMarkdownV2", () => {
    test("should escape special characters", () => {
      const input = "Hello *world* [link](url) `code`";
      const escaped = escapeMarkdownV2(input);

      expect(escaped).toContain("\\*");
      expect(escaped).toContain("\\[");
      expect(escaped).toContain("\\]");
      expect(escaped).toContain("\\`");
    });

    test("should escape all special chars", () => {
      const specialChars = "_*[]()~`>#+-.=|{}!\\";
      const escaped = escapeMarkdownV2(specialChars);

      // Each char should be escaped
      for (const char of specialChars) {
        expect(escaped).toContain(`\\${char}`);
      }
    });
  });

  describe("formatForTelegram", () => {
    test("should escape special characters in regular text", () => {
      const input = "Hello *world*";
      const formatted = formatForTelegram(input);

      expect(formatted).toContain("\\*");
    });

    test("should preserve code blocks", () => {
      const input = "Text ```code block``` more text";
      const formatted = formatForTelegram(input);

      expect(formatted).toContain("```code block```");
    });

    test("should preserve inline code", () => {
      const input = "Use `npm install` to install";
      const formatted = formatForTelegram(input);

      expect(formatted).toContain("`npm install`");
    });
  });

  describe("truncateText", () => {
    test("should not truncate short text", () => {
      const text = "Short text";
      expect(truncateText(text, 100)).toBe(text);
    });

    test("should truncate long text with ellipsis", () => {
      const text = "This is a very long text that should be truncated";
      const truncated = truncateText(text, 20);

      expect(truncated.length).toBe(20);
      expect(truncated.endsWith("...")).toBe(true);
    });
  });

  describe("splitLongMessage", () => {
    test("should not split short messages", () => {
      const text = "Short message";
      const chunks = splitLongMessage(text);

      expect(chunks.length).toBe(1);
      expect(chunks[0]).toBe(text);
    });

    test("should split long messages", () => {
      const text = "A".repeat(5000);
      const chunks = splitLongMessage(text);

      expect(chunks.length).toBeGreaterThan(1);
    });

    test("should split into multiple chunks for long text", () => {
      const text = "First paragraph.\n\nSecond paragraph.\n\n" + "A".repeat(4000);
      const chunks = splitLongMessage(text, 100);

      // Should produce multiple chunks
      expect(chunks.length).toBeGreaterThan(1);
      // Each chunk should be at most maxLength
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(100);
      }
    });
  });

  describe("formatToolExecution", () => {
    test("should format known tools with emoji", () => {
      expect(formatToolExecution("Bash")).toContain("🖥️");
      expect(formatToolExecution("Read")).toContain("📖");
      expect(formatToolExecution("Write")).toContain("✍️");
    });

    test("should format MCP tools with proper display name", () => {
      const formatted = formatToolExecution("mcp__custom__get_data");
      expect(formatted).toContain("⚙️"); // Default emoji for unknown tools
      expect(formatted).toContain("get_data"); // Display name extracted
    });

    test("should use custom emoji when provided", () => {
      const customEmojis = { "mcp__custom__get_data": "📊" };
      const formatted = formatToolExecution("mcp__custom__get_data", customEmojis);
      expect(formatted).toContain("📊");
    });

    test("should format unknown tools with default emoji", () => {
      expect(formatToolExecution("UnknownTool")).toContain("⚙️");
    });
  });

  describe("formatError", () => {
    test("should format error message", () => {
      const error = new Error("Something went wrong");
      const formatted = formatError(error);

      expect(formatted).toContain("❌");
      expect(formatted).toContain("Error");
      expect(formatted).toContain("Something went wrong");
    });

    test("should format string error", () => {
      const formatted = formatError("String error message");

      expect(formatted).toContain("String error message");
    });
  });

  describe("formatSuccess", () => {
    test("should format success message", () => {
      const formatted = formatSuccess("Operation completed");

      expect(formatted).toContain("✅");
      expect(formatted).toContain("Operation completed");
    });
  });

  describe("formatWarning", () => {
    test("should format warning message", () => {
      const formatted = formatWarning("Be careful");

      expect(formatted).toContain("⚠️");
      expect(formatted).toContain("Be careful");
    });
  });

  describe("formatInfo", () => {
    test("should format info message", () => {
      const formatted = formatInfo("Information");

      expect(formatted).toContain("ℹ️");
      expect(formatted).toContain("Information");
    });
  });
});
