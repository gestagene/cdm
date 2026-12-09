import { CHAT_WS_URL, tokenStore, refreshTokens } from "./api";
import { Message } from "@/types/chat";

type MessageListener = (conversationId: string, message: Message) => void;

class ChatSocket {
  private ws: WebSocket | null = null;
  private messageListeners = new Set<MessageListener>();
  private readyListeners = new Set<() => void>();
  private pingTimer?: ReturnType<typeof setInterval>;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private attempts = 0;
  private wanted = false;

  start() {
    this.wanted = true;
    this.open();
  }

  stop() {
    this.wanted = false;
    this.attempts = 0;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null; // so the old socket's late events are ignored
    ws?.close(1000);
  }

  onMessage(fn: MessageListener) {
    this.messageListeners.add(fn);
    return () => {
      this.messageListeners.delete(fn);
    };
  }

  onReady(fn: () => void) {
    this.readyListeners.add(fn);
    return () => {
      this.readyListeners.delete(fn);
    };
  }

  private open() {
    clearTimeout(this.retryTimer);
    if (!/^wss?:\/\//.test(CHAT_WS_URL)) {
      console.warn("Chat socket disabled: invalid WS URL", CHAT_WS_URL);
      return;
    }
    const ws = new WebSocket(CHAT_WS_URL);
    this.ws = ws;

    ws.onopen = () => {
      const token = tokenStore.access;
      if (!token) return ws.close();
      ws.send(JSON.stringify({ type: "auth", token }));
    };

    ws.onmessage = (e) => {
      if (this.ws !== ws || e.data === "pong") return;
      const data = JSON.parse(e.data);
      if (data.type === "ready") {
        this.attempts = 0;
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(
          () => ws.readyState === WebSocket.OPEN && ws.send("ping"),
          25_000,
        );
        this.readyListeners.forEach((fn) => fn());
      } else if (data.type === "message") {
        this.messageListeners.forEach((fn) =>
          fn(data.conversation_id, data.message),
        );
      }
    };

    ws.onclose = async (e) => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      this.ws = null;
      if (!this.wanted) return;

      if (e.code === 4401) await refreshTokens().catch(() => false);
      if (!this.wanted || this.ws) return; // stopped or reopened while refreshing

      const delay =
        Math.min(30_000, 1000 * 2 ** this.attempts++) + Math.random() * 500;
      this.retryTimer = setTimeout(() => this.open(), delay);
    };
  }
}

export const chatSocket = new ChatSocket();
