import { query } from "@anthropic-ai/claude-agent-sdk";
import type {
  SDKMessage,
  SDKAssistantMessage,
  SDKResultMessage,
  SDKSystemMessage,
  SDKToolProgressMessage,
  Query,
} from "@anthropic-ai/claude-agent-sdk";
import type { ClaudeClientConfig, ClaudeEvent, Question } from "./types";
import { isAskUserQuestion } from "./types";

/**
 * Claude Agent SDK client wrapper
 * Provides a simplified streaming interface for Telegram integration
 */
export class ClaudeClient {
  private config: ClaudeClientConfig;
  private abortController: AbortController | null = null;
  private currentQuery: Query | null = null;
  private lastSessionId: string | null = null;
  private useStreaming: boolean;

  constructor(config: ClaudeClientConfig = {}) {
    this.config = config;
    // Default to streaming enabled
    this.useStreaming = config.includePartialMessages ?? true;
  }

  /**
   * Get the last session ID for resuming conversations
   */
  get sessionId(): string | null {
    return this.lastSessionId;
  }

  /**
   * Stream a chat interaction with Claude
   * @param prompt User's message
   * @param resumeSessionId Optional session ID to resume
   */
  async *chat(
    prompt: string,
    resumeSessionId?: string
  ): AsyncGenerator<ClaudeEvent> {
    this.abortController = new AbortController();

    try {
      this.currentQuery = query({
        prompt,
        options: {
          systemPrompt: this.config.systemPrompt,
          mcpServers: this.config.mcpServers,
          allowedTools: this.config.allowedTools,
          disallowedTools: this.config.disallowedTools,
          permissionMode: this.config.permissionMode,
          allowDangerouslySkipPermissions:
            this.config.allowDangerouslySkipPermissions,
          cwd: this.config.cwd,
          maxTurns: this.config.maxTurns,
          maxBudgetUsd: this.config.maxBudgetUsd,
          includePartialMessages: this.useStreaming,
          abortController: this.abortController,
          // Resume session if provided
          ...(resumeSessionId && { resume: resumeSessionId }),
        },
      });

      for await (const message of this.currentQuery) {
        // Update session ID when available
        if ("session_id" in message && message.session_id) {
          this.lastSessionId = message.session_id;
        }

        // Process and yield normalized events
        yield* this.processMessage(message);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        // Query was aborted, don't yield an error
        return;
      }
      yield {
        type: "error",
        error: error instanceof Error ? error : new Error(String(error)),
      };
    } finally {
      this.currentQuery = null;
      this.abortController = null;
    }
  }

  /**
   * Process an SDK message and yield normalized events
   */
  private *processMessage(message: SDKMessage): Generator<ClaudeEvent> {
    const sessionId =
      "session_id" in message ? message.session_id : undefined;

    switch (message.type) {
      case "system":
        yield* this.processSystemMessage(message as SDKSystemMessage, sessionId);
        break;

      case "assistant":
        yield* this.processAssistantMessage(
          message as SDKAssistantMessage,
          sessionId
        );
        break;

      case "result":
        yield* this.processResultMessage(message as SDKResultMessage, sessionId);
        break;

      case "tool_progress":
        yield* this.processToolProgressMessage(
          message as SDKToolProgressMessage,
          sessionId
        );
        break;

      case "stream_event":
        // Partial streaming - extract text delta if present
        const event = (message as { event: { type: string; delta?: { text?: string } } }).event;
        if (event.type === "content_block_delta" && event.delta?.text) {
          yield {
            type: "text",
            sessionId,
            text: event.delta.text,
          };
        }
        break;

      // Skip user message replays
      case "user":
        break;
    }
  }

  /**
   * Process system messages (init, status, etc.)
   */
  private *processSystemMessage(
    message: SDKSystemMessage & { subtype?: string; status?: string; mcp_servers?: Array<{ name: string; status: string }> },
    sessionId?: string
  ): Generator<ClaudeEvent> {
    if (message.subtype === "init") {
      yield {
        type: "init",
        sessionId,
        mcpServers: message.mcp_servers,
      };
    } else if (message.subtype === "status") {
      yield {
        type: "status",
        sessionId,
        status: message.status ?? undefined,
      };
    }
  }

  /**
   * Process assistant messages (text, tool calls)
   */
  private *processAssistantMessage(
    message: SDKAssistantMessage,
    sessionId?: string
  ): Generator<ClaudeEvent> {
    const content = message.message?.content;
    if (!content || !Array.isArray(content)) return;

    for (const block of content) {
      // Skip text blocks when streaming is enabled - text is already sent via stream_event
      // Only emit text from assistant message when NOT using partial messages
      if (block.type === "text" && "text" in block) {
        if (!this.useStreaming) {
          yield {
            type: "text",
            sessionId,
            text: block.text,
          };
        }
        // When streaming is enabled, text was already sent via stream_event deltas
      } else if (block.type === "tool_use" && "name" in block) {
        // Check for AskUserQuestion tool
        if (isAskUserQuestion(block.name, block.input)) {
          for (const q of block.input.questions) {
            const question: Question = {
              id: block.id,
              text: q.question,
              header: q.header,
              options: q.options.map((opt: { label: string; description?: string }) => ({
                label: opt.label,
                description: opt.description,
              })),
              multiSelect: q.multiSelect ?? false,
            };
            yield {
              type: "question",
              sessionId,
              question,
            };
          }
        } else {
          yield {
            type: "tool_start",
            sessionId,
            toolName: block.name,
            toolInput: block.input,
          };
        }
      } else if (block.type === "tool_result" && "content" in block) {
        yield {
          type: "tool_result",
          sessionId,
          toolResult: block.content,
          toolError: "is_error" in block ? block.is_error : false,
        };
      }
    }
  }

  /**
   * Process result messages (success/error)
   */
  private *processResultMessage(
    message: SDKResultMessage,
    sessionId?: string
  ): Generator<ClaudeEvent> {
    if (message.subtype === "success") {
      yield {
        type: "result",
        sessionId,
        result: message.result,
        costUsd: message.total_cost_usd,
        durationMs: message.duration_ms,
      };
    } else {
      // Error result
      const errors = "errors" in message ? message.errors : [];
      yield {
        type: "error",
        sessionId,
        error: new Error(errors.join("; ") || `Query ended with ${message.subtype}`),
      };
    }
  }

  /**
   * Process tool progress messages
   */
  private *processToolProgressMessage(
    message: SDKToolProgressMessage,
    sessionId?: string
  ): Generator<ClaudeEvent> {
    yield {
      type: "tool_progress",
      sessionId,
      toolName: message.tool_name,
    };
  }

  /**
   * Interrupt the current query
   */
  async interrupt(): Promise<void> {
    if (this.currentQuery) {
      await this.currentQuery.interrupt();
    }
  }

  /**
   * Abort the current query (hard stop)
   */
  abort(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  /**
   * Check if a query is currently running
   */
  isRunning(): boolean {
    return this.currentQuery !== null;
  }

  /**
   * Get MCP server status (requires active query)
   */
  async getMcpServerStatus(): Promise<
    Array<{ name: string; status: string }> | undefined
  > {
    if (!this.currentQuery) return undefined;
    try {
      const statuses = await this.currentQuery.mcpServerStatus();
      return statuses.map((s) => ({ name: s.name, status: s.status }));
    } catch {
      return undefined;
    }
  }
}

/**
 * Create a new Claude client instance
 */
export function createClaudeClient(config?: ClaudeClientConfig): ClaudeClient {
  return new ClaudeClient(config);
}
