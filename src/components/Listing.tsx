import { useState } from "react";

import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";

import type { Listing } from "@/types/listing";
import { colors } from "../constants/theme";

/* ---------- Props ---------- */

interface ListedItemProps {
  listing: Pick<
    Listing,
    "id" | "title" | "price" | "condition"
  > & {
    category: string;
  };

  coverUrl?: string | null;
  onClick: () => void;
}

/* ---------- Condition Colors ---------- */

const CONDITION_COLORS: Record<
  Listing["condition"],
  { bg: string; fg: string }
> = {
  New: {
    bg: "#D9F7E2",
    fg: "#0B5A2B",
  },

  "Like New": {
    bg: "#D9F7E2",
    fg: "#0B5A2B",
  },

  Good: {
    bg: "#D9F7E2",
    fg: "#2E7D4F",
  },

  Fair: {
    bg: "#FFEFB8",
    fg: "#8A6A00",
  },
};

/* ---------- Product Card ---------- */

export default function ListedItem({
  listing,
  coverUrl,
  onClick,
}: ListedItemProps) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const badge =
    CONDITION_COLORS[listing.condition];

  const showImage =
    Boolean(coverUrl) && failedUrl !== coverUrl;

  return (
    <Pressable
      style={styles.card}
      onPress={onClick}
      accessibilityRole="button"
      accessibilityLabel={`View ${listing.title}`}
    >
      <View style={styles.imagePlaceholder}>
        {showImage && coverUrl ? (
          <Image
            source={{ uri: coverUrl }}
            style={styles.image}
            resizeMode="cover"
            onError={() => setFailedUrl(coverUrl)}
          />
        ) : (
          <Ionicons
            name="image-outline"
            size={30}
            color={colors.textMuted}
          />
        )}
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.price}>
          {"\u20B1"}{" "}
          {listing.price.toLocaleString("en-PH")}
        </Text>

        <Text
          style={styles.title}
          numberOfLines={1}
        >
          {listing.title}
        </Text>

        <View
          style={[
            styles.badge,
            { backgroundColor: badge.bg },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: badge.fg },
            ]}
          >
            {listing.condition}
          </Text>
        </View>

        <Text style={styles.category}>
          {listing.category}
        </Text>
      </View>
    </Pressable>
  );
}

/* ---------- Styles ---------- */

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 10,
    overflow: "hidden",
  },

  imagePlaceholder: {
    width: "100%",
    height: 100,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },

  image: {
    width: "100%",
    height: "100%",
  },

  cardBody: {
    padding: 8,
    gap: 2,
  },

  price: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },

  title: {
    fontSize: 12,
    color: colors.text,
  },

  badge: {
    alignSelf: "flex-start",
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 10,
  },

  badgeText: {
    fontSize: 10,
    fontWeight: "600",
  },

  category: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
});