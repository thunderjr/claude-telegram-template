import type { ClaudeClientConfig } from "./adapters/claude";

export interface MenuButton {
  text: string;
  prompt?: string;      // If set, sends this prompt to Claude
  handler?: string;     // If set, triggers this named handler
}

export interface BotConfig {
  name: string;
  systemPrompt: string;
  claude: Partial<ClaudeClientConfig>;
  messages: {
    welcome: string;
    help: string;
  };
  menuButtons?: MenuButton[][];
  toolEmojis?: Record<string, string>;
}

export const config: BotConfig = {
  name: "My Bot",
  systemPrompt: "You are a helpful assistant.",
  claude: {
    // mcpServers: {},
    // allowedTools: [],
    // disallowedTools: ["Bash", "Write", "Edit"],
  },
  messages: {
    welcome: "Welcome! How can I help you?",
    help: "Just type a message and I'll assist you.",
  },
  menuButtons: [
    [{ text: "Help", handler: "help" }],
  ],
};
