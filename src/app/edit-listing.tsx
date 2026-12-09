import { useEffect, useRef, useState } from "react";

import {
  useLocalSearchParams,
  useRouter,
} from "expo-router";

import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { colors } from "../constants/theme";

import {
  editListing,
  getMyListings,
  ListingAPIError,
} from "../services/listingService";

import type {
  APICondition,
  ListingOwner,
} from "../types/listingApi";

/* ---------- CONFIGURATION ---------- */

const CATEGORIES = [
  { label: "Uniforms", value: "uniforms" },
  { label: "Books", value: "books" },
  { label: "Supplies", value: "supplies" },
  { label: "Merch", value: "merch" },
  { label: "Electronics", value: "electronics" },
  { label: "Arts", value: "arts" },
  { label: "Essentials", value: "essentials" },
  { label: "Others", value: "others" },
];

const CONDITIONS: {
  label: string;
  value: APICondition;
}[] = [
  { label: "New", value: "new" },
  { label: "Like New", value: "like_new" },
  { label: "Good", value: "good" },
  { label: "Fair", value: "fair" },
];

const MIN_TITLE = 5;
const MAX_TITLE = 80;

const MIN_PRICE = 1;
const MAX_PRICE = 1000000;

const MAX_DESCRIPTION_WORDS = 150;
const MAX_DESCRIPTION_CHARS = 1000;

const countWords = (text: string) =>
  text.trim() === ""
    ? 0
    : text.trim().split(/\s+/).length;

/* ---------- EDIT LISTING SCREEN ---------- */

export default function EditListing() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    id: string;
  }>();

  const id = params.id;

  const [listing, setListing] =
    useState<ListingOwner | null>(null);

  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");

  const [condition, setCondition] =
    useState<APICondition | "">("");

  const [description, setDescription] =
    useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  const submitLock = useRef(false);
  const mounted = useRef(true);

  /* ---------- LIFECYCLE ---------- */

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  /* ---------- LOAD EXISTING LISTING ---------- */

  useEffect(() => {
    const controller = new AbortController();

    const loadListing = async () => {
      setLoading(true);
      setError(null);
      setListing(null);

      try {
        if (!id || typeof id !== "string") {
          throw new Error("Invalid listing ID.");
        }

        const listings = await getMyListings(
          controller.signal,
        );

        if (controller.signal.aborted) {
          return;
        }

        const existing = listings.find(
          (item) => item.id === id,
        );

        if (!existing) {
          throw new Error(
            "This listing could not be found.",
          );
        }

        if (existing.status !== "active") {
          throw new Error(
            "Only active listings can be edited.",
          );
        }

        setListing(existing);

        setTitle(existing.title);
        setPrice(Number(existing.price).toFixed(2));
        setCategory(existing.category);
        setCondition(existing.condition);
        setDescription(existing.description ?? "");
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load this listing.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadListing();

    return () => {
      controller.abort();
    };
  }, [id, reloadKey]);

  /* ---------- FORM STATE ---------- */

  const normalizedTitle = title
    .trim()
    .replace(/\s+/g, " ");

  const normalizedDescription =
    description.trim();

  const hasChanges =
    listing !== null &&
    (
      normalizedTitle !== listing.title ||
      Number(price) !== Number(listing.price) ||
      category !== listing.category ||
      condition !== listing.condition ||
      normalizedDescription !==
        (listing.description ?? "")
    );

  const formDisabled = loading || saving;

  /* ---------- PRICE INPUT ---------- */

  const handlePriceChange = (text: string) => {
    if (submitLock.current) return;

    const [whole, ...rest] = text
      .replace(/[^0-9.]/g, "")
      .split(".");

    const cleaned = rest.length
      ? `${whole}.${rest.join("").slice(0, 2)}`
      : whole;

    if (Number(cleaned) > MAX_PRICE) {
      return;
    }

    setPrice(cleaned);
  };

  const handlePriceBlur = () => {
    if (submitLock.current) return;

    if (
      price.trim() !== "" &&
      Number.isFinite(Number(price))
    ) {
      setPrice(Number(price).toFixed(2));
    }
  };

  /* ---------- DESCRIPTION INPUT ---------- */

  const handleDescriptionChange = (
    text: string,
  ) => {
    if (submitLock.current) return;

    if (
      countWords(text) > MAX_DESCRIPTION_WORDS ||
      text.length > MAX_DESCRIPTION_CHARS
    ) {
      return;
    }

    setDescription(text);
  };

  /* ---------- BACK NAVIGATION ---------- */

  const handleBack = () => {
    if (submitLock.current) return;

    if (!hasChanges) {
      router.back();
      return;
    }

    Alert.alert(
      "Discard changes?",
      "Your unsaved changes will be lost.",
      [
        {
          text: "Keep Editing",
          style: "cancel",
        },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => router.back(),
        },
      ],
    );
  };

  /* ---------- SAVE CHANGES ---------- */

  const handleSave = async () => {
    if (
      submitLock.current ||
      !listing ||
      !hasChanges
    ) {
      return;
    }

    if (
      !normalizedTitle ||
      !price.trim() ||
      !category ||
      !condition ||
      !normalizedDescription
    ) {
      Alert.alert(
        "Required fields",
        "Please fill in all fields.",
      );

      return;
    }

    if (
      normalizedTitle.length < MIN_TITLE ||
      normalizedTitle.length > MAX_TITLE
    ) {
      Alert.alert(
        "Invalid title",
        "Title must contain 5–80 characters.",
      );

      return;
    }

    const value = Number(price);

    if (
      !Number.isFinite(value) ||
      value < MIN_PRICE ||
      value > MAX_PRICE
    ) {
      Alert.alert(
        "Invalid price",
        "Price must be between ₱1 and ₱1,000,000.",
      );

      return;
    }

    if (
      countWords(normalizedDescription) >
        MAX_DESCRIPTION_WORDS ||
      normalizedDescription.length >
        MAX_DESCRIPTION_CHARS
    ) {
      Alert.alert(
        "Invalid description",
        "Description must not exceed 150 words or 1,000 characters.",
      );

      return;
    }

    submitLock.current = true;
    setSaving(true);

    const input = {
      title: normalizedTitle,
      description: normalizedDescription,
      price: value.toFixed(2),
      category,
      condition,
    };

    try {
      const updated = await editListing(
        listing.id,
        input,
      );

      if (!mounted.current) return;

      setListing(updated);

      setTitle(updated.title);
      setPrice(Number(updated.price).toFixed(2));
      setCategory(updated.category);
      setCondition(updated.condition);
      setDescription(updated.description ?? "");

      Alert.alert(
        "Listing updated",
        "Your changes have been saved successfully.",
        [
          {
            text: "OK",
            onPress: () => {
              if (mounted.current) {
                router.back();
              }
            },
          },
        ],
        {
          cancelable: false,
        },
      );
    } catch (err) {
      if (!mounted.current) return;

      const status =
        err instanceof ListingAPIError
          ? err.status
          : 0;

      const message =
        err instanceof Error
          ? err.message
          : "Unable to update your listing.";

      if (
        status === 404 ||
        status === 409
      ) {
        Alert.alert(
          "Listing unavailable",
          message,
          [
            {
              text: "OK",
              onPress: () => router.back(),
            },
          ],
        );

        return;
      }

      if (status === 0 || status >= 500) {
        Alert.alert(
          "Unable to confirm changes",
          `${message}\n\nRefresh My Listings before trying again.`,
          [
            {
              text: "Back to My Listings",
              onPress: () => router.back(),
            },
          ],
          {
            cancelable: false,
          },
        );

        return;
      }

      Alert.alert(
        "Unable to update listing",
        message,
      );
    } finally {
      submitLock.current = false;

      if (mounted.current) {
        setSaving(false);
      }
    }
  };

  /* ---------- SCREEN ---------- */

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "bottom"]}
    >
      {/* ---------- HEADER ---------- */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBack}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons
            name="arrow-back"
            size={25}
            color={colors.textGreenBg}
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          Edit Listing
        </Text>

        <View style={styles.headerSpacer} />
      </View>

      {/* ---------- LOADING ---------- */}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.message}>
            Loading listing...
          </Text>
        </View>
      ) : error || !listing ? (
        /* ---------- ERROR ---------- */

        <View style={styles.center}>
          <Ionicons
            name="alert-circle-outline"
            size={48}
            color={colors.textMuted}
          />

          <Text style={styles.errorTitle}>
            Unable to load listing
          </Text>

          <Text style={styles.message}>
            {error ?? "Listing not found."}
          </Text>

          <TouchableOpacity
            style={styles.retryButton}
            onPress={() =>
              setReloadKey((current) => current + 1)
            }
          >
            <Text style={styles.buttonText}>
              Try Again
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* ---------- EDIT FORM ---------- */

        <KeyboardAvoidingView
          style={styles.content}
          behavior={
            Platform.OS === "ios"
              ? "padding"
              : undefined
          }
        >
          <ScrollView
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* ---------- PHOTOS ---------- */}

            <Text style={styles.label}>
              Listing Photos
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photoRow}
            >
              {[...listing.images]
                .sort(
                  (a, b) =>
                    a.position - b.position,
                )
                .map((image) => (
                  <Image
                    key={`${image.position}-${image.url}`}
                    source={{ uri: image.url }}
                    style={styles.photo}
                    resizeMode="cover"
                  />
                ))}

              {listing.images.length === 0 && (
                <View style={styles.photoPlaceholder}>
                  <Ionicons
                    name="image-outline"
                    size={35}
                    color={colors.textMuted}
                  />
                </View>
              )}
            </ScrollView>

            <View style={styles.infoBox}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={colors.primary}
              />

              <Text style={styles.infoText}>
                Your existing photos will be
                preserved. Photo replacement is
                currently unavailable when editing.
              </Text>
            </View>

            {/* ---------- TITLE ---------- */}

            <Text style={styles.label}>
              Item Title
            </Text>

            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="Enter item title"
              placeholderTextColor={
                colors.textMuted
              }
              maxLength={MAX_TITLE}
              editable={!formDisabled}
            />

            <Text style={styles.counter}>
              {title.length}/{MAX_TITLE}
            </Text>

            {/* ---------- PRICE ---------- */}

            <Text style={styles.label}>
              Price
            </Text>

            <View style={styles.priceBox}>
              <Text style={styles.pesoSign}>
                ₱
              </Text>

              <TextInput
                style={styles.priceInput}
                value={price}
                onChangeText={handlePriceChange}
                onBlur={handlePriceBlur}
                placeholder="0.00"
                placeholderTextColor={
                  colors.textMuted
                }
                keyboardType="decimal-pad"
                editable={!formDisabled}
              />
            </View>

            {/* ---------- CATEGORY ---------- */}

            <Text style={styles.label}>
              Category
            </Text>

            <View style={styles.chipRow}>
              {CATEGORIES.map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={[
                    styles.chip,
                    category === item.value &&
                      styles.chipActive,
                  ]}
                  onPress={() =>
                    setCategory(item.value)
                  }
                  disabled={formDisabled}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected:
                      category === item.value,
                    disabled: formDisabled,
                  }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      category === item.value &&
                        styles.chipTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* ---------- CONDITION ---------- */}

            <Text style={styles.label}>
              Condition
            </Text>

            <View style={styles.chipRow}>
              {CONDITIONS.map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={[
                    styles.chip,
                    condition === item.value &&
                      styles.chipActive,
                  ]}
                  onPress={() =>
                    setCondition(item.value)
                  }
                  disabled={formDisabled}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected:
                      condition === item.value,
                    disabled: formDisabled,
                  }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      condition === item.value &&
                        styles.chipTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* ---------- DESCRIPTION ---------- */}

            <Text style={styles.label}>
              Description
            </Text>

            <TextInput
              style={[
                styles.input,
                styles.textArea,
              ]}
              value={description}
              onChangeText={
                handleDescriptionChange
              }
              placeholder="Size, usage, flaws..."
              placeholderTextColor={
                colors.textMuted
              }
              multiline
              maxLength={MAX_DESCRIPTION_CHARS}
              editable={!formDisabled}
              textAlignVertical="top"
            />

            <Text style={styles.counter}>
              {countWords(description)}/
              {MAX_DESCRIPTION_WORDS} words
            </Text>

            {/* ---------- SAVE BUTTON ---------- */}

            <TouchableOpacity
              style={[
                styles.saveButton,
                (
                  formDisabled ||
                  !hasChanges
                ) && styles.disabled,
              ]}
              onPress={handleSave}
              disabled={
                formDisabled ||
                !hasChanges
              }
              accessibilityRole="button"
              accessibilityState={{
                disabled:
                  formDisabled ||
                  !hasChanges,
                busy: saving,
              }}
            >
              {saving ? (
                <ActivityIndicator
                  color={colors.textGreenBg}
                  size="small"
                />
              ) : (
                <Ionicons
                  name="checkmark-circle-outline"
                  size={21}
                  color={colors.textGreenBg}
                />
              )}

              <Text style={styles.buttonText}>
                {saving
                  ? "Saving Changes..."
                  : "Save Changes"}
              </Text>
            </TouchableOpacity>

            {!hasChanges && (
              <Text style={styles.noChanges}>
                Make changes to enable saving.
              </Text>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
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
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  backButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    color: colors.textGreenBg,
    fontSize: 21,
    fontWeight: "700",
  },

  headerSpacer: {
    width: 36,
  },

  content: {
    flex: 1,
  },

  form: {
    padding: 20,
    paddingBottom: 36,
  },

  label: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: 18,
  },

  photoRow: {
    flexDirection: "row",
    gap: 12,
    paddingBottom: 4,
  },

  photo: {
    width: 110,
    height: 110,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },

  photoPlaceholder: {
    width: 110,
    height: 110,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },

  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "#E8F5EC",
    padding: 12,
    borderRadius: 10,
    marginTop: 12,
  },

  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.primary,
    lineHeight: 18,
  },

  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },

  counter: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: "right",
    marginTop: 6,
  },

  priceBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingHorizontal: 14,
  },

  pesoSign: {
    fontSize: 19,
    fontWeight: "700",
    color: colors.primary,
    marginRight: 10,
  },

  priceInput: {
    flex: 1,
    fontSize: 15,
    color: colors.text,
    paddingVertical: 13,
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.surface,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },

  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  chipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "500",
  },

  chipTextActive: {
    color: colors.textGreenBg,
    fontWeight: "700",
  },

  textArea: {
    minHeight: 125,
    textAlignVertical: "top",
  },

  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    marginTop: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  buttonText: {
    color: colors.textGreenBg,
    fontWeight: "700",
    fontSize: 15,
  },

  disabled: {
    opacity: 0.5,
  },

  noChanges: {
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 9,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 14,
  },

  message: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
  },

  errorTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },

  retryButton: {
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
});