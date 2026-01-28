import type {
  UserSession,
  SessionState,
  PendingQuestion,
} from "./types";

export interface SessionStoreOptions {
  /** Time-to-live for sessions in milliseconds */
  ttlMs?: number;
  /** Cleanup interval in milliseconds */
  cleanupIntervalMs?: number;
}

/**
 * Simple session store for tracking user conversations
 */
export class SessionStore {
  private sessions: Map<number, UserSession> = new Map();
  private readonly ttlMs: number;
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;

  constructor(options: SessionStoreOptions = {}) {
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000; // 24 hours default
    const cleanupIntervalMs = options.cleanupIntervalMs ?? 60 * 60 * 1000; // 1 hour

    this.cleanupInterval = setInterval(() => this.cleanup(), cleanupIntervalMs);
  }

  /**
   * Get a session by chat ID
   */
  get(chatId: number): UserSession | undefined {
    const session = this.sessions.get(chatId);
    if (session) {
      const age = Date.now() - session.lastActivityAt.getTime();
      if (age > this.ttlMs) {
        this.sessions.delete(chatId);
        return undefined;
      }
    }
    return session;
  }

  /**
   * Set a session
   */
  set(chatId: number, session: UserSession): void {
    this.sessions.set(chatId, session);
  }

  /**
   * Create a new session
   */
  create(chatId: number, userId: number): UserSession {
    const session: UserSession = {
      chatId,
      userId,
      state: "idle",
      createdAt: new Date(),
      lastActivityAt: new Date(),
    };
    this.set(chatId, session);
    return session;
  }

  /**
   * Get or create a session
   */
  getOrCreate(chatId: number, userId: number): UserSession {
    return this.get(chatId) ?? this.create(chatId, userId);
  }

  /**
   * Update a session with partial data
   */
  update(chatId: number, partial: Partial<UserSession>): UserSession | undefined {
    const session = this.get(chatId);
    if (!session) return undefined;

    const updated = {
      ...session,
      ...partial,
      lastActivityAt: new Date(),
    };
    this.set(chatId, updated);
    return updated;
  }

  /**
   * Update session state
   */
  updateState(chatId: number, state: SessionState): UserSession | undefined {
    return this.update(chatId, { state });
  }

  /**
   * Set the conversation ID for resuming Claude sessions
   */
  setConversationId(chatId: number, conversationId: string): UserSession | undefined {
    return this.update(chatId, { conversationId });
  }

  /**
   * Set a pending question
   */
  setPendingQuestion(chatId: number, question: PendingQuestion): UserSession | undefined {
    return this.update(chatId, {
      state: "waiting_answer",
      pendingQuestion: question,
    });
  }

  /**
   * Clear the pending question
   */
  clearPendingQuestion(chatId: number): UserSession | undefined {
    return this.update(chatId, {
      state: "idle",
      pendingQuestion: undefined,
    });
  }

  /**
   * Delete a session
   */
  delete(chatId: number): boolean {
    return this.sessions.delete(chatId);
  }

  /**
   * Clear all sessions
   */
  clear(): void {
    this.sessions.clear();
  }

  /**
   * Get session count
   */
  size(): number {
    return this.sessions.size;
  }

  /**
   * Cleanup expired sessions
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [chatId, session] of this.sessions.entries()) {
      const age = now - session.lastActivityAt.getTime();
      if (age > this.ttlMs) {
        this.sessions.delete(chatId);
      }
    }
  }

  /**
   * Destroy the session store and cleanup
   */
  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.clear();
  }
}

/**
 * Create a new session store instance
 */
export function createSessionStore(options?: SessionStoreOptions): SessionStore {
  return new SessionStore(options);
}
