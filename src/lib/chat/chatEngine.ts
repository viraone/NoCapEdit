export type ChatEngine = "deepseek" | "studio";

export const CHAT_ENGINE_KEY = "reelflow.chatEngine";

const listeners = new Set<() => void>();

export function loadChatEngine(): ChatEngine {
  try {
    const value = localStorage.getItem(CHAT_ENGINE_KEY);
    if (value === "studio") {
      return "studio";
    }
    return "deepseek";
  } catch {
    return "deepseek";
  }
}

export function saveChatEngine(engine: ChatEngine): void {
  try {
    localStorage.setItem(CHAT_ENGINE_KEY, engine);
  } catch {
    // Ignore storage errors
  }

  listeners.forEach((listener) => {
    listener();
  });
}

export function subscribeChatEngine(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
