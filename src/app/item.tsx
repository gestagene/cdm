import { useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";

import { chatApi, ApiError } from "@/services/chat";
import { useAuth } from "@/hooks/useAuth";
import { isVerified } from "@/utils/verification";

import { colors } from "../constants/theme";

import type { Condition } from "../types/listing";
import type { ListingDetails } from "../types/listingApi";

import {
  getListingDetails,
  formatCondition,
  formatCategory,
  formatPrice,
} from "../services/listingService";

// Local fallback so this file compiles even if the theme has no `error` key.
const ERROR_COLOR = "#EF4444";

/* ---------- Condition Colors ---------- */

const CONDITION_COLORS: Record<Condition, { bg: string; fg: string }> = {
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

/* ---------- Screen ---------- */

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{
    id?: string;
  }>();

  return <ItemContent key={id ?? "missing"} id={id} />;
}

/* ---------- Item Content ---------- */

function ItemContent({ id }: { id?: string }) {
  const { user } = useAuth();

  const [search, setSearch] = useState("");

  const [listing, setListing] = useState<ListingDetails | null>(null);

  const [loading, setLoading] = useState(Boolean(id));

  const [error, setError] = useState<string | null>(
    id ? null : "Invalid listing ID.",
  );

  const [retryCount, setRetryCount] = useState(0);

  const [imageIndex, setImageIndex] = useState(0);

  const [failedImages, setFailedImages] = useState<string[]>([]);

  // Chat-start state is separate from `error` so a failed "Message" tap
  // never replaces the whole listing with the "Unable to load" screen.
  const [starting, setStarting] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  /* ---------- Fetch Product ---------- */

  useEffect(() => {
    if (!id) {
      return;
    }

    const controller = new AbortController();

    const listingId = id;

    async function loadProduct() {
      try {
        const product = await getListingDetails(listingId, controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setListing(product);
        setImageIndex(0);
        setFailedImages([]);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          err instanceof Error ? err.message : "Unable to load product.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadProduct();

    return () => controller.abort();
  }, [id, retryCount]);

  /* ---------- Retry ---------- */

  const retry = () => {
    if (!id || loading) {
      return;
    }

    setError(null);
    setLoading(true);

    setRetryCount((current) => current + 1);
  };

  /* ---------- Search Navigation ---------- */

  const handleSearch = () => {
    router.replace({
      pathname: "/(tabs)",
      params: {
        search: search.trim(),
      },
    });
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  };

  /* ---------- Message Seller ---------- */

  const handleMessage = async () => {
    if (!listing || starting) {
      return;
    }

    // UX gate only. The backend still enforces verification with a 403.
    if (!isVerified(user)) {
      Alert.alert(
        "Verification required",
        "Please verify your student ID or institutional email to message sellers.",
        [
          { text: "Not now", style: "cancel" },
          {
            text: "Verify",
            onPress: () => router.push("/verification"),
          },
        ],
      );
      return;
    }

    setStarting(true);
    setActionError(null);

    try {
      const conversation = await chatApi.startConversation(listing.id);

      router.push({
        pathname: "/(tabs)/messages",
        params: { conversationId: conversation.id },
      });
    } catch (err) {
      if (err instanceof ApiError && err.cause === "verification_required") {
        router.push("/verification");
      } else if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("Couldn't open chat. Please try again.");
      }
    } finally {
      setStarting(false);
    }
  };

  /* ---------- Product Information ---------- */

  const productCondition = listing
    ? formatCondition(listing.condition)
    : "Good";

  const badge = CONDITION_COLORS[productCondition] ?? CONDITION_COLORS.Good;

  const images = [...(listing?.images ?? [])].sort(
    (a, b) => a.position - b.position,
  );

  const currentImage = images[imageIndex];

  const showImage =
    Boolean(currentImage?.url) &&
    !failedImages.includes(currentImage?.url ?? "");

  /* ---------- UI ---------- */

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Marketplace Header */}

      <SafeAreaView edges={["top"]} style={styles.header}>
        <Text style={styles.headerTitle}>Colegio De Marketplace</Text>

        <View style={styles.searchBar}>
          <Pressable
            onPress={handleSearch}
            accessibilityRole="button"
            accessibilityLabel="Search"
          >
            <Ionicons name="search-outline" size={20} color={colors.text} />
          </Pressable>

          <TextInput
            style={styles.searchInput}
            placeholder="Search NSTP Uniform..."
            placeholderTextColor={colors.textMuted}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={handleSearch}
            returnKeyType="search"
          />
        </View>
      </SafeAreaView>

      {/* Back Button */}

      <View style={styles.backHeader}>
        <Pressable
          style={styles.backButton}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      </View>

      {/* Loading State */}

      {loading ? (
        <View style={styles.stateContainer}>
          <ActivityIndicator size="large" color={colors.primary} />

          <Text style={styles.stateText}>Loading product...</Text>
        </View>
      ) : error || !listing ? (
        <View style={styles.stateContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={44}
            color={colors.textMuted}
          />

          <Text style={styles.stateTitle}>Unable to load product</Text>

          <Text style={styles.stateText}>
            {error ?? "Product not available."}
          </Text>

          {id && (
            <Pressable style={styles.retryButton} onPress={retry}>
              <Text style={styles.retryText}>Try Again</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Product Images */}

          <View style={styles.imageContainer}>
            {showImage && currentImage ? (
              <Image
                source={{
                  uri: currentImage.url,
                }}
                style={styles.image}
                resizeMode="contain"
                onError={() => {
                  setFailedImages((current) => [...current, currentImage.url]);
                }}
              />
            ) : (
              <>
                <Ionicons name="image-outline" size={48} color="#C5C5C5" />

                <Text style={styles.imagePlaceholderText}>
                  Product Image Unavailable
                </Text>
              </>
            )}

            {/* Previous Image */}

            {imageIndex > 0 && (
              <Pressable
                accessibilityLabel="Previous image"
                style={[styles.imageArrow, styles.previousArrow]}
                onPress={() =>
                  setImageIndex((current) => Math.max(0, current - 1))
                }
              >
                <Ionicons name="chevron-back" size={22} color="#333333" />
              </Pressable>
            )}

            {/* Next Image */}

            {imageIndex < images.length - 1 && (
              <Pressable
                accessibilityLabel="Next image"
                style={[styles.imageArrow, styles.nextArrow]}
                onPress={() =>
                  setImageIndex((current) =>
                    Math.min(images.length - 1, current + 1),
                  )
                }
              >
                <Ionicons name="chevron-forward" size={22} color="#333333" />
              </Pressable>
            )}

            {/* Image Pagination */}

            {images.length > 1 && (
              <View style={styles.pagination}>
                {images.map((image, index) => (
                  <Pressable
                    key={`${image.position}-${index}`}
                    accessibilityLabel={`Show image ${index + 1}`}
                    onPress={() => setImageIndex(index)}
                    style={
                      index === imageIndex
                        ? styles.activeDot
                        : styles.inactiveDot
                    }
                    hitSlop={8}
                  />
                ))}
              </View>
            )}
          </View>

          {/* Product Information */}

          <View style={styles.productInfo}>
            <Text style={styles.price}>
              {"\u20B1"} {formatPrice(listing.price)}
            </Text>

            <Text style={styles.title}>{listing.title}</Text>

            <View
              style={[
                styles.badge,
                {
                  backgroundColor: badge.bg,
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: badge.fg }]}>
                {productCondition}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}

          <View style={styles.actionRow}>
            <Pressable
              style={[
                styles.messageButton,
                starting && styles.messageButtonBusy,
              ]}
              onPress={() => void handleMessage()}
              disabled={starting}
              accessibilityRole="button"
              accessibilityLabel="Message seller"
            >
              {starting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.messageText}>Message</Text>
              )}
            </Pressable>

            <Pressable
              style={styles.moreButton}
              onPress={() => console.log("More options for:", listing.id)}
              accessibilityRole="button"
              accessibilityLabel="More options"
            >
              <Ionicons
                name="ellipsis-vertical"
                size={20}
                color={colors.text}
              />
            </Pressable>
          </View>

          {actionError && <Text style={styles.actionError}>{actionError}</Text>}
          {/*Seller Info */}
          <View style={styles.sellerSection}>
            <Text style={styles.sectionTitle}>Seller Information</Text>

            <View style={styles.sellerRow}>
              <View style={styles.sellerAvatar}>
                <Ionicons name="person" size={18} color={colors.textMuted} />
              </View>

              <Text style={styles.sellerName}>
                {listing.seller_name || "Unknown seller"}
              </Text>
            </View>
          </View>
          {/* Product Details */}
          <View></View>
          <View style={styles.detailsSection}>
            <Text style={styles.detailsTitle}>Details</Text>

            <Text style={styles.description}>
              {listing.description || "No description available."}
            </Text>

            <Text style={styles.category}>
              Category: {formatCategory(listing.category)}
            </Text>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

/* ---------- Styles ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingBottom: 18,
    alignItems: "center",
  },

  headerTitle: {
    color: colors.textGreenBg,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 14,
  },

  searchBar: {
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
    fontSize: 14,
    color: colors.text,
    paddingVertical: 0,
  },

  scrollContent: {
    paddingBottom: 24,
  },

  backHeader: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },

  backButton: {
    width: 34,
    height: 34,
    borderRadius: 20,
    backgroundColor: "#E8E8E8",
    justifyContent: "center",
    alignItems: "center",
  },

  imageContainer: {
    height: 220,
    backgroundColor: "#F3F3F3",
    marginHorizontal: 16,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },

  image: {
    width: "100%",
    height: "100%",
  },

  imagePlaceholderText: {
    fontSize: 11,
    color: "#A0A0A0",
    marginTop: 6,
  },

  imageArrow: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },

  previousArrow: {
    left: 8,
  },

  nextArrow: {
    right: 8,
  },

  pagination: {
    position: "absolute",
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: "#333333",
  },

  inactiveDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: "#BDBDBD",
  },

  productInfo: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 5,
  },

  price: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
  },

  title: {
    fontSize: 16,
    fontWeight: "bold",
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
    fontSize: 12,
    fontWeight: "600",
  },

  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
    marginTop: 12,
  },

  messageButton: {
    flex: 1,
    height: 42,
    borderRadius: 24,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },

  messageButtonBusy: {
    opacity: 0.7,
  },

  messageText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },

  moreButton: {
    width: 34,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
  },

  actionError: {
    color: ERROR_COLOR,
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 16,
    marginTop: 8,
  },

  detailsSection: {
    paddingHorizontal: 16,
    marginTop: 18,
    gap: 8,
  },

  detailsTitle: {
    fontSize: 14,
    fontStyle: "italic",
    fontWeight: "bold",
    color: colors.text,
  },

  description: {
    fontSize: 14,
    color: colors.text,
    lineHeight: 19,
  },

  category: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 5,
  },

  stateContainer: {
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 50,
    gap: 12,
  },

  stateTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },

  stateText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },

  retryButton: {
    backgroundColor: colors.primary,
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },

  retryText: {
    color: colors.textGreenBg,
    fontSize: 13,
    fontWeight: "600",
  },
  sellerSection: {
    paddingHorizontal: 16,
    marginTop: 18,
    gap: 8,
  },

  sectionTitle: {
    fontSize: 14,
    fontStyle: "italic",
    fontWeight: "bold",
    color: colors.text,
  },

  sellerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  sellerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E8E8E8",
    justifyContent: "center",
    alignItems: "center",
  },

  sellerName: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
});
