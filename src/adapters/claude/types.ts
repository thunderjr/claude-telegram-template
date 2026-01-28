/**
 * Re-export and extend types from Claude Agent SDK
 */
export type {
  SDKMessage,
  SDKAssistantMessage,
  SDKUserMessage,
  SDKResultMessage,
  SDKSystemMessage,
  SDKPartialAssistantMessage,
  SDKResultSuccess,
  SDKResultError,
  SDKStatusMessage,
  SDKToolProgressMessage,
  Options as ClaudeAgentOptions,
  McpServerConfig,
  McpStdioServerConfig,
  Query,
} from "@anthropic-ai/claude-agent-sdk";

/**
 * System prompt configuration types
 */
export type SystemPromptConfig =
  | { type: "text"; text: string }
  | { type: "preset"; preset: "claude_code"; append?: string };

/**
 * Configuration for the Claude client wrapper
 */
export interface ClaudeClientConfig {
  /** System prompt or preset configuration */
  systemPrompt?: SystemPromptConfig;
  /** MCP server configurations */
  mcpServers?: Record<string, {
    command: string;
    args?: string[];
    env?: Record<string, string>;
  }>;
  /** Tools to auto-allow without permission prompts */
  allowedTools?: string[];
  /** Tools to disallow */
  disallowedTools?: string[];
  /** Permission mode */
  permissionMode?: "default" | "acceptEdits" | "bypassPermissions" | "plan" | "dontAsk";
  /** Allow bypassing permissions (required if permissionMode is 'bypassPermissions') */
  allowDangerouslySkipPermissions?: boolean;
  /** Working directory */
  cwd?: string;
  /** Maximum turns before stopping */
  maxTurns?: number;
  /** Maximum budget in USD */
  maxBudgetUsd?: number;
  /** Include partial/streaming messages */
  includePartialMessages?: boolean;
}

/**
 * Simplified event types for gateway consumption
 */
export type ClaudeEventType =
  | "init"
  | "text"
  | "tool_start"
  | "tool_progress"
  | "tool_result"
  | "question"
  | "result"
  | "error"
  | "status";

/**
 * Question option from AskUserQuestion tool
 */
export interface QuestionOption {
  label: string;
  description?: string;
}

/**
 * Question from AskUserQuestion tool
 */
export interface Question {
  id: string;
  text: string;
  header?: string;
  options: QuestionOption[];
  multiSelect: boolean;
}

/**
 * Normalized event for the gateway
 */
export interface ClaudeEvent {
  type: ClaudeEventType;
  sessionId?: string;
  /** For text events */
  text?: string;
  /** For tool events */
  toolName?: string;
  toolInput?: unknown;
  toolResult?: unknown;
  toolError?: boolean;
  /** For question events */
  question?: Question;
  /** For result events */
  result?: string;
  costUsd?: number;
  durationMs?: number;
  /** For error events */
  error?: Error;
  /** For status events */
  status?: string;
  /** MCP server statuses (for init) */
  mcpServers?: Array<{ name: string; status: string }>;
}

/**
 * AskUserQuestion tool input structure
 */
export interface AskUserQuestionInput {
  questions: Array<{
    question: string;
    header?: string;
    options: Array<{
      label: string;
      description?: string;
    }>;
    multiSelect?: boolean;
  }>;
}

/**
 * Type guard for AskUserQuestion tool
 */
export function isAskUserQuestion(
  toolName: string,
  input: unknown
): input is AskUserQuestionInput {
  return (
    toolName === "AskUserQuestion" &&
    typeof input === "object" &&
    input !== null &&
    "questions" in input &&
    Array.isArray((input as AskUserQuestionInput).questions)
  );
}
