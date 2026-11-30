// A full-width two-way selector ("Feed | Groups" on the community home, "Conversations |
// Groups" on the Messages page), each side with an optional unread count. One accent pill
// slides under the selected side, and every label and count takes its colors from the
// pill's distance to it, so switching sides is one motion (instant with Reduce Motion).
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useCommunityTheme, useT, useThemedStyles } from "../ThemeProvider";
import type { CommunityTheme } from "../theme";
import { haptic } from "./PressableScale";

// 34pt tall: the hit slop takes the target to 44pt.
const SEGMENT_HEIGHT = 34;
const COUNT_SIZE = 18;
const SEGMENTS_PADDING = 0.75;
const SLIDE = { duration: 260, easing: Easing.out(Easing.cubic) };

export function SegmentedTabs<K extends string>({
  items,
  selected,
  onSelect,
  style,
}: {
  items: { key: K; label: string; count: number }[];
  selected: K;
  onSelect(key: K): void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useT();
  const theme = useCommunityTheme();
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReducedMotion();
  const index = Math.max(
    0,
    items.findIndex((item) => item.key === selected),
  );
  // The pill's position, in segments (0 = the first side); its width comes from the track's.
  const position = useSharedValue(index);
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    position.value = reduceMotion ? index : withTiming(index, SLIDE);
  }, [index, position, reduceMotion]);

  const inset = theme.spacing(SEGMENTS_PADDING);
  const segmentWidth = trackWidth > 0 ? (trackWidth - inset * 2) / items.length : 0;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * segmentWidth }],
  }));

  return (
    <View
      style={[styles.segments, style]}
      accessibilityRole="tablist"
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      {segmentWidth > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { left: inset, top: inset, bottom: inset, width: segmentWidth },
            pillStyle,
          ]}
        />
      )}
      {items.map(({ key, label, count }, i) => {
        const on = selected === key;
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (on) return;
              haptic("selection");
              onSelect(key);
            }}
            style={styles.segment}
            hitSlop={{ top: 5, bottom: 5 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={count > 0 ? `${label}, ${t("messages.unread", { count })}` : label}
          >
            <SegmentContent label={label} count={count} on={on} at={i} position={position} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** One side's label and count, colored by how close the pill is (muted → on the accent). */
function SegmentContent({
  label,
  count,
  on,
  at,
  position,
}: {
  label: string;
  count: number;
  on: boolean;
  at: number;
  position: SharedValue<number>;
}) {
  const theme = useCommunityTheme();
  const styles = useThemedStyles(makeStyles);
  const { textMuted, textInverse, accent, danger } = theme.colors;
  const labelStyle = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(position.value - at));
    return { color: interpolateColor(near, [0, 1], [textMuted, textInverse]) };
  });
  const countStyle = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(position.value - at));
    return { backgroundColor: interpolateColor(near, [0, 1], [danger, textInverse]) };
  });
  const countTextStyle = useAnimatedStyle(() => {
    const near = Math.max(0, 1 - Math.abs(position.value - at));
    return { color: interpolateColor(near, [0, 1], [textInverse, accent]) };
  });
  return (
    <>
      {/* The weight switches at once, like the platform's own segmented controls. */}
      <Animated.Text
        style={[styles.segmentLabel, on && styles.segmentLabelOn, labelStyle]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>
      {count > 0 && (
        <Animated.View style={[styles.segmentCount, countStyle]}>
          <Animated.Text style={[styles.segmentCountText, countTextStyle]}>
            {count > 99 ? "99+" : count}
          </Animated.Text>
        </Animated.View>
      )}
    </>
  );
}

function makeStyles(theme: CommunityTheme) {
  return StyleSheet.create({
    segments: {
      flexDirection: "row",
      padding: theme.spacing(SEGMENTS_PADDING),
      borderRadius: theme.radius.md,
      backgroundColor: theme.colors.surfaceMuted,
    },
    pill: {
      position: "absolute",
      backgroundColor: theme.colors.accent,
      // Concentric with the track: its radius minus the padding between them.
      borderRadius: Math.max(theme.radius.md - theme.spacing(SEGMENTS_PADDING), 0),
    },
    segment: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing(1.5),
      minHeight: SEGMENT_HEIGHT,
    },
    segmentLabel: { ...theme.typography.label, color: theme.colors.textMuted },
    segmentLabelOn: {
      fontFamily: theme.fonts.bold,
      fontWeight: theme.fontWeights.bold,
    },
    segmentCount: {
      minWidth: COUNT_SIZE,
      height: COUNT_SIZE,
      borderRadius: COUNT_SIZE / 2,
      paddingHorizontal: theme.spacing(1.25),
      alignItems: "center",
      justifyContent: "center",
    },
    segmentCountText: {
      ...theme.typography.caption,
      fontSize: 10,
      lineHeight: 12,
      fontFamily: theme.fonts.bold,
      fontWeight: theme.fontWeights.bold,
      fontVariant: ["tabular-nums"],
    },
  });
}
