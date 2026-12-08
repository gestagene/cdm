import { useState, useEffect, useRef, useCallback } from "react";
import { chatApi } from "@/services/chat";
import type { Message } from "@/types/chat";
import { chatSocket } from "@/services/socket";

const merge = (a: Message[], b: Message[]) => {
  const byId = new Map<string, Message>();
  [...a, ...b].forEach((m) => byId.set(m.id, m)); // dedupe by id
  return [...byId.values()].sort((x, y) =>
    x.created_at.localeCompare(y.created_at),
  );
};

export function useConversation(conversationId: string) {
  const [messages, setMessages] = useState<Message[]>([]); // oldest → newest
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const firstLoad = useRef(true);

  const loadLatest = useCallback(async () => {
    try {
      const page = await chatApi.history(conversationId);
      setMessages((prev) => merge(prev, page.items));
      if (firstLoad.current) {
        setNextCursor(page.next_cursor);
        firstLoad.current = false;
      }
    } catch (e) {
      console.warn("history load failed", e);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    firstLoad.current = true;
    setMessages([]);
    loadLatest();
    const offMessage = chatSocket.onMessage((cid, msg) => {
      if (cid === conversationId) setMessages((prev) => merge(prev, [msg]));
    });
    const offReady = chatSocket.onReady(loadLatest); // refetch after every (re)connect
    return () => {
      offMessage();
      offReady();
    };
  }, [conversationId, loadLatest]);

  const loadOlder = async () => {
    // call when the user scrolls to the top
    if (!nextCursor) return;
    const page = await chatApi.history(conversationId, nextCursor);
    setMessages((prev) => merge(prev, page.items));
    setNextCursor(page.next_cursor);
  };

  const send = async (text: string) => {
    const msg = await chatApi.send(conversationId, text);
    setMessages((prev) => merge(prev, [msg]));
  };

  return { messages, loading, hasOlder: nextCursor !== null, loadOlder, send };
}
