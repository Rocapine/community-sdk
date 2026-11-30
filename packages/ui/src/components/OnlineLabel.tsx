// "● 3 online": the dot in the theme's success green, like the avatars' online dot, the
// words in the line's own color (green text is hard to read on a light surface); nothing
// at 0 (presence is shown, absence never). A Text, so it also sits inside a line of stats
// ("12 members · ● 3 online") and takes that line's font.
import { Text, type StyleProp, type TextStyle } from "react-native";
import { useCommunityTheme, useT } from "../ThemeProvider";
import { onlineLabel } from "../utils/groups";

export function OnlineLabel({ count, style }: { count: number; style?: StyleProp<TextStyle> }) {
  const t = useT();
  const theme = useCommunityTheme();
  const label = onlineLabel(count, t);
  if (!label) return null;
  return (
    <Text style={style} accessibilityLabel={label}>
      <Text style={{ color: theme.colors.success }}>● </Text>
      {label}
    </Text>
  );
}
