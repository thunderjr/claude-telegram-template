import type { Context } from "telegraf";
import type { Question } from "../adapters/claude";

/**
 * Session state for a user's chat
 */
export type SessionState =
  | "idle"
  | "waiting_response"
  | "waiting_answer"
  | "waiting_input";

/**
 * Pending question from Claude's AskUserQuestion tool
 */
export interface PendingQuestion {
  id: string;
  text: string;
  options: Array<{ label: string; description?: string }>;
  multiSelect: boolean;
}

/**
 * User session data
 */
export interface UserSession {
  chatId: number;
  userId: number;
  state: SessionState;
  /** Claude SDK session ID for conversation continuity */
  conversationId?: string;
  /** Pending question awaiting user response */
  pendingQuestion?: PendingQuestion;
  createdAt: Date;
  lastActivityAt: Date;
}

/**
 * Bot session data (Telegraf session)
 */
export interface BotSessionData {
  chatId?: number;
  userId?: number;
  state?: SessionState;
  conversationId?: string;
  pendingQuestion?: PendingQuestion;
  createdAt?: Date;
  lastActivityAt?: Date;
}

/**
 * Extended Telegraf context with session
 */
export interface BotContext extends Context {
  session: BotSessionData;
}

/**
 * Callback data types for inline keyboards
 */
export type CallbackData =
  | { type: "answer"; questionId: string; optionIndex: number }
  | { type: "menu"; action: string };

/**
 * Encode callback data to string
 */
export function encodeCallbackData(data: CallbackData): string {
  return JSON.stringify(data);
}

/**
 * Decode callback data from string
 */
export function decodeCallbackData(encoded: string): CallbackData | null {
  try {
    return JSON.parse(encoded) as CallbackData;
  } catch {
    return null;
  }
}
