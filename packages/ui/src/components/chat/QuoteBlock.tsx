// The message a reply quotes, inside the reply's bubble: "@handle" and the first two
// lines of its current text (or "Message deleted"). Tapping it jumps to the original.
import { useProfile, type ChatMessage } from "@rocapine/community-core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useT, useThemedStyles } from "../../ThemeProvider";
import type { CommunityTheme } from "../../theme";
import { quoteExcerpt } from "../../utils/chat";

const BAR = 3;

export function QuoteBlock({
  replyTo,
  color,
  onPress,
}: {
  replyTo: NonNullable<ChatMessage["replyTo"]>;
  /** The bubble's text color: the bar and the text take it. */
  color: string;
  onPress(): void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const author = useProfile(replyTo.authorId || null).data;
  const excerpt = quoteExcerpt(replyTo.body, replyTo.deleted, t) || t("image.photo");
  return (
    <Pressable onPress={onPress} style={styles.quote} accessibilityRole="button">
      {/* A tint of the bubble's own text color: reads on any bubble, any theme. */}
      <View style={[StyleSheet.absoluteFill, styles.tint, { backgroundColor: color }]} />
      {/* A straight bar the frame's rounded corners clip, not a border that follows them. */}
      <View style={[styles.bar, { backgroundColor: color }]} />
      {author && (
        <Text style={[styles.author, { color }]} numberOfLines={1}>
          @{author.handle ?? author.name}
        </Text>
      )}
      <Text style={[styles.excerpt, { color }]} numberOfLines={2}>
        {excerpt}
      </Text>
    </Pressable>
  );
}

function makeStyles(theme: CommunityTheme) {
  return StyleSheet.create({
    quote: {
      borderRadius: theme.radius.sm,
      paddingVertical: theme.spacing(1.5),
      paddingLeft: theme.spacing(2) + BAR,
      paddingRight: theme.spacing(2),
      overflow: "hidden",
    },
    bar: { position: "absolute", left: 0, top: 0, bottom: 0, width: BAR },
    tint: { opacity: 0.12 },
    author: {
      ...theme.typography.bodySmall,
      fontFamily: theme.fonts.bold,
      fontWeight: theme.fontWeights.bold,
    },
    excerpt: { ...theme.typography.bodySmall, opacity: 0.8 },
  });
}
