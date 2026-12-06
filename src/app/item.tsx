import {
  useEffect,
  useState,
} from "react";

import {
  ActivityIndicator,
  Image,
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
} from "react-native";

import {
  useLocalSearchParams,
  router,
} from "expo-router";

import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";

import { colors } from "../constants/theme";

import type { Condition } from "../types/listing";
import type { ListingDetails } from "../types/listingApi";

import {
  getListingDetails,
  formatCondition,
  formatCategory,
  formatPrice,
} from "../services/listingService";

/* ---------- Condition Colors ---------- */

const CONDITION_COLORS: Record<
  Condition,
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

/* ---------- Screen ---------- */

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{
    id?: string;
  }>();

  return (
    <ItemContent
      key={id ?? "missing"}
      id={id}
    />
  );
}

/* ---------- Item Content ---------- */

function ItemContent({
  id,
}: {
  id?: string;
}) {
  const [search, setSearch] =
    useState("");

  const [listing, setListing] =
    useState<ListingDetails | null>(null);

  const [loading, setLoading] =
    useState(Boolean(id));

  const [error, setError] =
    useState<string | null>(
      id ? null : "Invalid listing ID."
    );

  const [retryCount, setRetryCount] =
    useState(0);

  const [imageIndex, setImageIndex] =
    useState(0);

  const [failedImages, setFailedImages] =
    useState<string[]>([]);

  /* ---------- Fetch Product ---------- */

  useEffect(() => {
    if (!id) {
      return;
    }

    const controller =
      new AbortController();

    const listingId = id;

    async function loadProduct() {
      try {
        const product =
          await getListingDetails(
            listingId,
            controller.signal
          );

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
          err instanceof Error
            ? err.message
            : "Unable to load product."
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

    setRetryCount(
      (current) => current + 1
    );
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

  /* ---------- Product Information ---------- */

  const productCondition =
    listing
      ? formatCondition(listing.condition)
      : "Good";

  const badge =
    CONDITION_COLORS[productCondition];

  const images = [
    ...(listing?.images ?? []),
  ].sort(
    (a, b) => a.position - b.position
  );

  const currentImage =
    images[imageIndex];

  const showImage =
    Boolean(currentImage?.url) &&
    !failedImages.includes(
      currentImage?.url ?? ""
    );

  /* ---------- UI ---------- */

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Marketplace Header */}

      <SafeAreaView
        edges={["top"]}
        style={styles.header}
      >
        <Text style={styles.headerTitle}>
          Colegio De Marketplace
        </Text>

        <View style={styles.searchBar}>
          <Pressable
            onPress={handleSearch}
          >
            <Ionicons
              name="search-outline"
              size={20}
              color={colors.text}
            />
          </Pressable>

          <TextInput
            style={styles.searchInput}
            placeholder="Search NSTP Uniform..."
            placeholderTextColor={
              colors.textMuted
            }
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
        >
          <Ionicons
            name="chevron-back"
            size={22}
            color={colors.text}
          />
        </Pressable>
      </View>

      {/* Loading State */}

      {loading ? (
        <View style={styles.stateContainer}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.stateText}>
            Loading product...
          </Text>
        </View>
      ) : error || !listing ? (
        <View style={styles.stateContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={44}
            color={colors.textMuted}
          />

          <Text style={styles.stateTitle}>
            Unable to load product
          </Text>

          <Text style={styles.stateText}>
            {error ??
              "Product not available."}
          </Text>

          {id && (
            <Pressable
              style={styles.retryButton}
              onPress={retry}
            >
              <Text style={styles.retryText}>
                Try Again
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={
            false
          }
          contentContainerStyle={
            styles.scrollContent
          }
        >
          {/* Product Images */}

          <View
            style={styles.imageContainer}
          >
            {showImage && currentImage ? (
              <Image
                source={{
                  uri: currentImage.url,
                }}
                style={styles.image}
                resizeMode="contain"
                onError={() => {
                  setFailedImages(
                    (current) => [
                      ...current,
                      currentImage.url,
                    ]
                  );
                }}
              />
            ) : (
              <>
                <Ionicons
                  name="image-outline"
                  size={48}
                  color="#C5C5C5"
                />

                <Text
                  style={
                    styles.imagePlaceholderText
                  }
                >
                  Product Image Unavailable
                </Text>
              </>
            )}

            {/* Previous Image */}

            {imageIndex > 0 && (
              <Pressable
                accessibilityLabel="Previous image"
                style={[
                  styles.imageArrow,
                  styles.previousArrow,
                ]}
                onPress={() =>
                  setImageIndex(
                    (current) =>
                      Math.max(
                        0,
                        current - 1
                      )
                  )
                }
              >
                <Ionicons
                  name="chevron-back"
                  size={22}
                  color="#333333"
                />
              </Pressable>
            )}

            {/* Next Image */}

            {imageIndex <
              images.length - 1 && (
              <Pressable
                accessibilityLabel="Next image"
                style={[
                  styles.imageArrow,
                  styles.nextArrow,
                ]}
                onPress={() =>
                  setImageIndex(
                    (current) =>
                      Math.min(
                        images.length - 1,
                        current + 1
                      )
                  )
                }
              >
                <Ionicons
                  name="chevron-forward"
                  size={22}
                  color="#333333"
                />
              </Pressable>
            )}

            {/* Image Pagination */}

            {images.length > 1 && (
              <View
                style={styles.pagination}
              >
                {images.map(
                  (image, index) => (
                    <Pressable
                      key={`${image.position}-${index}`}
                      accessibilityLabel={`Show image ${index + 1}`}
                      onPress={() =>
                        setImageIndex(index)
                      }
                      style={
                        index === imageIndex
                          ? styles.activeDot
                          : styles.inactiveDot
                      }
                      hitSlop={8}
                    />
                  )
                )}
              </View>
            )}
          </View>

          {/* Product Information */}

          <View style={styles.productInfo}>
            <Text style={styles.price}>
              {"\u20B1"}{" "}
              {formatPrice(listing.price)}
            </Text>

            <Text style={styles.title}>
              {listing.title}
            </Text>

            <View
              style={[
                styles.badge,
                {
                  backgroundColor:
                    badge.bg,
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
                  { color: badge.fg },
                ]}
              >
                {productCondition}
              </Text>
            </View>
          </View>

          {/* Action Buttons */}

          <View style={styles.actionRow}>
            <Pressable
              style={styles.messageButton}
              onPress={() =>
                router.push(
                  "/(tabs)/messages"
                )
              }
            >
              <Text
                style={styles.messageText}
              >
                Message
              </Text>
            </Pressable>

            <Pressable
              style={styles.moreButton}
              onPress={() =>
                console.log(
                  "More options for:",
                  listing.id
                )
              }
            >
              <Ionicons
                name="ellipsis-vertical"
                size={20}
                color={colors.text}
              />
            </Pressable>
          </View>

          {/* Product Details */}

          <View
            style={styles.detailsSection}
          >
            <Text
              style={styles.detailsTitle}
            >
              Details
            </Text>

            <Text
              style={styles.description}
            >
              {listing.description ||
                "No description available."}
            </Text>

            <Text style={styles.category}>
              Category:{" "}
              {formatCategory(
                listing.category
              )}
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
    fontWeight: "700",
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

  messageText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
  },

  moreButton: {
    width: 34,
    height: 38,
    justifyContent: "center",
    alignItems: "center",
  },

  detailsSection: {
    paddingHorizontal: 16,
    marginTop: 18,
    gap: 8,
  },

  detailsTitle: {
    fontSize: 13,
    fontStyle: "italic",
    fontWeight: "500",
    color: colors.text,
  },

  description: {
    fontSize: 12,
    color: colors.text,
    lineHeight: 19,
  },

  category: {
    fontSize: 11,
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
});