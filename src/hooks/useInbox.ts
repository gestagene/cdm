import { useCallback, useEffect, useRef, useState } from "react";
import { chatApi } from "@/services/chat";
import { chatSocket } from "@/services/socket";
import type { Conversation } from "@/types/chat";

export function useInbox(currentUserId: string) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [unreadIds, setUnreadIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const convsRef = useRef<Conversation[]>([]);
  const openIdRef = useRef<string | null>(null);

  useEffect(() => {
    convsRef.current = conversations;
  }, [conversations]);

  const load = useCallback(async () => {
    try {
      setConversations(await chatApi.inbox());
    } catch (e) {
      console.warn("inbox load failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const offReady = chatSocket.onReady(load);
    const offMessage = chatSocket.onMessage((cid, msg) => {
      // a conversation someone else just started with you: refetch
      if (!convsRef.current.some((c) => c.id === cid)) {
        load();
        return;
      }
      setConversations((prev) => {
        const found = prev.find((c) => c.id === cid);
        if (!found) return prev;
        const updated = {
          ...found,
          last_message: msg.text,
          last_message_at: msg.created_at,
        };
        return [updated, ...prev.filter((c) => c.id !== cid)];
      });
      if (msg.sender_id !== currentUserId && cid !== openIdRef.current) {
        setUnreadIds((s) => new Set(s).add(cid));
      }
    });
    return () => {
      offReady();
      offMessage();
    };
  }, [load, currentUserId]);

  const markOpen = (id: string | null) => {
    openIdRef.current = id;
    if (id)
      setUnreadIds((s) => {
        const n = new Set(s);
        n.delete(id);
        return n;
      });
  };

  return { conversations, unreadIds, loading, markOpen, reload: load };
}
