import { useCallback, useRef, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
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
  deleteListing,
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

type ManagementAction = "sold" | "delete";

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

/* ---------- MANAGEMENT PERMISSIONS ---------- */

function canManageListing(item: ListingOwner) {
  return (
    item.status === "active" ||
    item.status === "sold" ||
    item.status === "rejected"
  );
}

/* ---------- REJECTION REASONS ---------- */

function formatRejectReason(reason: string | null) {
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

/* ---------- STATUS BADGE ---------- */

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const config = getStatusConfig(status);

  return (
    <View
      style={[
        styles.statusBadge,
        {
          backgroundColor: config.background,
        },
      ]}
    >
      <Ionicons
        name={config.icon}
        size={13}
        color={config.color}
      />

      <Text
        style={[
          styles.statusText,
          { color: config.color },
        ]}
      >
        {config.label}
      </Text>
    </View>
  );
}

/* ---------- LISTING CARD ---------- */

interface ListingCardProps {
  item: ListingOwner;
  onPress: () => void;
  onMenu: () => void;
  mutationBusy: boolean;
  busy: boolean;
}

function ListingCard({
  item,
  onPress,
  onMenu,
  mutationBusy,
  busy,
}: ListingCardProps) {
  const isActive = item.status === "active";
  const isSold = item.status === "sold";

  const canManage = canManageListing(item);

  const cover =
    isActive || isSold
      ? [...item.images].sort(
          (a, b) => a.position - b.position,
        )[0]?.url
      : undefined;

  return (
    <View style={styles.card}>
      {/* ---------- LISTING INFORMATION ---------- */}

      <TouchableOpacity
        activeOpacity={0.7}
        disabled={!isActive || mutationBusy}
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
          <StatusBadge status={item.status} />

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

      {/* ---------- MANAGEMENT BUTTON ---------- */}

      {canManage && (
        <TouchableOpacity
          style={[
            styles.managementButton,
            mutationBusy && styles.disabledButton,
          ]}
          disabled={mutationBusy}
          onPress={onMenu}
          accessibilityRole="button"
          accessibilityLabel={`Manage ${item.title}`}
          accessibilityState={{
            disabled: mutationBusy,
            busy,
          }}
        >
          {busy ? (
            <>
              <ActivityIndicator
                size="small"
                color={colors.primary}
              />

              <Text style={styles.managementButtonText}>
                Updating listing...
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.managementButtonText}>
                Manage Listing
              </Text>

              <Ionicons
                name="ellipsis-vertical"
                size={20}
                color={colors.primary}
              />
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
              {formatRejectReason(item.reject_reason)}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

/* ---------- MANAGEMENT MENU OPTION ---------- */

interface MenuOptionProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  danger?: boolean;
}

function MenuOption({
  label,
  icon,
  onPress,
  danger = false,
}: MenuOptionProps) {
  const color = danger
    ? "#B91C1C"
    : colors.text;

  return (
    <TouchableOpacity
      style={styles.menuOption}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
    >
      <Ionicons
        name={icon}
        size={23}
        color={color}
      />

      <Text
        style={[
          styles.menuOptionText,
          { color },
        ]}
      >
        {label}
      </Text>

      <Ionicons
        name="chevron-forward"
        size={18}
        color={colors.textMuted}
      />
    </TouchableOpacity>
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

  /* ---------- MANAGEMENT STATE ---------- */

  const [mutationId, setMutationId] =
    useState<string | null>(null);

  const [selectedListingId, setSelectedListingId] =
    useState<string | null>(null);

  const mutationLock = useRef(false);

  const focusVersion = useRef(0);

  const focused = useRef(false);

  const latestLoad =
    useRef<(() => Promise<void>) | null>(
      null,
    );

  const requestRef =
    useRef<AbortController | null>(null);

  /* ---------- FETCH MY LISTINGS ---------- */

  const loadListings = useCallback(
    async (isRefresh = false) => {
      if (!userId || mutationLock.current) {
        return;
      }

      requestRef.current?.abort();

      const controller = new AbortController();

      requestRef.current = controller;

      setSelectedListingId(null);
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
                  "The request timed out. Please try again.",
                ),
              );

              controller.abort();
            }, 20_000);
          },
        );

        const result = await Promise.race([
          getMyListings(controller.signal),
          timeout,
        ]);

        if (!Array.isArray(result)) {
          throw new Error(
            "Invalid response from the listing service.",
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
              : "Unable to load your listings.",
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
    [userId],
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
    }, [loadListings]),
  );

  /* ---------- FILTERED RESULTS ---------- */

  const ownListings =
    userId && loadedUserId === userId
      ? listings
      : [];

  const activeCount = ownListings.filter(
    (item) => item.status === "active",
  ).length;

  const filteredListings =
    filter === "all"
      ? ownListings
      : ownListings.filter(
          (item) => item.status === filter,
        );

  const getCount = (value: Filter) =>
    value === "all"
      ? ownListings.length
      : ownListings.filter(
          (item) => item.status === value,
        ).length;

  const mutationBusy =
    mutationId !== null ||
    refreshing ||
    loading;

  const selectedListing =
    ownListings.find(
      (item) =>
        item.id === selectedListingId &&
        canManageListing(item),
    ) ?? null;

  /* ---------- NAVIGATION ---------- */

  const goBack = () => {
    if (mutationLock.current) {
      return;
    }

    setSelectedListingId(null);

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)/profile");
    }
  };

  const viewListing = (item: ListingOwner) => {
    if (
      item.status !== "active" ||
      mutationLock.current
    ) {
      return;
    }

    setSelectedListingId(null);

    router.push({
      pathname: "/item",
      params: {
        id: item.id,
      },
    });
  };

  const openEditListing = (
    item: ListingOwner,
  ) => {
    if (
      !userId ||
      loadedUserId !== userId ||
      item.status !== "active" ||
      mutationLock.current
    ) {
      return;
    }

    setSelectedListingId(null);

    router.push({
      pathname: "/edit-listing",
      params: {
        id: item.id,
      },
    });
  };

  /* ---------- OPEN MANAGEMENT MENU ---------- */

  const openManagementMenu = (
    item: ListingOwner,
  ) => {
    if (
      !userId ||
      loadedUserId !== userId ||
      mutationLock.current ||
      mutationBusy ||
      !canManageListing(item)
    ) {
      return;
    }

    setSelectedListingId(item.id);
  };

  const closeManagementMenu = () => {
    setSelectedListingId(null);
  };

  /* ---------- LISTING MANAGEMENT ---------- */

  const confirmManagementAction = (
    item: ListingOwner,
    action: ManagementAction,
  ) => {
    const isDelete = action === "delete";

    const allowed = isDelete
      ? canManageListing(item)
      : item.status === "active";

    if (
      !userId ||
      loadedUserId !== userId ||
      mutationLock.current ||
      !allowed ||
      !focused.current
    ) {
      return;
    }

    closeManagementMenu();

    const version = focusVersion.current;

    const alertTitle = isDelete
      ? "Delete listing?"
      : "Mark as sold?";

    const alertMessage = isDelete
      ? `Are you sure you want to delete "${item.title}"? It will be removed from the marketplace and cannot be restored through the app.`
      : `Mark "${item.title}" as sold? It will no longer appear in the marketplace. This action cannot be undone in the app.`;

    Alert.alert(
      alertTitle,
      alertMessage,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: isDelete
            ? "Delete"
            : "Mark as Sold",

          style: isDelete
            ? "destructive"
            : "default",

          onPress: () => {
            if (
              mutationLock.current ||
              focusVersion.current !== version ||
              !focused.current
            ) {
              return;
            }

            mutationLock.current = true;

            requestRef.current?.abort();
            requestRef.current = null;

            setLoading(false);
            setRefreshing(false);
            setError(null);
            setMutationId(item.id);

            void (async () => {
              try {
                if (isDelete) {
                  await deleteListing(item.id);

                  if (
                    focusVersion.current === version
                  ) {
                    setListings((current) =>
                      current.map((row) =>
                        row.id === item.id
                          ? {
                              ...row,
                              status: "removed",
                              images: [],
                            }
                          : row,
                      ),
                    );
                  }
                } else {
                  const updated =
                    await markListingAsSold(item.id);

                  if (
                    focusVersion.current === version
                  ) {
                    setListings((current) =>
                      current.map((row) =>
                        row.id === updated.id
                          ? updated
                          : row,
                      ),
                    );
                  }
                }

                if (
                  focusVersion.current === version
                ) {
                  Alert.alert(
                    isDelete
                      ? "Listing deleted"
                      : "Listing sold",

                    isDelete
                      ? "Your listing has been removed successfully."
                      : "Your listing has been marked as sold.",
                  );
                }
              } catch (failure) {
                if (
                  focusVersion.current === version
                ) {
                  Alert.alert(
                    isDelete
                      ? "Unable to confirm deletion"
                      : "Unable to confirm sale",

                    failure instanceof Error
                      ? failure.message
                      : "Please refresh My Listings and check the listing status.",
                  );
                }
              } finally {
                mutationLock.current = false;

                setMutationId(null);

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
      },
    );
  };

  /* ---------- CONFIRM MARK AS SOLD ---------- */

  const confirmSale = (item: ListingOwner) => {
    confirmManagementAction(item, "sold");
  };

  /* ---------- CONFIRM DELETE ---------- */

  const confirmDelete = (item: ListingOwner) => {
    confirmManagementAction(item, "delete");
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
          disabled={mutationId !== null}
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
          disabled={mutationBusy}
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
              enabled={mutationId === null}
              onRefresh={() => {
                void loadListings(true);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <>
              {/* ---------- SUMMARY ---------- */}

              <View style={styles.summaryRow}>
                <View style={styles.summaryCard}>
                  <Ionicons
                    name="pricetags-outline"
                    size={22}
                    color={colors.primary}
                  />

                  <Text style={styles.summaryNumber}>
                    {ownListings.length}
                  </Text>

                  <Text style={styles.summaryLabel}>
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

                  <Text style={styles.summaryLabel}>
                    Active listings
                  </Text>
                </View>
              </View>

              {/* ---------- STATUS FILTERS ---------- */}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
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
                      style={[
                        styles.filterChip,
                        selected &&
                          styles.selectedFilter,
                      ]}
                      onPress={() =>
                        setFilter(option.value)
                      }
                      accessibilityRole="button"
                      accessibilityState={{
                        selected,
                      }}
                    >
                      <Text
                        style={[
                          styles.filterLabel,
                          selected &&
                            styles.selectedFilterLabel,
                        ]}
                      >
                        {option.label}
                        {" ("}
                        {getCount(option.value)}
                        {")"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* ---------- REQUEST ERROR ---------- */}

              {error && (
                <View style={styles.errorBox}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={36}
                    color="#B91C1C"
                  />

                  <Text style={styles.emptyTitle}>
                    Unable to load listings
                  </Text>

                  <Text style={styles.stateMessage}>
                    {error}
                  </Text>

                  <TouchableOpacity
                    style={[
                      styles.primaryButton,
                      mutationBusy &&
                        styles.disabledButton,
                    ]}
                    disabled={mutationBusy}
                    onPress={() => {
                      void loadListings(true);
                    }}
                  >
                    <Text style={styles.buttonText}>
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
              busy={mutationId === item.id}
              mutationBusy={mutationBusy}
              onMenu={() =>
                openManagementMenu(item)
              }
              onPress={() =>
                viewListing(item)
              }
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

                <Text style={styles.stateMessage}>
                  {filter === "all"
                    ? "Your listed products and their moderation statuses will appear here."
                    : "You have no listings with this status."}
                </Text>

                <TouchableOpacity
                  style={[
                    styles.primaryButton,
                    mutationBusy &&
                      styles.disabledButton,
                  ]}
                  disabled={mutationBusy}
                  onPress={() => {
                    if (filter === "all") {
                      router.replace(
                        "/(tabs)/sell",
                      );
                    } else {
                      setFilter("all");
                    }
                  }}
                >
                  <Text style={styles.buttonText}>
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

      {/* ---------- LISTING MANAGEMENT MODAL ---------- */}

      <Modal
        visible={
          selectedListing !== null &&
          !mutationBusy
        }
        transparent
        animationType="fade"
        onRequestClose={closeManagementMenu}
        statusBarTranslucent
      >
        <View style={styles.modalOverlay}>
          {/* ---------- BACKDROP ---------- */}

          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={closeManagementMenu}
            accessibilityRole="button"
            accessibilityLabel="Close listing menu"
          />

          {selectedListing && (
            <View
              style={styles.managementModal}
              accessibilityViewIsModal
            >
              {/* ---------- MODAL HEADER ---------- */}

              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  Manage Listing
                </Text>

                <TouchableOpacity
                  onPress={closeManagementMenu}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                >
                  <Ionicons
                    name="close"
                    size={25}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>

              {/* ---------- SELECTED LISTING ---------- */}

              <Text
                style={styles.modalSubtitle}
                numberOfLines={2}
              >
                {selectedListing.title}
              </Text>

              <View style={styles.modalBadge}>
                <StatusBadge
                  status={selectedListing.status}
                />
              </View>

              {/* ---------- ACTIVE LISTING ACTIONS ---------- */}

              {selectedListing.status === "active" && (
                <>
                  <MenuOption
                    label="View Listing"
                    icon="eye-outline"
                    onPress={() =>
                      viewListing(selectedListing)
                    }
                  />

                  <MenuOption
                    label="Edit Listing"
                    icon="create-outline"
                    onPress={() =>
                      openEditListing(selectedListing)
                    }
                  />

                  <MenuOption
                    label="Mark as Sold"
                    icon="checkmark-done-outline"
                    onPress={() =>
                      confirmSale(selectedListing)
                    }
                  />
                </>
              )}

              {/* ---------- DELETE LISTING ---------- */}

              {canManageListing(selectedListing) && (
                <MenuOption
                  label="Delete Listing"
                  icon="trash-outline"
                  danger
                  onPress={() =>
                    confirmDelete(selectedListing)
                  }
                />
              )}

              {/* ---------- CANCEL ---------- */}

              <TouchableOpacity
                style={styles.cancelMenuButton}
                onPress={closeManagementMenu}
                accessibilityRole="button"
              >
                <Text style={styles.cancelMenuText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* ---------- HEADER ---------- */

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

  /* ---------- MANAGEMENT BUTTON ---------- */

  managementButton: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  managementButtonText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: colors.primary,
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

  /* ---------- MANAGEMENT MODAL ---------- */

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  managementModal: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 18,
    backgroundColor: colors.background,
    padding: 20,
    elevation: 8,
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.text,
  },

  modalSubtitle: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
    marginBottom: 10,
  },

  modalBadge: {
    marginBottom: 12,
  },

  menuOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 17,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },

  menuOptionText: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
    color: colors.text,
  },

  cancelMenuButton: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 18,
  },

  cancelMenuText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.textMuted,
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