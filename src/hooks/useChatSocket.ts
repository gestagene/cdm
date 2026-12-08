import { useEffect } from "react";
import { AppState } from "react-native";
import { chatSocket } from "@/services/socket";
import { useAuth } from "@/hooks/useAuth";
import { isVerified } from "@/utils/verification";

export function useChatSocket() {
  const { user } = useAuth();
  // unverified users are locked out of chat, so don't connect for them
  const userId = user && isVerified(user) ? user.id : null;

  useEffect(() => {
    if (!userId) return;
    chatSocket.start();

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") chatSocket.start();
      else if (state === "background") chatSocket.stop();
    });

    return () => {
      sub.remove();
      chatSocket.stop(); // logout or account switch
    };
  }, [userId]);
}
