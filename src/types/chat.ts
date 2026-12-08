export type Message = {
  id: string;
  sender_id: string;
  text: string;
  created_at: string;
};
export type Conversation = {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_cover_url?: string | null;
  other_user_id: string;
  other_user_name: string;
  last_message: string | null;
  last_message_at: string;
};
export type MessagesPage = { items: Message[]; next_cursor: string | null };
