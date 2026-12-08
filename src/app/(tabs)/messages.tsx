import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  BackHandler,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Image,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { RequireVerified } from "@/components/RequireVerified";
import type { Message, Conversation } from "@/types/chat";
import { useInbox } from "@/hooks/useInbox";
import { useConversation } from "@/hooks/useConversation";
import { useAuth } from "@/hooks/useAuth";
import { colors } from "@/constants/theme";
import { useLocalSearchParams, router } from "expo-router";
import { Alert } from "react-native";
import { ApiError } from "@/services/chat";
// =====================================================================
// 1. TYPES + CATEGORIES
// =====================================================================

// If "@/types/listing" already exports this list, import it instead
// and delete these two lines.
const CATEGORIES = [
  "All",
  "Uniforms",
  "Books",
  "Supplies",
  "Merch",
  "Electronics",
  "Arts",
  "Essentials",
  "Others",
] as const;
type Category = (typeof CATEGORIES)[number];

// Backend has no category field yet, so derive it from the listing title
// (e.g. "PE Shirt, Size M")
const categoryOf = (title: string): Category | null =>
  CATEGORIES.find((c) => title.toLowerCase().includes(c.toLowerCase())) ?? null;

type ChatItem =
  | { type: "date"; id: string; label: string }
  | { type: "message"; id: string; message: Message };

// =====================================================================
// 2. HELPERS
// =====================================================================

// "10:45 AM"
function formatTime(iso: string): string {
  const d = new Date(iso);
  let h = d.getHours();
  const m = d.getMinutes().toString().padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

// "Today" / "Yesterday" / "Nov 22, 2026"  (date divider inside the chat)
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, now)) return "Today";
  if (isSameDay(d, yesterday)) return "Yesterday";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

// "2m" / "1h" / "Yesterday"  (time shown in the conversation list)
function listTime(iso: string): string {
  const d = new Date(iso);
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "Now";
  if (diffMin < 60) return `${diffMin}m`;
  if (isSameDay(d, new Date())) return `${Math.floor(diffMin / 60)}h`;
  return dayLabel(iso);
}

// Tracks whether the on-screen keyboard is open
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const showEvt =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvt, () => setOpen(true));
    const hide = Keyboard.addListener(hideEvt, () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}

// =====================================================================
// 3. COMPONENTS
// =====================================================================

// ---- MessageBubble: one chat message --------------------------------
function MessageBubble({
  message,
  myId,
  otherName,
}: {
  message: Message;
  myId: string;
  otherName: string;
}) {
  const isMine = message.sender_id === myId;
  const [showTime, setShowTime] = useState(false);
  return (
    <View style={[bubble.wrap, isMine ? bubble.right : bubble.left]}>
      {!isMine && <Text style={bubble.name}>{otherName}</Text>}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => setShowTime((v) => !v)}
        style={[bubble.box, isMine ? bubble.boxMine : bubble.boxTheirs]}
      >
        <Text
          style={[bubble.text, isMine ? bubble.textMine : bubble.textTheirs]}
        >
          {message.text}
        </Text>
      </TouchableOpacity>
      {showTime && (
        <Text style={bubble.time}>{formatTime(message.created_at)}</Text>
      )}
    </View>
  );
}

// ---- ProductCard: the item they are ordering ------------------------
function ProductCard({
  title,
  coverUrl,
}: {
  title: string;
  coverUrl?: string | null;
}) {
  return (
    <View style={card.card}>
      {coverUrl ? (
        <Image
          source={{ uri: coverUrl }}
          style={card.image}
          resizeMode="cover"
        />
      ) : (
        <View style={[card.image, card.imagePlaceholder]} />
      )}
      <View style={card.info}>
        <Text style={card.title} numberOfLines={2}>
          {title}
        </Text>
      </View>
    </View>
  );
}

// ---- ConversationItem: one row in the list --------------------------
function ConversationItem({
  conversation: c,
  unread,
  onPress,
}: {
  conversation: Conversation;
  unread: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={item.row} activeOpacity={0.6} onPress={onPress}>
      <View style={item.avatar} />
      <View style={item.text}>
        <Text
          style={[item.name, unread ? item.bold : item.muted]}
          numberOfLines={1}
        >
          {c.listing_title}
        </Text>
        <Text
          style={[item.preview, unread ? item.bold : item.muted]}
          numberOfLines={1}
        >
          {c.last_message ?? ""}
        </Text>
      </View>
      <View style={item.meta}>
        <Text style={item.time}>{listTime(c.last_message_at)}</Text>
        {unread && <View style={item.dot} />}
      </View>
      <View style={item.thumb}>
        {c.listing_cover_url ? (
          <Image
            source={{ uri: c.listing_cover_url }}
            style={item.thumbImg}
            resizeMode="cover"
          />
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

// =====================================================================
// 4. SCREEN (this is what the tab shows)
// =====================================================================

export default function MessagesScreen() {
  const { user } = useAuth();
  const myId = user?.id ?? "";
  const { conversationId } = useLocalSearchParams<{
    conversationId?: string;
  }>();
  const { conversations, unreadIds, loading, markOpen, reload } =
    useInbox(myId);
  const reloadedFor = useRef<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [category, setCategory] = useState<Category | null>(null);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  const openChat = (id: string) => {
    markOpen(id);
    setSelectedId(id);
  };
  const closeChat = () => {
    markOpen(null);
    setSelectedId(null);
  };

  useEffect(() => {
    if (!conversationId) return;

    if (conversations.some((c) => c.id === conversationId)) {
      openChat(conversationId);
      router.setParams({ conversationId: undefined }); // clear so it doesn't reopen later
      return;
    }

    // New conversation isn't in the inbox yet: refetch once
    if (!loading && reloadedFor.current !== conversationId) {
      reloadedFor.current = conversationId;
      reload();
    }
  }, [conversationId, conversations, loading]);

  // Android back button closes the chat instead of leaving the screen
  useEffect(() => {
    if (!selectedId) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      closeChat();
      return true;
    });
    return () => sub.remove();
  }, [selectedId]);

  // Search (user name, listing title, last message) + Unread + Category filter
  // (backend already sorts newest first)
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (onlyUnread && !unreadIds.has(c.id)) return false;
      if (category && categoryOf(c.listing_title) !== category) return false;
      if (!q) return true;
      return (
        (c.other_user_name ?? "").toLowerCase().includes(q) ||
        c.listing_title.toLowerCase().includes(q) ||
        (c.last_message ?? "").toLowerCase().includes(q)
      );
    });
  }, [conversations, unreadIds, search, onlyUnread, category]);

  if (selected) {
    return (
      <RequireVerified>
        <ChatScreen
          key={selected.id}
          conversation={selected}
          myId={myId}
          onClose={closeChat}
        />
      </RequireVerified>
    );
  }

  return (
    <RequireVerified>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <StatusBar barStyle="light-content" />

        <View style={styles.header}>
          <Text style={styles.headerTitle}>Messages</Text>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={20} color={colors.text} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search name, item or message"
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Filters: Unread + the 4 item categories */}
        <View style={styles.filterWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            <TouchableOpacity
              style={[styles.chip, onlyUnread && styles.chipActive]}
              onPress={() => setOnlyUnread((v) => !v)}
            >
              <Text
                style={[styles.chipText, onlyUnread && styles.chipTextActive]}
              >
                Unread
              </Text>
            </TouchableOpacity>

            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.chip, category === cat && styles.chipActive]}
                onPress={() => setCategory(category === cat ? null : cat)}
              >
                <Text
                  style={[
                    styles.chipText,
                    category === cat && styles.chipTextActive,
                  ]}
                >
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <FlatList
          data={visible}
          keyExtractor={(c) => c.id}
          renderItem={({ item: c }) => (
            <ConversationItem
              conversation={c}
              unread={unreadIds.has(c.id)}
              onPress={() => openChat(c.id)}
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          style={styles.list}
          contentContainerStyle={{ paddingBottom: 120 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <Text style={styles.empty}>
              {loading ? "Loading…" : "No conversations found."}
            </Text>
          }
        />
      </SafeAreaView>
    </RequireVerified>
  );
}

// ---- ChatScreen: opens when you tap a conversation ------------------

function ChatScreen({
  conversation,
  myId,
  onClose,
}: {
  conversation: Conversation;
  myId: string;
  onClose: () => void;
}) {
  const { messages, loading, hasOlder, loadOlder, send } = useConversation(
    conversation.id,
  );
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList<ChatItem>>(null);
  const stickToBottom = useRef(true);
  const loadingOlder = useRef(false);
  const keyboardOpen = useKeyboardOpen();

  // Put a "Today" / "Yesterday" divider whenever the day changes
  const items = useMemo<ChatItem[]>(() => {
    const out: ChatItem[] = [];
    let lastDay = "";
    messages.forEach((m) => {
      const label = dayLabel(m.created_at);
      if (label !== lastDay) {
        out.push({ type: "date", id: `date-${m.id}`, label });
        lastDay = label;
      }
      out.push({ type: "message", id: m.id, message: m });
    });
    return out;
  }, [messages]);

  // When the keyboard opens, keep the newest message in view
  useEffect(() => {
    if (keyboardOpen) {
      stickToBottom.current = true;
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [keyboardOpen]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    stickToBottom.current = true;
    try {
      await send(text);
    } catch (e) {
      setDraft(text);
      if (e instanceof ApiError && e.status === 403) {
        Alert.alert(
          "Verification required",
          "Verify your account to send messages.",
          [
            { text: "Not now", style: "cancel" },
            { text: "Verify", onPress: () => router.push("/verification") },
          ],
        );
      } else {
        Alert.alert("Couldn't send", "Check your connection and try again.");
      }
    } finally {
      setSending(false);
    }
  };

  const handleStartReached = async () => {
    if (!hasOlder || loadingOlder.current) return;
    loadingOlder.current = true;
    try {
      await loadOlder();
    } finally {
      loadingOlder.current = false;
    }
  };

  const canSend = !!draft.trim() && !sending;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar barStyle="light-content" />

      {/* The keyboard-avoiding view wraps the whole screen so the composer
          is pushed up above the keyboard with no manual offset needed */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {/* Header: avatar, name, close button */}
        <View style={chat.header}>
          <View style={chat.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={chat.name} numberOfLines={1}>
              {conversation.other_user_name}
            </Text>
          </View>
          <TouchableOpacity
            style={chat.closeBtn}
            onPress={onClose}
            hitSlop={10}
          >
            <Ionicons name="close" size={18} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* What they are ordering */}
        <ProductCard
          title={conversation.listing_title}
          coverUrl={conversation.listing_cover_url}
        />

        <View style={chat.body}>
          <FlatList
            ref={listRef}
            data={items}
            keyExtractor={(i) => i.id}
            contentContainerStyle={{ padding: 16 }}
            keyboardShouldPersistTaps="handled"
            onStartReached={handleStartReached}
            onStartReachedThreshold={0.2}
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            scrollEventThrottle={100}
            onScroll={(e) => {
              const { contentOffset, contentSize, layoutMeasurement } =
                e.nativeEvent;
              stickToBottom.current =
                contentSize.height -
                  (contentOffset.y + layoutMeasurement.height) <
                80;
            }}
            onContentSizeChange={() => {
              if (stickToBottom.current)
                listRef.current?.scrollToEnd({ animated: true });
            }}
            ListEmptyComponent={
              loading ? <Text style={chat.dateLabel}>Loading…</Text> : undefined
            }
            renderItem={({ item: i }) =>
              i.type === "date" ? (
                <Text style={chat.dateLabel}>{i.label}</Text>
              ) : (
                <MessageBubble
                  message={i.message}
                  myId={myId}
                  otherName={conversation.other_user_name}
                />
              )
            }
          />

          {/* Big bottom padding only while the keyboard is closed (clears the
              tab bar). With the keyboard open it sits right above the keys. */}
          <View
            style={[chat.composer, { paddingBottom: keyboardOpen ? 10 : 100 }]}
          >
            <TextInput
              style={chat.input}
              placeholder="Type a message"
              placeholderTextColor={colors.textMuted}
              value={draft}
              onChangeText={setDraft}
              multiline
            />
            <TouchableOpacity
              style={[chat.sendBtn, !canSend && chat.sendBtnOff]}
              onPress={submit}
              disabled={!canSend}
            >
              <Ionicons name="send" size={18} color={colors.textGreenBg} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// =====================================================================
// 5. STYLES
// =====================================================================

// Screen + list
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primary },
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 16,
  },
  headerTitle: {
    color: colors.textGreenBg,
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 14,
    textAlign: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: colors.background,
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    letterSpacing: 1,
    color: colors.text,
  },
  filterWrap: { backgroundColor: colors.background },
  filterRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "center",
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 5,
    marginRight: 8,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, letterSpacing: 1, color: colors.text },
  chipTextActive: { color: colors.textGreenBg },
  list: { flex: 1, backgroundColor: colors.background },
  separator: { height: 1, backgroundColor: colors.border },
  empty: { textAlign: "center", marginTop: 40, color: colors.textMuted },
});

// MessageBubble
const bubble = StyleSheet.create({
  name: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.textMuted,
    marginBottom: 3,
    marginHorizontal: 4,
  },
  wrap: { maxWidth: "80%", marginBottom: 12 },
  left: { alignSelf: "flex-start", alignItems: "flex-start" },
  right: { alignSelf: "flex-end", alignItems: "flex-end" },
  box: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  boxMine: { backgroundColor: colors.primary },
  boxTheirs: { backgroundColor: "#E5E7EB" },
  text: { fontSize: 13, letterSpacing: 0.5 },
  textMine: { color: colors.textGreenBg },
  textTheirs: { color: colors.text },
  time: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 3,
    marginHorizontal: 4,
  },
});

// ProductCard
const card = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  image: { width: 64, height: 64, borderRadius: 8 },
  imagePlaceholder: { backgroundColor: "#B5B5B5" },
  info: { flex: 1, marginLeft: 12 },
  price: { fontSize: 16, fontWeight: "700", color: colors.text },
  title: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 2 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#DDF5E6",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 2,
    marginTop: 6,
  },
  badgeText: { fontSize: 11, color: colors.primary, letterSpacing: 0.5 },
});

// ConversationItem
const item = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, marginLeft: 12, marginRight: 8 },
  name: { fontSize: 14, letterSpacing: 1, marginBottom: 4 },
  preview: { fontSize: 13, letterSpacing: 1 },
  bold: { fontWeight: "700", color: colors.text },
  muted: { color: colors.textMuted },
  meta: {
    alignItems: "flex-end",
    alignSelf: "stretch",
    justifyContent: "space-between",
    paddingVertical: 4,
    marginRight: 8,
    minWidth: 50,
  },
  time: { fontSize: 11, color: colors.textMuted, letterSpacing: 1 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginRight: 4,
    marginBottom: 6,
  },

  thumb: {
    width: 60,
    height: 60,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border, // colors.surface is the same as the background, so it was invisible
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  thumbImg: { width: 58, height: 58 }, // 60 minus 1px border on each side
});

// ChatScreen
const chat = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.background,
    marginRight: 12,
  },
  name: {
    color: colors.textGreenBg,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 1,
  },
  course: {
    color: colors.textGreenBg,
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 1,
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  body: { flex: 1, backgroundColor: colors.background },
  dateLabel: {
    alignSelf: "center",
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 1,
    marginBottom: 12,
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingTop: 10,
    // paddingBottom is set in the component: 100 when the keyboard is closed
    // (so the tab bar doesn't cover the box), 10 when it is open
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  input: {
    flex: 1,
    maxHeight: 100,
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  sendBtnOff: { opacity: 0.4 },
});
