import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";

import {
  router,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";

import { colors } from "../../constants/theme";

import type { Category } from "@/types/listing";
import type { ListingSummary } from "@/types/listingApi";

import ListedItem from "@/components/Listing";

import {
  getListings,
  formatCategory,
  formatCondition,
} from "@/services/listingService";

/* ---------- Categories ---------- */

const CATEGORIES: Category[] = [
  "All",
  "Uniforms",
  "Books",
  "Supplies",
  "Merch",
  "Electronics",
  "Arts",
  "Essentials",
  "Others",
];

/* ---------- Request Types ---------- */

type RequestMode =
  | "initial"
  | "refresh"
  | "more";

interface PageRequest {
  cursor: string | null;
  mode: RequestMode;
  sequence: number;
}

/* ---------- Home Screen ---------- */

export default function HomeScreen() {
  const { search: searchParam } =
    useLocalSearchParams<{
      search?: string;
    }>();

  const [search, setSearch] = useState(
    typeof searchParam === "string"
      ? searchParam
      : ""
  );

  const [category, setCategory] =
    useState<Category>("All");

  const [
    previousSearchParam,
    setPreviousSearchParam,
  ] = useState(searchParam);

  /* ---------- API State ---------- */

  const [items, setItems] = useState<
    ListingSummary[]
  >([]);

  const [nextCursor, setNextCursor] =
    useState<string | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [request, setRequest] =
    useState<PageRequest>({
      cursor: null,
      mode: "initial",
      sequence: 0,
    });

  const hasFocused = useRef(false);

  const requestController =
    useRef<AbortController | null>(null);

  /* ---------- Receive Search ---------- */

  if (searchParam !== previousSearchParam) {
    setPreviousSearchParam(searchParam);

    if (typeof searchParam === "string") {
      setSearch(searchParam);
      setCategory("All");
    }
  }

  /* ---------- Refresh on Screen Focus ---------- */

  useFocusEffect(
    useCallback(() => {
      if (!hasFocused.current) {
        hasFocused.current = true;
        return;
      }

      let cancelled = false;

      void Promise.resolve().then(() => {
        if (cancelled) {
          return;
        }

        // Cancel any previous listing request.

        requestController.current?.abort();

        // Clear stale listings so sold products
        // are not displayed while refreshing.

        setItems([]);
        setNextCursor(null);
        setLoading(true);
        setError(null);

        // Reload from the first page.

        setRequest((current) => ({
          cursor: null,
          mode: "refresh",
          sequence: current.sequence + 1,
        }));
      });

      return () => {
        cancelled = true;
      };
    }, [])
  );

  /* ---------- Fetch Listings ---------- */

  useEffect(() => {
    const controller =
      new AbortController();

    requestController.current = controller;

    async function loadListings() {
      let timeoutId:
        | ReturnType<typeof setTimeout>
        | undefined;

      let timedOut = false;

      try {
        const timeout = new Promise<never>(
          (_, reject) => {
            timeoutId = setTimeout(() => {
              timedOut = true;

              reject(
                new Error(
                  "The listing request timed out. Please try again."
                )
              );

              controller.abort();
            }, 20_000);
          }
        );

        const result = await Promise.race([
          getListings(
            request.cursor,
            controller.signal
          ),
          timeout,
        ]);

        if (
          controller.signal.aborted ||
          requestController.current !==
            controller
        ) {
          return;
        }

        if (
          !result ||
          !Array.isArray(result.items)
        ) {
          throw new Error(
            "Invalid response from the listing service."
          );
        }

        setItems((current) => {
          if (request.mode !== "more") {
            return result.items;
          }

          const merged = new Map(
            current.map((item) => [
              item.id,
              item,
            ])
          );

          for (const item of result.items) {
            merged.set(item.id, item);
          }

          return Array.from(
            merged.values()
          );
        });

        setNextCursor(result.next_cursor);
        setError(null);
      } catch (err) {
        if (
          requestController.current !==
          controller
        ) {
          return;
        }

        if (
          controller.signal.aborted &&
          !timedOut
        ) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load listings."
        );
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }

        if (
          requestController.current ===
            controller &&
          (!controller.signal.aborted ||
            timedOut)
        ) {
          setLoading(false);
          requestController.current = null;
        }
      }
    }

    void loadListings();

    return () => {
      if (
        requestController.current ===
        controller
      ) {
        requestController.current = null;
      }

      controller.abort();
    };
  }, [request]);

  /* ---------- Load / Refresh / Retry ---------- */

  const requestPage = (
    mode: RequestMode,
    cursor: string | null = null
  ) => {
    if (loading) {
      return;
    }

    setLoading(true);
    setError(null);

    setRequest((current) => ({
      cursor,
      mode,
      sequence: current.sequence + 1,
    }));
  };

  const refreshListings = () => {
    requestPage("refresh");
  };

  const loadMore = () => {
    if (!nextCursor || loading) {
      return;
    }

    requestPage("more", nextCursor);
  };

  const retry = () => {
    requestPage(
      request.mode,
      request.cursor
    );
  };

  /* ---------- Navigation ---------- */

  const navigateToItem = (
    item: ListingSummary
  ) => {
    router.push({
      pathname: "/item",
      params: {
        id: item.id,
      },
    });
  };

  /* ---------- Dynamic Filtering ---------- */

  const listings = useMemo(() => {
    const query = search
      .trim()
      .toLowerCase();

    return items.filter((item) => {
      const matchesCategory =
        category === "All" ||
        item.category.toLowerCase() ===
          category.toLowerCase();

      const matchesSearch =
        item.title
          .toLowerCase()
          .includes(query) ||
        formatCategory(item.category)
          .toLowerCase()
          .includes(query);

      return (
        matchesCategory &&
        matchesSearch
      );
    });
  }, [items, search, category]);

  /* ---------- Loading / Empty State ---------- */

  const renderEmpty = () => {
    if (loading && items.length === 0) {
      return (
        <View style={styles.stateContainer}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.stateText}>
            Loading listings...
          </Text>
        </View>
      );
    }

    if (error && items.length === 0) {
      return (
        <View style={styles.stateContainer}>
          <Ionicons
            name="alert-circle-outline"
            size={44}
            color={colors.textMuted}
          />

          <Text style={styles.stateTitle}>
            Unable to load listings
          </Text>

          <Text style={styles.stateText}>
            {error}
          </Text>

          <Pressable
            style={styles.retryButton}
            onPress={retry}
          >
            <Text style={styles.retryText}>
              Try Again
            </Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.stateContainer}>
        <Ionicons
          name="search-outline"
          size={40}
          color={colors.textMuted}
        />

        <Text style={styles.stateTitle}>
          No listings found.
        </Text>

        <Text style={styles.stateText}>
          {nextCursor
            ? "Load more listings to find additional products."
            : "Try another search or category."}
        </Text>
      </View>
    );
  };

  /* ---------- Pagination Footer ---------- */

  const renderFooter = () => {
    if (
      loading &&
      request.mode === "more"
    ) {
      return (
        <ActivityIndicator
          style={styles.footer}
          color={colors.primary}
        />
      );
    }

    if (error && items.length > 0) {
      return (
        <View style={styles.footer}>
          <Text style={styles.stateText}>
            {error}
          </Text>

          <Pressable
            onPress={retry}
            style={styles.retryButton}
          >
            <Text style={styles.retryText}>
              Retry
            </Text>
          </Pressable>
        </View>
      );
    }

    if (nextCursor) {
      return (
        <View style={styles.footer}>
          <Pressable
            onPress={loadMore}
            disabled={loading}
            style={styles.loadMoreButton}
          >
            <Text style={styles.loadMoreText}>
              Load More
            </Text>
          </Pressable>
        </View>
      );
    }

    return null;
  };

  /* ---------- UI ---------- */

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* ---------- Header ---------- */}

      <SafeAreaView
        edges={["top"]}
        style={styles.header}
      >
        <Text style={styles.headerTitle}>
          Colegio De Marketplace
        </Text>

        <View style={styles.searchBar}>
          <Ionicons
            name="search-outline"
            size={20}
            color={colors.text}
          />

          <TextInput
            style={styles.searchInput}
            placeholder="Search NSTP Uniform..."
            placeholderTextColor={
              colors.textMuted
            }
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
        </View>
      </SafeAreaView>

      {/* ---------- Category Filters ---------- */}

      <View style={styles.categorySection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={
            false
          }
          style={styles.categoryScroller}
          contentContainerStyle={
            styles.chipRow
          }
        >
          {CATEGORIES.map((item) => {
            const active =
              item === category;

            return (
              <Pressable
                key={item}
                onPress={() =>
                  setCategory(item)
                }
                accessibilityRole="button"
                accessibilityState={{
                  selected: active,
                }}
                style={[
                  styles.chip,
                  active &&
                    styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    active &&
                      styles.chipTextActive,
                  ]}
                >
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* ---------- Listings Grid ---------- */}

      <FlatList
        style={styles.listViewport}
        data={listings}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshing={
          loading &&
          request.mode === "refresh"
        }
        onRefresh={refreshListings}
        onEndReached={() => {
          if (
            !error &&
            listings.length > 0
          ) {
            loadMore();
          }
        }}
        onEndReachedThreshold={0.5}
        renderItem={({ item }) => (
          <View style={styles.gridItem}>
            <ListedItem
              listing={{
                id: item.id,
                title: item.title,
                price: Number(item.price),
                condition: formatCondition(
                  item.condition
                ),
                category: formatCategory(
                  item.category
                ),
              }}
              coverUrl={item.cover_url}
              onClick={() =>
                navigateToItem(item)
              }
            />
          </View>
        )}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={renderFooter}
      />
    </View>
  );
}

/* ---------- Styles ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },

  /* ---------- Header ---------- */

  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingBottom: 18,
    alignItems: "center",
  },

  headerTitle: {
    color: colors.textGreenBg,
    fontSize: 18,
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

  /* ---------- Category Filters ---------- */

  categorySection: {
    flexShrink: 0,
    minHeight: 48,
    backgroundColor: colors.background,
  },

  categoryScroller: {
    flexGrow: 0,
    flexShrink: 0,
  },

  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },

  chip: {
    minHeight: 32,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },

  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  chipText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.text,
  },

  chipTextActive: {
    color: colors.textGreenBg,
  },

  /* ---------- Listings Grid ---------- */

  listViewport: {
    flex: 1,
    minHeight: 0,
  },

  list: {
    paddingHorizontal: 12,
    paddingBottom: 24,
  },

  row: {
    gap: 12,
    marginBottom: 12,
  },

  gridItem: {
    flex: 1,
    maxWidth: "49%",
  },

  /* ---------- Loading / Error States ---------- */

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
    marginTop: 8,
  },

  retryText: {
    color: colors.textGreenBg,
    fontSize: 13,
    fontWeight: "600",
  },

  /* ---------- Pagination Footer ---------- */

  footer: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
  },

  loadMoreButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 20,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },

  loadMoreText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "600",
  },
});