import { request, ApiError } from "./api";
import type { Conversation, Message, MessagesPage } from "@/types/chat";

export { ApiError }; // item.tsx keeps importing it from here

const chat = <T>(path: string, options: Parameters<typeof request>[1] = {}) =>
  request<T>(`/api/chat${path}`, { service: "chat", ...options });

export const chatApi = {
  startConversation: (listing_id: string) =>
    chat<Conversation>("/conversations", {
      method: "POST",
      body: { listing_id },
    }),

  inbox: () => chat<Conversation[]>("/conversations"),

  history: (id: string, cursor?: string | null) => {
    const q = `limit=30${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    return chat<MessagesPage>(`/conversations/${id}/messages?${q}`);
  },

  send: (id: string, text: string) =>
    chat<Message>(`/conversations/${id}/messages`, {
      method: "POST",
      body: { text },
    }),
};
