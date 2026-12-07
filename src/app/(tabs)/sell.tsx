
import { useRef, useState } from "react";
import { useRouter } from "expo-router";
import { File } from "expo-file-system";

import {
  Alert,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  KeyboardAvoidingView,
} from "react-native";

import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";

import { colors } from "../../constants/theme";

import type {
  Category,
  Condition,
} from "../../types/listing";

import { useAuth } from "../../hooks/useAuth";
import { authService } from "../../services/auth";
import { createListing } from "../../services/listingService";
import { getVerificationStatus } from "../../services/verificationService";

/* ---------- LISTING CONFIGURATION ---------- */

const CATEGORIES: Exclude<Category, "All">[] = [
  "Uniforms",
  "Books",
  "Supplies",
  "Merch",
  "Electronics",
  "Arts",
  "Essentials",
  "Others",
];

const CONDITIONS: Condition[] = [
  "New",
  "Like New",
  "Good",
  "Fair",
];

const MIN_TITLE = 5;
const MAX_TITLE = 80;

const MAX_PHOTOS = 5;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
];

const MIN_PRICE = 1;
const MAX_PRICE = 1000000;

const MAX_DESCRIPTION_WORDS = 150;
const MAX_DESCRIPTION_CHARS = 1000;

/* ---------- VALIDATION HELPERS ---------- */

const isAllowedImage = (
  asset: ImagePicker.ImagePickerAsset
) => {
  const mime = asset.mimeType?.toLowerCase();

  if (mime) {
    return ALLOWED_IMAGE_TYPES.includes(mime);
  }

  return /\.(jpe?g|png)$/i.test(
    asset.fileName ?? asset.uri
  );
};

const countWords = (text: string) =>
  text.trim() === ""
    ? 0
    : text.trim().split(/\s+/).length;

/* ---------- SELL SCREEN ---------- */

export default function Sell() {
  const router = useRouter();

  const {
    isAuthenticated,
    logout,
  } = useAuth();

  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");

  const [category, setCategory] =
    useState<Exclude<Category, "All"> | "">("");

  const [condition, setCondition] =
    useState<Condition | "">("");

  const [description, setDescription] =
    useState("");

  const [photos, setPhotos] =
    useState<string[]>([]);

  const [posting, setPosting] =
    useState(false);

  const [picking, setPicking] =
    useState(false);

  const submitLock = useRef(false);
  const pickerLock = useRef(false);

  const formDisabled = posting || picking;

  /* ---------- PICK PRODUCT PHOTOS ---------- */

  const pickPhoto = async () => {
    if (
      posting ||
      pickerLock.current ||
      submitLock.current
    ) {
      return;
    }

    const remaining =
      MAX_PHOTOS - photos.length;

    if (remaining <= 0) return;

    pickerLock.current = true;
    setPicking(true);

    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsMultipleSelection: true,
          selectionLimit: remaining,
          quality: 0.7,
        });

      if (result.canceled) return;

      const validUris: string[] = [];
      const errors: string[] = [];

      for (const asset of result.assets) {
        if (!isAllowedImage(asset)) {
          errors.push(
            "Only JPEG and PNG images are allowed."
          );
          continue;
        }

        const file = new File(asset.uri);

        if (!file.exists || file.size <= 0) {
          errors.push(
            "One selected image could not be read."
          );
          continue;
        }

        if (file.size > MAX_IMAGE_SIZE) {
          errors.push(
            "Each image must be 5 MB or smaller."
          );
          continue;
        }

        validUris.push(asset.uri);
      }

      setPhotos((current) =>
        [...new Set([...current, ...validUris])]
          .slice(0, MAX_PHOTOS)
      );

      if (errors.length > 0) {
        Alert.alert(
          "Some photos were skipped",
          [...new Set(errors)].join("\n")
        );
      }
    } catch {
      Alert.alert(
        "Image selection failed",
        "Unable to select images. Please try again."
      );
    } finally {
      pickerLock.current = false;
      setPicking(false);
    }
  };

  /* ---------- REMOVE PHOTO ---------- */

  const removePhoto = (index: number) => {
    if (
      submitLock.current ||
      pickerLock.current
    ) {
      return;
    }

    setPhotos((current) =>
      current.filter((_, i) => i !== index)
    );
  };

  /* ---------- PRICE VALIDATION ---------- */

  const handlePriceChange = (text: string) => {
    if (submitLock.current) return;

    const [whole, ...rest] = text
      .replace(/[^0-9.]/g, "")
      .split(".");

    const cleaned = rest.length
      ? `${whole}.${rest.join("").slice(0, 2)}`
      : whole;

    if (parseFloat(cleaned) > MAX_PRICE) {
      return;
    }

    setPrice(cleaned);
  };

  const formatPrice = () => {
    if (submitLock.current) return;

    const value = parseFloat(price);

    if (Number.isFinite(value)) {
      setPrice(value.toFixed(2));
    }
  };

  /* ---------- DESCRIPTION VALIDATION ---------- */

  const handleDescriptionChange = (
    text: string
  ) => {
    if (submitLock.current) return;

    if (
      countWords(text) >
        MAX_DESCRIPTION_WORDS ||
      text.length > MAX_DESCRIPTION_CHARS
    ) {
      return;
    }

    setDescription(text);
  };

  /* ---------- POST LISTING ---------- */

  const handlePost = async () => {
    if (
      submitLock.current ||
      posting ||
      pickerLock.current
    ) {
      return;
    }

    if (!isAuthenticated) {
      Alert.alert(
        "Login required",
        "Please log in before posting a listing."
      );
      return;
    }

    const normalizedTitle = title
      .trim()
      .replace(/\s+/g, " ");

    const normalizedDescription =
      description.trim();

    /* ---------- REQUIRED FIELDS ---------- */

    if (
      !normalizedTitle ||
      !price ||
      !category ||
      !condition ||
      !normalizedDescription
    ) {
      Alert.alert(
        "Required fields",
        "Please fill in all fields."
      );
      return;
    }

    /* ---------- TITLE VALIDATION ---------- */

    if (
      normalizedTitle.length < MIN_TITLE ||
      normalizedTitle.length > MAX_TITLE
    ) {
      Alert.alert(
        "Invalid title",
        `Title must contain ${MIN_TITLE}–${MAX_TITLE} characters.`
      );
      return;
    }

    /* ---------- PRICE VALIDATION ---------- */

    const value = Number(price);

    if (
      !Number.isFinite(value) ||
      value < MIN_PRICE ||
      value > MAX_PRICE
    ) {
      Alert.alert(
        "Invalid price",
        `Price must be between ₱${MIN_PRICE} and ₱${MAX_PRICE.toLocaleString()}.`
      );
      return;
    }

    /* ---------- PHOTO VALIDATION ---------- */

    if (
      photos.length < 1 ||
      photos.length > MAX_PHOTOS
    ) {
      Alert.alert(
        "Photos required",
        "Please upload between 1 and 5 photos."
      );
      return;
    }

    /* ---------- DESCRIPTION VALIDATION ---------- */

    if (
      countWords(normalizedDescription) >
        MAX_DESCRIPTION_WORDS ||
      normalizedDescription.length >
        MAX_DESCRIPTION_CHARS
    ) {
      Alert.alert(
        "Invalid description",
        "Description must not exceed 150 words or 1,000 characters."
      );
      return;
    }

    /* ---------- LOCK SUBMISSION ---------- */

    submitLock.current = true;
    setPosting(true);

    try {
      /* ---------- CHECK VERIFICATION ---------- */

      const verification =
        await getVerificationStatus();

      if (!verification.id_verified) {
        Alert.alert(
          "Student ID verification required",
          "Please verify your student ID before posting a listing.",
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "Verify Now",
              onPress: () =>
                router.push("/verification"),
            },
          ]
        );

        return;
      }

      /* ---------- REFRESH ACCESS TOKEN ---------- */

      const refreshed =
        await authService.refresh();

      if (!refreshed) {
        await logout();

        Alert.alert(
          "Session expired",
          "Please log in again before posting."
        );

        return;
      }

      /* ---------- SUBMIT TO BACKEND ---------- */

      const listing = await createListing({
        title: normalizedTitle,
        price: value.toFixed(2),
        description: normalizedDescription,
        category,
        condition,
        photos,
      });

      if (!listing?.id) {
        throw new Error(
          "The server returned an unexpected response. Check your listings before trying again."
        );
      }

      /* ---------- RESET FORM ---------- */

      setTitle("");
      setPrice("");
      setCategory("");
      setCondition("");
      setDescription("");
      setPhotos([]);

      /* ---------- MODERATION RESPONSE ---------- */

      switch (listing.status) {
        case "active":
          Alert.alert(
            "Listing published",
            "Your listing is now available in the marketplace."
          );
          break;

        case "rejected":
          Alert.alert(
            "Listing rejected",
            listing.reject_reason ??
              "Your listing did not pass moderation."
          );
          break;

        case "needs_review":
          Alert.alert(
            "Under review",
            "Your listing requires further moderation before publication."
          );
          break;

        case "pending":
          Alert.alert(
            "Listing submitted",
            "Your listing is awaiting moderation and will appear once approved."
          );
          break;

        default:
          Alert.alert(
            "Listing submitted",
            "Your listing has been received."
          );
      }

      if (__DEV__) {
        console.log(
          "LISTING SUBMITTED:",
          listing.id,
          listing.status
        );
      }
    } catch (error: unknown) {
      Alert.alert(
        "Unable to post listing",
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      submitLock.current = false;
      setPosting(false);
    }
  };

  /* ---------- USER INTERFACE ---------- */

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerText}>
          New Listing
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="height"
      >
        <ScrollView
          contentContainerStyle={styles.form}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* ---------- PRODUCT PHOTOS ---------- */}

          <Text style={styles.label}>
            Upload Photos ({photos.length}/{MAX_PHOTOS})
          </Text>

          <View style={styles.photoGrid}>
            {photos.map((uri, i) => (
              <View
                key={uri}
                style={styles.photoCard}
              >
                <Image
                  source={{ uri }}
                  style={styles.photoImage}
                />

                <TouchableOpacity
                  style={styles.removeBadge}
                  onPress={() => removePhoto(i)}
                  disabled={formDisabled}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${i + 1}`}
                >
                  <Ionicons
                    name="close"
                    size={14}
                    color="#fff"
                  />
                </TouchableOpacity>
              </View>
            ))}

            {photos.length < MAX_PHOTOS && (
              <TouchableOpacity
                style={[
                  styles.photoCard,
                  formDisabled && styles.disabled,
                ]}
                onPress={pickPhoto}
                activeOpacity={0.7}
                disabled={formDisabled}
                accessibilityRole="button"
                accessibilityLabel="Add product photos"
              >
                <Ionicons
                  name="camera"
                  size={28}
                  color="#888"
                />

                <View style={styles.addBadge}>
                  <Ionicons
                    name="add"
                    size={18}
                    color="#000"
                  />
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* ---------- TITLE ---------- */}

          <Text style={styles.label}>
            Title
          </Text>

          <TextInput
            style={styles.input}
            placeholder="e.g. NSTP Uniform, size M"
            value={title}
            onChangeText={setTitle}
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
              placeholder="0.00"
              keyboardType="decimal-pad"
              value={price}
              onChangeText={handlePriceChange}
              onBlur={formatPrice}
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
                key={item}
                style={[
                  styles.chip,
                  category === item &&
                    styles.chipActive,
                ]}
                onPress={() =>
                  setCategory(
                    category === item ? "" : item
                  )
                }
                disabled={formDisabled}
                accessibilityRole="button"
                accessibilityState={{
                  selected: category === item,
                  disabled: formDisabled,
                }}
              >
                <Text
                  style={
                    category === item
                      ? styles.chipTextActive
                      : styles.chipText
                  }
                >
                  {item}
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
                key={item}
                style={[
                  styles.chip,
                  condition === item &&
                    styles.chipActive,
                ]}
                onPress={() =>
                  setCondition(
                    condition === item ? "" : item
                  )
                }
                disabled={formDisabled}
                accessibilityRole="button"
                accessibilityState={{
                  selected: condition === item,
                  disabled: formDisabled,
                }}
              >
                <Text
                  style={
                    condition === item
                      ? styles.chipTextActive
                      : styles.chipText
                  }
                >
                  {item}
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
            placeholder="Size, usage, flaws..."
            multiline
            value={description}
            onChangeText={handleDescriptionChange}
            maxLength={MAX_DESCRIPTION_CHARS}
            editable={!formDisabled}
          />

          <Text style={styles.counter}>
            {countWords(description)}/{MAX_DESCRIPTION_WORDS} words
          </Text>

          {/* ---------- POST BUTTON ---------- */}

          <TouchableOpacity
            style={[
              styles.postButton,
              formDisabled && styles.disabled,
            ]}
            onPress={handlePost}
            disabled={formDisabled}
            accessibilityRole="button"
            accessibilityState={{
              disabled: formDisabled,
              busy: posting,
            }}
          >
            <Text style={styles.postButtonText}>
              {posting
                ? "Posting..."
                : "Post Listing"}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/* ---------- STYLES ---------- */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },

  header: {
    backgroundColor: colors.primary,
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },

  headerText: {
    color: colors.textGreenBg,
    fontSize: 18,
    fontWeight: "bold",
  },

  form: {
    padding: 16,
    paddingBottom: 140,
  },

  label: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 14,
    marginBottom: 6,
    color: colors.text,
  },

  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  photoCard: {
    width: 100,
    height: 100,
    backgroundColor: "#F3F3F3",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  photoImage: {
    width: "100%",
    height: "100%",
  },

  addBadge: {
    position: "absolute",
    bottom: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },

  removeBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },

  input: {
    borderWidth: 1,
    borderColor: "#DDD",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
  },

  textArea: {
    height: 110,
    textAlignVertical: "top",
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DDD",
  },

  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  chipText: {
    color: "#333",
  },

  chipTextActive: {
    color: "#fff",
  },

  postButton: {
    backgroundColor: colors.primary,
    padding: 14,
    borderRadius: 25,
    alignItems: "center",
    marginTop: 24,
  },

  postButtonText: {
    color: "#fff",
    fontWeight: "bold",
  },

  priceBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#DDD",
    borderRadius: 8,
    paddingHorizontal: 10,
  },

  pesoSign: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginRight: 6,
  },

  priceInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
  },

  counter: {
    fontSize: 11,
    color: "#888",
    textAlign: "right",
    marginTop: 4,
  },

  disabled: {
    opacity: 0.6,
  },
});
