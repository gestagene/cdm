import React, { useState } from "react";
import { View, Text, Image, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/constants/theme";

/**
 * Same fields as ListingSummaryOut in listing-service (schemas.py):
 * id, title, price, category, condition, posted_at, cover_url
 */
export type ListingSummary = {
  id: string;
  title: string;
  price: number | string; // Decimal arrives as a string, e.g. "250.00"
  category: string;       // e.g. "uniforms" or "pe_shirt"
  condition: string;      // e.g. "good" or "like_new"
  posted_at?: string | null;
  cover_url?: string | null; // the picture. If missing, a placeholder is shown
};

type Props = {
  listing: ListingSummary;
  onPress?: () => void; // optional: e.g. open the listing page
};

// ---------- display helpers ----------

const CONDITION_LABEL: Record<string, string> = {
  new: "New",
  like_new: "Like New",
  good: "Used - Good",
  fair: "Used - Fair",
};

const humanize = (value: string) =>
  value.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// "good" -> "Used - Good". Text that is already readable is kept as is.
const conditionLabel = (value: string) =>
  CONDITION_LABEL[value] ?? (value.includes(" ") ? value : humanize(value));

const categoryLabel = (value: string) =>
  value.includes(" ") ? value : humanize(value);

// "250.00" -> "₱250", "1071.5" -> "₱1,071.50"
function formatPrice(price: number | string): string {
  const n = Number(price);
  if (Number.isNaN(n)) return "₱0";
  const fixed = Number.isInteger(n) ? n.toString() : n.toFixed(2);
  const [whole, decimals] = fixed.split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return "₱" + withCommas + (decimals ? "." + decimals : "");
}

/**
 * Wide, full-width card that sits on top of the chat.
 * Shows what the chat is about: picture, price, title, condition, category.
 *
 * Usage:  <ChatProductCard listing={listing} />
 */
export default function ChatProductCard({ listing, onPress }: Props) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = !!listing.cover_url && !imageFailed;

  const content = (
    <View style={styles.card}>
      {showImage ? (
        <Image
          source={{ uri: listing.cover_url as string }}
          style={styles.image}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <View style={[styles.image, styles.placeholder]}>
          <Ionicons name="image-outline" size={26} color="#9CA3AF" />
        </View>
      )}

      <View style={styles.info}>
        <Text style={styles.price}>{formatPrice(listing.price)}</Text>
        <Text style={styles.title} numberOfLines={1}>
          {listing.title}
        </Text>

        <View style={styles.tags}>
          <View style={styles.conditionBadge}>
            <Text style={styles.conditionText}>
              {conditionLabel(listing.condition)}
            </Text>
          </View>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryText}>
              {categoryLabel(listing.category)}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );

  return onPress ? (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress}>
      {content}
    </TouchableOpacity>
  ) : (
    content
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch", // full screen width
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  image: {
    width: 64,
    height: 64,
    borderRadius: 8,
  },
  placeholder: {
    backgroundColor: "#D1D5DB",
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    marginLeft: 12,
  },
  price: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.text,
    marginTop: 2,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 6,
  },
  conditionBadge: {
    backgroundColor: "#DDF5E6",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 2,
    marginRight: 6,
  },
  conditionText: {
    fontSize: 11,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  categoryBadge: {
    backgroundColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  categoryText: {
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
});