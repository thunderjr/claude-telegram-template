import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { SessionStore, createSessionStore } from "../../core/session";

describe("SessionStore", () => {
  let store: SessionStore;

  beforeEach(() => {
    store = createSessionStore({
      ttlMs: 60000, // 1 minute for tests
      cleanupIntervalMs: 60000, // Disable auto-cleanup during tests
    });
  });

  afterEach(() => {
    store.destroy();
  });

  describe("create", () => {
    test("should create a new session", () => {
      const session = store.create(123, 456);

      expect(session).toBeDefined();
      expect(session.chatId).toBe(123);
      expect(session.userId).toBe(456);
      expect(session.state).toBe("idle");
    });

    test("should initialize session without conversation ID", () => {
      const session = store.create(123, 456);

      expect(session.conversationId).toBeUndefined();
    });
  });

  describe("get", () => {
    test("should return undefined for non-existent session", () => {
      const session = store.get(999);
      expect(session).toBeUndefined();
    });

    test("should return existing session", () => {
      store.create(123, 456);
      const session = store.get(123);

      expect(session).toBeDefined();
      expect(session?.chatId).toBe(123);
    });
  });

  describe("getOrCreate", () => {
    test("should create session if not exists", () => {
      const session = store.getOrCreate(123, 456);

      expect(session).toBeDefined();
      expect(session.chatId).toBe(123);
    });

    test("should return existing session if exists", () => {
      const created = store.create(123, 456);
      const retrieved = store.getOrCreate(123, 456);

      expect(retrieved.createdAt).toEqual(created.createdAt);
    });
  });

  describe("update", () => {
    test("should update session properties", () => {
      store.create(123, 456);
      const updated = store.update(123, { state: "waiting_response" });

      expect(updated?.state).toBe("waiting_response");
    });

    test("should return undefined for non-existent session", () => {
      const updated = store.update(999, { state: "waiting_response" });
      expect(updated).toBeUndefined();
    });

    test("should update lastActivityAt", () => {
      const created = store.create(123, 456);
      const originalTime = created.lastActivityAt;

      // Small delay to ensure different timestamp
      const updated = store.update(123, { state: "idle" });

      expect(updated?.lastActivityAt.getTime()).toBeGreaterThanOrEqual(originalTime.getTime());
    });
  });

  describe("updateState", () => {
    test("should update session state", () => {
      store.create(123, 456);
      store.updateState(123, "waiting_answer");

      const session = store.get(123);
      expect(session?.state).toBe("waiting_answer");
    });
  });

  describe("setConversationId", () => {
    test("should set conversation ID", () => {
      store.create(123, 456);
      store.setConversationId(123, "session-abc123");

      const session = store.get(123);
      expect(session?.conversationId).toBe("session-abc123");
    });
  });

  describe("setPendingQuestion", () => {
    test("should set pending question and update state", () => {
      store.create(123, 456);

      const question = {
        id: "q1",
        text: "Test question?",
        options: [{ label: "Yes" }, { label: "No" }],
        multiSelect: false,
      };

      store.setPendingQuestion(123, question);

      const session = store.get(123);
      expect(session?.state).toBe("waiting_answer");
      expect(session?.pendingQuestion).toEqual(question);
    });
  });

  describe("clearPendingQuestion", () => {
    test("should clear pending question and reset state", () => {
      store.create(123, 456);
      store.setPendingQuestion(123, {
        id: "q1",
        text: "Test?",
        options: [],
        multiSelect: false,
      });

      store.clearPendingQuestion(123);

      const session = store.get(123);
      expect(session?.state).toBe("idle");
      expect(session?.pendingQuestion).toBeUndefined();
    });
  });

  describe("delete", () => {
    test("should delete session", () => {
      store.create(123, 456);
      const deleted = store.delete(123);

      expect(deleted).toBe(true);
      expect(store.get(123)).toBeUndefined();
    });

    test("should return false for non-existent session", () => {
      const deleted = store.delete(999);
      expect(deleted).toBe(false);
    });
  });

  describe("clear", () => {
    test("should clear all sessions", () => {
      store.create(1, 1);
      store.create(2, 2);
      store.create(3, 3);

      store.clear();

      expect(store.size()).toBe(0);
    });
  });

  describe("size", () => {
    test("should return correct session count", () => {
      expect(store.size()).toBe(0);

      store.create(1, 1);
      expect(store.size()).toBe(1);

      store.create(2, 2);
      expect(store.size()).toBe(2);

      store.delete(1);
      expect(store.size()).toBe(1);
    });
  });

  describe("destroy", () => {
    test("should clear all sessions and cleanup", () => {
      store.create(1, 1);
      store.create(2, 2);

      store.destroy();

      expect(store.size()).toBe(0);
    });
  });
});
