import { Markup } from "telegraf";
import type { InlineKeyboardMarkup, ReplyKeyboardMarkup } from "telegraf/types";
import type { QuestionOption } from "../claude";
import type { CallbackData } from "../../core/types";
import { encodeCallbackData } from "../../core/types";

/**
 * Build inline keyboard for Claude's AskUserQuestion tool
 */
export function buildQuestionKeyboard(
  questionId: string,
  options: QuestionOption[]
): InlineKeyboardMarkup {
  const buttons = options.map((opt, index) => {
    const data: CallbackData = { type: "answer", questionId, optionIndex: index };
    const label = opt.label.length > 30 ? opt.label.slice(0, 27) + "..." : opt.label;
    return [Markup.button.callback(label, encodeCallbackData(data))];
  });

  // Add "Other" option for custom input
  const otherData: CallbackData = { type: "answer", questionId, optionIndex: -1 };
  buttons.push([Markup.button.callback("✏️ Other (custom input)", encodeCallbackData(otherData))]);

  return Markup.inlineKeyboard(buttons).reply_markup;
}

/**
 * Build main menu keyboard from button array
 * @param buttons - 2D array of button texts, or empty for no keyboard
 */
export function buildMenuKeyboard(buttons?: string[][]): ReplyKeyboardMarkup | undefined {
  if (!buttons || buttons.length === 0) {
    return undefined;
  }
  return Markup.keyboard(buttons).resize().reply_markup;
}

/**
 * Menu button configuration for inline keyboard
 */
export interface InlineMenuButton {
  text: string;
  action: string;
}

/**
 * Build inline menu keyboard from button array
 * @param buttons - 2D array of button configs, or empty for no keyboard
 */
export function buildInlineMenuKeyboard(buttons?: InlineMenuButton[][]): InlineKeyboardMarkup | undefined {
  if (!buttons || buttons.length === 0) {
    return undefined;
  }

  const rows = buttons.map((row) =>
    row.map((btn) =>
      Markup.button.callback(btn.text, encodeCallbackData({ type: "menu", action: btn.action }))
    )
  );

  return Markup.inlineKeyboard(rows).reply_markup;
}

/**
 * Build confirmation keyboard
 */
export function buildConfirmKeyboard(actionId: string): InlineKeyboardMarkup {
  return Markup.inlineKeyboard([
    [
      Markup.button.callback("✅ Confirm", encodeCallbackData({ type: "menu", action: `confirm:${actionId}` })),
      Markup.button.callback("❌ Cancel", encodeCallbackData({ type: "menu", action: `cancel:${actionId}` })),
    ],
  ]).reply_markup;
}

/**
 * Build cancel keyboard
 */
export function buildCancelKeyboard(): ReplyKeyboardMarkup {
  return Markup.keyboard([["❌ Cancel"]]).resize().oneTime().reply_markup;
}

/**
 * Remove any existing keyboard
 */
export function removeKeyboard() {
  return Markup.removeKeyboard().reply_markup;
}
