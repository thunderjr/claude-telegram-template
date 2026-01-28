import { describe, test, expect, beforeEach } from "bun:test";
import { Gateway, createGateway } from "../../core/gateway";
import { SessionStore, createSessionStore } from "../../core/session";
import { encodeCallbackData, decodeCallbackData } from "../../core/types";

describe("Gateway", () => {
  let sessionStore: SessionStore;
  let gateway: Gateway;

  beforeEach(() => {
    sessionStore = createSessionStore();
    gateway = createGateway({
      claude: { cwd: "/tmp" },
      sessionStore,
      showToolCalls: true,
    });
  });

  describe("createGateway", () => {
    test("should create gateway instance", () => {
      expect(gateway).toBeDefined();
      expect(gateway).toBeInstanceOf(Gateway);
    });
  });

  describe("isProcessing", () => {
    test("should return false when not processing", () => {
      expect(gateway.isProcessing()).toBe(false);
    });
  });

  describe("abort", () => {
    test("should not throw when aborting without active process", () => {
      expect(() => gateway.abort()).not.toThrow();
    });
  });
});

describe("CallbackData encoding/decoding", () => {
  describe("encodeCallbackData", () => {
    test("should encode answer callback data", () => {
      const data = { type: "answer" as const, questionId: "q1", optionIndex: 0 };
      const encoded = encodeCallbackData(data);

      expect(typeof encoded).toBe("string");
      expect(encoded).toContain("answer");
    });

    test("should encode menu callback data", () => {
      const data = { type: "menu" as const, action: "browse" };
      const encoded = encodeCallbackData(data);

      expect(typeof encoded).toBe("string");
      expect(encoded).toContain("menu");
    });
  });

  describe("decodeCallbackData", () => {
    test("should decode valid callback data", () => {
      const original = { type: "answer" as const, questionId: "q1", optionIndex: 0 };
      const encoded = encodeCallbackData(original);
      const decoded = decodeCallbackData(encoded);

      expect(decoded).toEqual(original);
    });

    test("should return null for invalid JSON", () => {
      const decoded = decodeCallbackData("invalid json");
      expect(decoded).toBeNull();
    });

    test("should return null for empty string", () => {
      const decoded = decodeCallbackData("");
      expect(decoded).toBeNull();
    });
  });

  describe("round-trip encoding", () => {
    test("should preserve answer data through encode/decode", () => {
      const data = { type: "answer" as const, questionId: "test-q", optionIndex: 2 };
      const encoded = encodeCallbackData(data);
      const decoded = decodeCallbackData(encoded);

      expect(decoded).toEqual(data);
    });

    test("should preserve menu data through encode/decode", () => {
      const data = { type: "menu" as const, action: "profile" };
      const encoded = encodeCallbackData(data);
      const decoded = decodeCallbackData(encoded);

      expect(decoded).toEqual(data);
    });
  });
});
