// "● 3 online": a green dot (the theme's success, like the avatars' online dot) centered on
// the words, which keep the line's own color (green text is hard to read on a light
// surface); nothing at 0 (presence is shown, absence never). The dot is a view, not a "●"
// glyph, so it sits on the text's center whatever the font. `GroupStats` puts it after
// "12 members" with a wider gap and no "·": the dot is the separator.
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useCommunityTheme, useT } from "../ThemeProvider";
import { onlineLabel } from "../utils/groups";

/** The dot and `label` on one line, in `style`'s font. */
export function OnlineText({ label, style }: { label: string; style?: StyleProp<TextStyle> }) {
  const theme = useCommunityTheme();
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? 14;
  const dot = Math.max(6, Math.round(fontSize * 0.45));
  return (
    <View style={styles.row} accessible accessibilityLabel={label}>
      <View
        style={{
          width: dot,
          height: dot,
          borderRadius: dot / 2,
          backgroundColor: theme.colors.success,
        }}
      />
      <Text style={style} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function OnlineLabel({ count, style }: { count: number; style?: StyleProp<TextStyle> }) {
  const label = onlineLabel(count, useT());
  return label ? <OnlineText label={label} style={style} /> : null;
}

/** "12 members   ● 3 online", one label for screen readers. */
export function GroupStats({
  memberCount,
  online,
  textStyle,
  style,
}: {
  memberCount: number;
  online: number;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useT();
  const theme = useCommunityTheme();
  const members = t("chat.members", { count: memberCount });
  const on = onlineLabel(online, t);
  return (
    <View
      style={[styles.row, { gap: theme.spacing(3.5) }, style]}
      accessible
      accessibilityLabel={[members, on].filter(Boolean).join(", ")}
    >
      <Text style={[textStyle, styles.shrink]} numberOfLines={1}>
        {members}
      </Text>
      {on && <OnlineText label={on} style={textStyle} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  shrink: { flexShrink: 1 },
});
