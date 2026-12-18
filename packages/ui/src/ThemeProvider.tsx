import {
  createContext,
  useContext,
  useMemo,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import type { ImageProps } from "expo-image";
import type { PostAttachment } from "@rocapine/community-core";
import { defaultTheme, mergeTheme, type CommunityTheme, type DeepPartial } from "./theme";
import { makeT, type TFn } from "./i18n";
import { defaultIcons, mergeIcons } from "./icons-default";
import type { CommunityIconProps, CommunityIconSet } from "./icons";
import type { AvatarRenderProps } from "./components/Avatar";
import type { MemberBadgeRenderProps } from "./components/MemberBadge";

const ThemeContext = createContext<CommunityTheme>(defaultTheme);
const TranslationContext = createContext<TFn>(makeT("en"));
const IconsContext = createContext<CommunityIconSet>(defaultIcons);
const AvatarContext = createContext<((p: AvatarRenderProps) => ReactNode) | null>(null);
const MemberBadgeContext = createContext<((p: MemberBadgeRenderProps) => ReactNode) | null>(null);

/** An image behind the whole community (feed, notification center, profiles). */
export type CommunityBackground = {
  image: ImageProps["source"];
  contentFit?: "cover" | "contain";
  opacity?: number;
};
const BackgroundContext = createContext<CommunityBackground | null>(null);

/** How a topic's tab stands out: an icon before its name, a tinted pill in `color`
 * (the name and icon take the color too). */
export type CommunityTopicStyle = {
  icon?: ComponentType<CommunityIconProps>;
  color?: string;
};
const TopicStylesContext = createContext<Record<string, CommunityTopicStyle>>({});

/** Where an attachment card is drawn: under a post in the feed or a profile, under
 * the post atop its thread, in the composer, in a chat message. */
export type AttachmentPlacement = "post" | "thread" | "composer" | "message";
/** How much room the card has: `"card"` (default), `"banner"`, or `"compact"` (a
 * chat bubble). */
export type AttachmentVariant = "card" | "banner" | "compact";
export type RenderAttachment = (
  attachment: PostAttachment,
  ctx: {
    placement: AttachmentPlacement;
    variant: AttachmentVariant;
    open(): void;
    /** In a chat message (`placement: "message"`): the message it belongs to. */
    message?: { id: string; authorId: string; conversationId: string; createdAt: string };
  },
) => ReactNode;
type AttachmentHandlers = {
  render: RenderAttachment | null;
  open: ((attachment: PostAttachment) => void) | null;
  display: ((attachment: PostAttachment) => "card" | "line") | null;
  describe: ((attachment: PostAttachment) => string | null) | null;
};
const AttachmentContext = createContext<AttachmentHandlers>({
  render: null,
  open: null,
  display: null,
  describe: null,
});

export function CommunityUIProvider(props: {
  theme?: DeepPartial<CommunityTheme>;
  translations?: { locale?: string; overrides?: Record<string, string> };
  /** Overrides part or all of the built-in expo-symbols icon set — a
   * host that supplies every `CommunityIconName` never needs
   * expo-symbols installed at all (see `icons.ts`/`icons-default.ts`). */
  icons?: Partial<CommunityIconSet>;
  /** Draws every user avatar the SDK shows (feed, comments, profiles, header
   * button, composer). Without it: the photo, else the initial on a flat colour. */
  renderAvatar?: (p: AvatarRenderProps) => ReactNode;
  /** Draws every member badge (badges module): next to the author on posts and
   * comments (`size: "small"`), as stats on the profile (`"large"`). Return null to
   * show nothing. Called as a plain function, once per badge shown: don't call
   * hooks in it, return an element instead (`(p) => <MyBadge {...p} />`). Without
   * it: the streak badges as pills, other badges hidden. */
  renderMemberBadge?: (p: MemberBadgeRenderProps) => ReactNode;
  /** An image fixed behind the feed, the notification center and profiles. Post rows
   * turn transparent over it; sheets and the composer stay opaque. */
  background?: CommunityBackground;
  /** Draws a post's attachment (attachments module) from the app's own data: under
   * the post, atop its thread, in the composer. `open()` calls `onOpenAttachment`.
   * Return null for an unknown type or missing content. */
  renderAttachment?: RenderAttachment;
  /** Opens the attached content in the app (navigate to the verse, the recipe…). */
  onOpenAttachment?: (attachment: PostAttachment) => void;
  /** How a chat message's attachment is laid out: `"card"` (default, in the bubble) or
   * `"line"` (full width, no bubble, no author row: a host event line). */
  attachmentDisplay?: (attachment: PostAttachment) => "card" | "line";
  /** The inbox preview of a conversation whose last message carries this attachment;
   * null keeps the SDK's own preview. */
  describeAttachment?: (attachment: PostAttachment) => string | null;
  /** Per topic id, how its tab stands out. By default an event topic (`from` /
   * `until`) is tinted in `accent` and an `adminOnly` topic leads with the
   * `announcement` icon; an entry here replaces those. */
  topicStyles?: Record<string, CommunityTopicStyle>;
  children: ReactNode;
}): ReactElement {
  const {
    theme,
    translations,
    icons,
    renderAvatar,
    renderMemberBadge,
    background,
    renderAttachment,
    onOpenAttachment,
    attachmentDisplay,
    describeAttachment,
    topicStyles,
    children,
  } = props;
  const attachmentHandlers = useMemo<AttachmentHandlers>(
    () => ({
      render: renderAttachment ?? null,
      open: onOpenAttachment ?? null,
      display: attachmentDisplay ?? null,
      describe: describeAttachment ?? null,
    }),
    [renderAttachment, onOpenAttachment, attachmentDisplay, describeAttachment],
  );
  const locale = translations?.locale ?? "en";
  const overrides = translations?.overrides;

  const resolvedTheme = useMemo(() => mergeTheme(theme), [theme]);
  const t = useMemo(() => makeT(locale, overrides), [locale, overrides]);
  const resolvedIcons = useMemo<CommunityIconSet>(() => mergeIcons(icons), [icons]);

  return (
    <ThemeContext.Provider value={resolvedTheme}>
      <TranslationContext.Provider value={t}>
        <IconsContext.Provider value={resolvedIcons}>
          <AvatarContext.Provider value={renderAvatar ?? null}>
            <MemberBadgeContext.Provider value={renderMemberBadge ?? null}>
              <BackgroundContext.Provider value={background ?? null}>
                <AttachmentContext.Provider value={attachmentHandlers}>
                  <TopicStylesContext.Provider value={topicStyles ?? NO_TOPIC_STYLES}>
                    {children}
                  </TopicStylesContext.Provider>
                </AttachmentContext.Provider>
              </BackgroundContext.Provider>
            </MemberBadgeContext.Provider>
          </AvatarContext.Provider>
        </IconsContext.Provider>
      </TranslationContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useCommunityTheme(): CommunityTheme {
  return useContext(ThemeContext);
}

/** The host's `renderAvatar`, or null for the SDK's default (see `Avatar`). */
export function useAvatarRenderer(): ((p: AvatarRenderProps) => ReactNode) | null {
  return useContext(AvatarContext);
}

/** The host's `renderMemberBadge`, or null for the SDK's default (see `MemberBadge`). */
export function useMemberBadgeRenderer(): ((p: MemberBadgeRenderProps) => ReactNode) | null {
  return useContext(MemberBadgeContext);
}

/** The host's attachment renderer, opener, chat layout and inbox preview (null each
 * when not given). */
export function useAttachmentHandlers(): AttachmentHandlers {
  return useContext(AttachmentContext);
}

const NO_TOPIC_STYLES: Record<string, CommunityTopicStyle> = {};

/** The host's per-topic tab styles (`topicStyles`). */
export function useTopicStyles(): Record<string, CommunityTopicStyle> {
  return useContext(TopicStylesContext);
}

/** The host's community background, or null. */
export function useCommunityBackground(): CommunityBackground | null {
  return useContext(BackgroundContext);
}

export function useT(): TFn {
  return useContext(TranslationContext);
}

/** The resolved icon set (built-in defaults merged with any `icons`
 * override passed to `CommunityUIProvider`) — pick a component off it by
 * `CommunityIconName`, e.g. `const Menu = useCommunityIcons().menu`. */
export function useCommunityIcons(): CommunityIconSet {
  return useContext(IconsContext);
}

/**
 * Memoized themed StyleSheet — mirrors the mold's own `useThemedStyles`
 * (`sdk/client/components/community/theme.tsx`). Pass a module-level factory
 * `(theme) => StyleSheet.create({...})`; it recomputes only when the theme
 * object identity changes, not on every render. Matters for components that
 * re-render often (e.g. `CommunityPost` inside a `FlatList`) — without this,
 * every render would rebuild the whole style object from scratch.
 */
export function useThemedStyles<T>(factory: (theme: CommunityTheme) => T): T {
  const theme = useCommunityTheme();
  return useMemo(() => factory(theme), [theme, factory]);
}
