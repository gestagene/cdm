import { useCallback, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../constants/theme";
import { useAuth } from "../hooks/useAuth";

import {
  getMyListings,
  markListingAsSold,
  formatCategory,
  formatCondition,
  formatPrice,
} from "../services/listingService";

import type { ListingOwner } from "../types/listingApi";

/* ---------- FILTERS ---------- */

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "pending", label: "Pending" },
  { value: "rejected", label: "Rejected" },
  { value: "sold", label: "Sold" },
  { value: "removed", label: "Removed" },
  { value: "needs_review", label: "Needs Review" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

/* ---------- STATUS CONFIGURATION ---------- */

const STATUS_CONFIG: Record<
  string,
  {
    label: string;
    color: string;
    background: string;
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  active: {
    label: "Active",
    color: colors.primary,
    background: "#D9F7E2",
    icon: "checkmark-circle-outline",
  },
  pending: {
    label: "Pending",
    color: "#8A6A00",
    background: "#FFF3CD",
    icon: "time-outline",
  },
  rejected: {
    label: "Rejected",
    color: "#B91C1C",
    background: "#FEE2E2",
    icon: "close-circle-outline",
  },
  sold: {
    label: "Sold",
    color: "#1D4ED8",
    background: "#DBEAFE",
    icon: "checkmark-done-outline",
  },
  removed: {
    label: "Removed",
    color: "#525252",
    background: "#E5E7EB",
    icon: "archive-outline",
  },
  needs_review: {
    label: "Needs Review",
    color: "#1D4ED8",
    background: "#DBEAFE",
    icon: "eye-outline",
  },
};

function getStatusConfig(status: string) {
  return (
    STATUS_CONFIG[status] ?? {
      label: status
        ? formatCategory(status)
        : "Unknown",
      color: colors.textMuted,
      background: colors.surface,
      icon: "information-circle-outline" as const,
    }
  );
}

/* ---------- REJECTION REASONS ---------- */

function formatRejectReason(
  reason: string | null
) {
  switch (reason) {
    case "inappropriate_image":
      return "One or more images contain inappropriate content.";

    case "image_quality":
      return "One or more images did not meet the required quality.";

    default:
      return reason
        ? formatCategory(reason)
        : "No rejection reason was provided.";
  }
}

/* ---------- DATE FORMATTING ---------- */

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date unavailable";
  }

  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/* ---------- LISTING IMAGE ---------- */

function ListingThumbnail({
  uri,
}: {
  uri?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <View style={styles.thumbnailPlaceholder}>
        <Ionicons
          name="image-outline"
          size={30}
          color={colors.textMuted}
        />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={styles.thumbnail}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

/* ---------- LISTING CARD ---------- */

interface ListingCardProps {
  item: ListingOwner;
  onPress: () => void;
  onSell: () => void;
  selling: boolean;
  saleBusy: boolean;
}

function ListingCard({
  item,
  onPress,
  onSell,
  selling,
  saleBusy,
}: ListingCardProps) {
  const status = getStatusConfig(item.status);

  const isActive = item.status === "active";
  const isSold = item.status === "sold";

  const cover =
    isActive || isSold
      ? [...item.images].sort(
          (a, b) => a.position - b.position
        )[0]?.url
      : undefined;

  return (
    <View style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.7}
        disabled={!isActive || saleBusy}
        onPress={onPress}
        accessibilityRole={
          isActive ? "button" : undefined
        }
        style={styles.cardMain}
      >
        <ListingThumbnail
          key={cover ?? "placeholder"}
          uri={cover}
        />

        <View style={styles.cardInfo}>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor:
                  status.background,
              },
            ]}
          >
            <Ionicons
              name={status.icon}
              size={13}
              color={status.color}
            />

            <Text
              style={[
                styles.statusText,
                { color: status.color },
              ]}
            >
              {status.label}
            </Text>
          </View>

          <Text
            style={styles.listingTitle}
            numberOfLines={2}
          >
            {item.title}
          </Text>

          <Text style={styles.price}>
            ₱ {formatPrice(item.price)}
          </Text>

          <Text style={styles.metadata}>
            {formatCategory(item.category)}
            {" · "}
            {formatCondition(item.condition)}
          </Text>

          <Text style={styles.date}>
            Created {formatDate(item.created_at)}
          </Text>
        </View>

        {isActive && (
          <Ionicons
            name="chevron-forward"
            size={20}
            color={colors.textMuted}
          />
        )}
      </TouchableOpacity>

      {/* ---------- MARK AS SOLD BUTTON ---------- */}

      {isActive && (
        <TouchableOpacity
          style={[
            styles.sellButton,
            saleBusy && styles.disabledButton,
          ]}
          disabled={saleBusy}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${item.title} as sold`}
          accessibilityState={{
            disabled: saleBusy,
            busy: selling,
          }}
          onPress={onSell}
        >
          {selling ? (
            <>
              <ActivityIndicator
                size="small"
                color={colors.textGreenBg}
              />

              <Text style={styles.buttonText}>
                Updating...
              </Text>
            </>
          ) : (
            <>
              <Ionicons
                name="checkmark-circle-outline"
                size={19}
                color={colors.textGreenBg}
              />

              <Text style={styles.buttonText}>
                Mark as Sold
              </Text>
            </>
          )}
        </TouchableOpacity>
      )}

      {/* ---------- SOLD NOTICE ---------- */}

      {isSold && (
        <View style={styles.soldNotice}>
          <Ionicons
            name="checkmark-done-outline"
            size={18}
            color="#1D4ED8"
          />

          <Text style={styles.reviewText}>
            Sold. No longer visible in the
            marketplace.
          </Text>
        </View>
      )}

      {/* ---------- REMOVED NOTICE ---------- */}

      {item.status === "removed" && (
        <View style={styles.removedNotice}>
          <Ionicons
            name="archive-outline"
            size={18}
            color="#525252"
          />

          <Text style={styles.removedText}>
            This listing has been removed.
          </Text>
        </View>
      )}

      {/* ---------- PENDING NOTICE ---------- */}

      {item.status === "pending" && (
        <View style={styles.statusNotice}>
          <Ionicons
            name="time-outline"
            size={17}
            color="#8A6A00"
          />

          <Text style={styles.pendingNotice}>
            Your listing is awaiting image
            moderation.
          </Text>
        </View>
      )}

      {/* ---------- NEEDS REVIEW NOTICE ---------- */}

      {item.status === "needs_review" && (
        <View style={styles.reviewNotice}>
          <Ionicons
            name="information-circle-outline"
            size={17}
            color="#1D4ED8"
          />

          <Text style={styles.reviewText}>
            Your listing requires further review.
          </Text>
        </View>
      )}

      {/* ---------- REJECTED NOTICE ---------- */}

      {item.status === "rejected" && (
        <View style={styles.rejectionNotice}>
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color="#B91C1C"
          />

          <View style={styles.noticeContent}>
            <Text style={styles.rejectionTitle}>
              Listing rejected
            </Text>

            <Text style={styles.rejectionText}>
              {formatRejectReason(
                item.reject_reason
              )}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

/* ---------- MY LISTINGS SCREEN ---------- */

export default function MyListings() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { user } = useAuth();
  const userId = user?.id;

  /* ---------- LISTING STATE ---------- */

  const [listings, setListings] =
    useState<ListingOwner[]>([]);

  const [loadedUserId, setLoadedUserId] =
    useState<string | null>(null);

  const [filter, setFilter] =
    useState<Filter>("all");

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  /* ---------- MARK AS SOLD STATE ---------- */

  const [sellingId, setSellingId] =
    useState<string | null>(null);

  const saleLock = useRef(false);

  const focusVersion = useRef(0);

  const focused = useRef(false);

  const latestLoad =
    useRef<(() => Promise<void>) | null>(
      null
    );

  const requestRef =
    useRef<AbortController | null>(null);

  /* ---------- FETCH MY LISTINGS ---------- */

  const loadListings = useCallback(
    async (isRefresh = false) => {
      if (!userId || saleLock.current) {
        return;
      }

      requestRef.current?.abort();

      const controller =
        new AbortController();

      requestRef.current = controller;

      setLoading(!isRefresh);
      setRefreshing(isRefresh);
      setError(null);

      let timeoutId:
        | ReturnType<typeof setTimeout>
        | undefined;

      try {
        const timeout = new Promise<never>(
          (_, reject) => {
            timeoutId = setTimeout(() => {
              reject(
                new Error(
                  "The request timed out. Please try again."
                )
              );

              controller.abort();
            }, 20_000);
          }
        );

        const result = await Promise.race([
          getMyListings(controller.signal),
          timeout,
        ]);

        if (!Array.isArray(result)) {
          throw new Error(
            "Invalid response from the listing service."
          );
        }

        if (
          requestRef.current === controller &&
          !controller.signal.aborted
        ) {
          setListings(result);
          setLoadedUserId(userId);
        }
      } catch (requestError) {
        if (
          requestRef.current === controller
        ) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to load your listings."
          );
        }
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }

        if (
          requestRef.current === controller
        ) {
          setLoading(false);
          setRefreshing(false);

          requestRef.current = null;
        }
      }
    },
    [userId]
  );

  /* ---------- REFRESH ON SCREEN FOCUS ---------- */

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      focusVersion.current += 1;
      focused.current = true;

      latestLoad.current =
        () => loadListings(true);

      void (async () => {
        await Promise.resolve();

        if (!cancelled) {
          await loadListings();
        }
      })();

      return () => {
        cancelled = true;

        focusVersion.current += 1;
        focused.current = false;
        latestLoad.current = null;

        const controller =
          requestRef.current;

        requestRef.current = null;

        controller?.abort();
      };
    }, [loadListings])
  );

  /* ---------- MARK AS SOLD ---------- */

  const confirmSale = (
    item: ListingOwner
  ) => {
    if (
      !userId ||
      loadedUserId !== userId ||
      saleLock.current ||
      item.status !== "active"
    ) {
      return;
    }

    const version = focusVersion.current;

    Alert.alert(
      "Mark as sold?",
      `Mark "${item.title}" as sold? It will no longer appear in the marketplace. This action cannot be undone in the app.`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Mark as Sold",

          onPress: () => {
            if (
              saleLock.current ||
              focusVersion.current !==
                version ||
              !focused.current
            ) {
              return;
            }

            saleLock.current = true;

            requestRef.current?.abort();
            requestRef.current = null;

            setLoading(false);
            setRefreshing(false);
            setError(null);
            setSellingId(item.id);

            void (async () => {
              try {
                const updated =
                  await markListingAsSold(
                    item.id
                  );

                if (
                  focusVersion.current ===
                  version
                ) {
                  setListings((current) =>
                    current.map((row) =>
                      row.id === updated.id
                        ? updated
                        : row
                    )
                  );

                  Alert.alert(
                    "Listing sold",
                    "Your listing has been marked as sold."
                  );
                }
              } catch (failure) {
                if (
                  focusVersion.current ===
                  version
                ) {
                  Alert.alert(
                    "Unable to confirm sale",
                    failure instanceof Error
                      ? failure.message
                      : "Please refresh and try again."
                  );
                }
              } finally {
                saleLock.current = false;

                setSellingId(null);

                if (focused.current) {
                  await latestLoad.current?.();
                }
              }
            })();
          },
        },
      ],
      {
        cancelable: true,
      }
    );
  };

  /* ---------- FILTERED RESULTS ---------- */

  const ownListings =
    loadedUserId === userId
      ? listings
      : [];

  const activeCount = ownListings.filter(
    (item) => item.status === "active"
  ).length;

  const filteredListings =
    filter === "all"
      ? ownListings
      : ownListings.filter(
          (item) =>
            item.status === filter
        );

  const getCount = (value: Filter) =>
    value === "all"
      ? ownListings.length
      : ownListings.filter(
          (item) =>
            item.status === value
        ).length;

  const saleBusy =
    sellingId !== null || refreshing;

  /* ---------- NAVIGATION ---------- */

  const goBack = () => {
    if (saleLock.current) {
      return;
    }

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/profile");
    }
  };

  /* ---------- SCREEN CONTENT ---------- */

  return (
    <View style={styles.container}>
      {/* ---------- HEADER ---------- */}

      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 16,
          },
        ]}
      >
        <TouchableOpacity
          onPress={goBack}
          disabled={sellingId !== null}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons
            name="chevron-back"
            size={26}
            color={colors.textGreenBg}
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          My Listings
        </Text>

        <TouchableOpacity
          disabled={
            loading ||
            refreshing ||
            sellingId !== null
          }
          onPress={() => {
            void loadListings(true);
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Refresh listings"
        >
          {refreshing ? (
            <ActivityIndicator
              size="small"
              color={colors.textGreenBg}
            />
          ) : (
            <Ionicons
              name="refresh-outline"
              size={24}
              color={colors.textGreenBg}
            />
          )}
        </TouchableOpacity>
      </View>

      {/* ---------- LOADING STATE ---------- */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.stateMessage}>
            Loading your listings...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredListings}
          extraData={saleBusy}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.listContent,
            {
              paddingBottom:
                insets.bottom + 24,
            },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              enabled={sellingId === null}
              onRefresh={() => {
                void loadListings(true);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <>
              {/* ---------- SUMMARY CARDS ---------- */}

              <View style={styles.summaryRow}>
                <View style={styles.summaryCard}>
                  <Ionicons
                    name="pricetags-outline"
                    size={22}
                    color={colors.primary}
                  />

                  <Text
                    style={styles.summaryNumber}
                  >
                    {ownListings.length}
                  </Text>

                  <Text
                    style={styles.summaryLabel}
                  >
                    Total listings
                  </Text>
                </View>

                <View style={styles.summaryCard}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={22}
                    color={colors.primary}
                  />

                  <Text
                    style={[
                      styles.summaryNumber,
                      {
                        color: colors.primary,
                      },
                    ]}
                  >
                    {activeCount}
                  </Text>

                  <Text
                    style={styles.summaryLabel}
                  >
                    Active listings
                  </Text>
                </View>
              </View>

              {/* ---------- STATUS FILTERS ---------- */}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                style={styles.filters}
                contentContainerStyle={
                  styles.filterContent
                }
              >
                {FILTERS.map((option) => {
                  const selected =
                    filter === option.value;

                  return (
                    <TouchableOpacity
                      key={option.value}
                      onPress={() =>
                        setFilter(option.value)
                      }
                      accessibilityRole="button"
                      accessibilityState={{
                        selected,
                      }}
                      style={[
                        styles.filterChip,
                        selected &&
                          styles.selectedFilter,
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterLabel,
                          selected &&
                            styles.selectedFilterLabel,
                        ]}
                      >
                        {option.label} (
                        {getCount(option.value)})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* ---------- ERROR STATE ---------- */}

              {error && (
                <View style={styles.errorBox}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={26}
                    color={colors.error}
                  />

                  <Text style={styles.emptyTitle}>
                    Unable to load listings
                  </Text>

                  <Text
                    style={styles.stateMessage}
                  >
                    {error}
                  </Text>

                  <TouchableOpacity
                    style={styles.primaryButton}
                    disabled={saleBusy}
                    onPress={() => {
                      void loadListings(true);
                    }}
                  >
                    <Text
                      style={styles.buttonText}
                    >
                      Try Again
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          }
          renderItem={({ item }) => (
            <ListingCard
              item={item}
              selling={sellingId === item.id}
              saleBusy={saleBusy}
              onSell={() => confirmSale(item)}
              onPress={() => {
                if (
                  item.status !== "active" ||
                  saleLock.current
                ) {
                  return;
                }

                router.push({
                  pathname: "/item",
                  params: {
                    id: item.id,
                  },
                });
              }}
            />
          )}
          ListEmptyComponent={
            !error ? (
              <View style={styles.emptyState}>
                <Ionicons
                  name="pricetags-outline"
                  size={56}
                  color={colors.textMuted}
                />

                <Text style={styles.emptyTitle}>
                  {filter === "all"
                    ? "No listings yet"
                    : "No matching listings"}
                </Text>

                <Text
                  style={styles.stateMessage}
                >
                  {filter === "all"
                    ? "Your listed products and their moderation statuses will appear here."
                    : "You have no listings with this status."}
                </Text>

                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    sellingId !== null &&
                      styles.disabledButton,
                  ]}
                  disabled={sellingId !== null}
                  onPress={() => {
                    if (filter === "all") {
                      router.replace(
                        "/(tabs)/sell"
                      );
                    } else {
                      setFilter("all");
                    }
                  }}
                >
                  <Text
                    style={styles.buttonText}
                  >
                    {filter === "all"
                      ? "Create a Listing"
                      : "View All Listings"}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  header: {
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },

  headerTitle: {
    flex: 1,
    color: colors.textGreenBg,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 1,
  },

  listContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },

  /* ---------- SUMMARY ---------- */

  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },

  summaryCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    gap: 6,
  },

  summaryNumber: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.text,
  },

  summaryLabel: {
    fontSize: 13,
    color: colors.textMuted,
  },

  /* ---------- FILTERS ---------- */

  filters: {
    marginVertical: 18,
  },

  filterContent: {
    alignItems: "center",
    gap: 8,
    paddingRight: 4,
  },

  filterChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: colors.background,
  },

  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },

  selectedFilter: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  selectedFilterLabel: {
    color: colors.textGreenBg,
  },

  /* ---------- LISTING CARD ---------- */

  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    backgroundColor: colors.background,
  },

  cardMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  thumbnail: {
    width: 96,
    height: 110,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },

  thumbnailPlaceholder: {
    width: 96,
    height: 110,
    borderRadius: 10,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  cardInfo: {
    flex: 1,
    gap: 5,
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },

  listingTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.text,
  },

  price: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
  },

  metadata: {
    fontSize: 12,
    color: colors.textMuted,
  },

  date: {
    fontSize: 11,
    color: colors.textMuted,
  },

  /* ---------- MARK AS SOLD ---------- */

  sellButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 12,
    minHeight: 44,
  },

  disabledButton: {
    opacity: 0.55,
  },

  /* ---------- SOLD NOTICE ---------- */

  soldNotice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  /* ---------- REMOVED NOTICE ---------- */

  removedNotice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  removedText: {
    flex: 1,
    color: "#525252",
    fontSize: 12,
    lineHeight: 18,
  },

  /* ---------- PENDING NOTICE ---------- */

  statusNotice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#FFF3CD",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  pendingNotice: {
    flex: 1,
    color: "#8A6A00",
    fontSize: 12,
    lineHeight: 18,
  },

  /* ---------- REVIEW NOTICE ---------- */

  reviewNotice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#DBEAFE",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  reviewText: {
    flex: 1,
    color: "#1D4ED8",
    fontSize: 12,
    lineHeight: 18,
  },

  /* ---------- REJECTION NOTICE ---------- */

  rejectionNotice: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },

  noticeContent: {
    flex: 1,
  },

  rejectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#B91C1C",
    marginBottom: 4,
  },

  rejectionText: {
    fontSize: 12,
    lineHeight: 18,
    color: "#B91C1C",
  },

  /* ---------- LOADING AND EMPTY STATES ---------- */

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },

  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingVertical: 60,
    gap: 12,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },

  stateMessage: {
    fontSize: 13,
    lineHeight: 21,
    color: colors.textMuted,
    textAlign: "center",
  },

  /* ---------- ERROR STATE ---------- */

  errorBox: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 24,
    alignItems: "center",
    marginBottom: 16,
    gap: 12,
  },

  /* ---------- SHARED BUTTON ---------- */

  primaryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
  },

  buttonText: {
    color: colors.textGreenBg,
    fontSize: 14,
    fontWeight: "700",
  },
});