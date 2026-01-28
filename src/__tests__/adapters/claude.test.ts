import { describe, test, expect } from "bun:test";
import { ClaudeClient, isAskUserQuestion } from "../../adapters/claude";

describe("ClaudeClient", () => {
  describe("isAskUserQuestion", () => {
    test("should return true for valid AskUserQuestion input", () => {
      const input = {
        questions: [
          {
            question: "Which option do you prefer?",
            options: [
              { label: "Option A", description: "First option" },
              { label: "Option B", description: "Second option" },
            ],
          },
        ],
      };

      expect(isAskUserQuestion("AskUserQuestion", input)).toBe(true);
    });

    test("should return false for non-AskUserQuestion tool", () => {
      const input = {
        questions: [{ question: "test", options: [] }],
      };

      expect(isAskUserQuestion("Bash", input)).toBe(false);
    });

    test("should return false for invalid input structure", () => {
      expect(isAskUserQuestion("AskUserQuestion", null)).toBe(false);
      expect(isAskUserQuestion("AskUserQuestion", {})).toBe(false);
      expect(isAskUserQuestion("AskUserQuestion", { questions: "invalid" })).toBe(false);
    });
  });

  describe("ClaudeClient constructor", () => {
    test("should create client with default options", () => {
      const client = new ClaudeClient();
      expect(client).toBeDefined();
      expect(client.sessionId).toBeNull();
    });

    test("should create client with custom options", () => {
      const client = new ClaudeClient({
        cwd: "/tmp",
        allowedTools: ["Read", "Write"],
        maxTurns: 10,
      });
      expect(client).toBeDefined();
    });
  });

  describe("ClaudeClient abort", () => {
    test("should not throw when aborting without active process", () => {
      const client = new ClaudeClient();
      expect(() => client.abort()).not.toThrow();
    });
  });

  describe("ClaudeClient isRunning", () => {
    test("should return false when no process is running", () => {
      const client = new ClaudeClient();
      expect(client.isRunning()).toBe(false);
    });
  });

  describe("ClaudeClient interrupt", () => {
    test("should not throw when interrupting without active query", async () => {
      const client = new ClaudeClient();
      await expect(client.interrupt()).resolves.toBeUndefined();
    });
  });
});
