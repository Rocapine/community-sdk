// The community feed: scrollable topic tabs, search, a "N new posts" pill, a
// flat infinite-scrolling `FlatList` of posts, the `+` button that opens the
// full-screen composer, and the thread/report-sheet orchestration that
// opening a post or its menu needs. Ported from the mold's `app/community.tsx`
// (route → component), merged with the first host app's newer community screen for
// the search bar, the "N new posts" pill, the tabs and the `+` composer.
//
// Router-free transformations (task brief):
//  - `useFocusEffect(... trackCommunityOpened ...)` → a plain mount `useEffect`
//    that calls `emitEvent(cfg, COMMUNITY_EVENTS.opened)` — neither source's
//    hardcoded `"toolbox"`/`"tab"` open-source string is meaningful here (this
//    package doesn't know how the host navigated in), so no `source` prop is
//    emitted; a host that wants one can still emit its own from `cfg.host.onEvent`.
//  - The second `useFocusEffect` (screen-focus gate + `markCommunitySeen`):
//    `markCommunitySeen` is store-based, a host concern. The focus gate on
//    new-post polling comes back as the `isFocused` prop (the host owns the
//    router), alongside the `AppState` foreground/background gate.
//  - `router.push(...)`/`router.back()` → `onOpenProfile(userId)`; a back
//    button, if any, is the host's (above or around this screen).
//
// Differences from both sources, beyond the standard reconciliation:
//  - Composing: the `+` button runs the gates first (rules, then the host's
//    `beforeCompose`), then opens `ComposerSheet`, mounted once here so a
//    draft survives a close. Hidden while searching.
//  - `ScrollView`-based `Screen` → a plain `FlatList`, with `RefreshControl`
//    for pull-to-refresh and `onEndReached` for infinite scroll; a "Load more"
//    footer button is still shown for parity with both sources.
//  - The tabs read the full `cfg.topics`, `adminOnly` ones included (led by
//    the `announcement` icon) — that's the *browsing* list. On an `adminOnly`
//    tab a member gets no `+`; an admin gets it, with that topic preselected.
//  - The reaction ("pray for") affordance lives entirely inside
//    `CommunityPost` via `cfg.modules.reaction` + `useReactToPost`; a host
//    wanting the first host app's third-person prayer flow builds it as a
//    `renderReactionButton`/`renderPostFooter` slot via `PostSlots`.
//  - Moderation and publish-failure notices: the composer reports them
//    (`onModerationRejected`, `onPublishFailed`) and this screen shows a
//    `NoticeCard`.
//  - `onOpenInbox`: not in either source (the first host app's bell lives on its Home tab,
//    outside the community screen entirely). Rendered as an optional bell
//    button next to the search toggle, shown only when both the prop is
//    given and `cfg.modules.inbox` is on — a host wires it to Task 13's
//    `NotificationInboxScreen`.
//  - The header row is configured by the `header` prop: three zones (left,
//    center, right) of title / logo / profile / search / inbox / messages items, and
//    an optional background (see `utils/headerZones.ts`).
//  - Groups module: the `messages` / `groups` header items, the group cards in posts
//    (opened through `onOpenMessages`), and with `messaging.homeLayout: "segmented"`
//    a "Feed | Groups" selector under the header (validated mockup A) whose Groups side
//    is `GroupsHome`.
//  - Dms module: the `dms` header item (Messages on its Conversations tab), and
//    "Message" in post menus and in this screen's thread (`dms.entryPoints` has
//    `"contextMenu"`), opened through `onOpenMessages({ conversationId })`.

import {
  COMMUNITY_EVENTS,
  emitEvent,
  newestCreatedAt,
  useBlockUser,
  isEventTopic,
  useCommunityConfig,
  useCommunityFeed,
  useDeleteContent,
  useMyUid,
  useProfile,
  useNewPostsCount,
  useSearchPosts,
  type FeedPost,
  type PostAttachment,
  useUnreadNotificationCount,
  presenceSettings,
  dmsSettings,
  groupsSettings,
  messagingSettings,
  useConversations,
  useMessagingBadge,
} from "@rocapine/community-core";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { TextInputInstance } from "react-native";
import { Image } from "expo-image";
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePinMenu } from "../utils/pinMenu";
import {
  useCommunityIcons,
  useCommunityTheme,
  useT,
  useThemedStyles,
  useTopicStyles,
} from "../ThemeProvider";
import type { CommunityTheme } from "../theme";
import { CommunityPost, type PostSlots, type ProfileSource } from "../components/CommunityPost";
import { ImageViewerHost } from "../components/ImageViewer";
import { ComposerSheet } from "../components/ComposerSheet";
import { RulesSheet } from "../components/RulesSheet";
import { openComposerGuarded, type CommentGate } from "../utils/gate";
import { useRulesAccepted } from "../utils/rulesAcceptance";
import { useActionMenu } from "../components/chat/MessageMenu";
import { ReportSheet, type ReportTarget } from "../components/ReportSheet";
import { NoticeCard } from "../components/NoticeCard";
import { MyAvatar } from "../components/Avatar";
import { firstTabLabelInset, TABS_ROW_HEIGHT, TopicTabs } from "../components/TopicTabs";
import { OnlinePill } from "../components/OnlinePill";
import { PressableScale } from "../components/PressableScale";
import { SegmentedTabs } from "../components/SegmentedTabs";
import { GroupLinkContext, type GroupLink } from "../components/GroupAttachment";
import { GroupsHome } from "../components/GroupsHome";
import { joinGate } from "../utils/groups";
import { useMessageMember, usePrefetchDmFlags } from "../utils/messageMember";
import { homeSegment, rememberHomeSegment, type HomeSegment } from "../utils/homeSegment";
import { isQueryLoading } from "../utils/query";
import { uniqueById } from "../utils/pages";
import { ThreadSheet } from "./ThreadSheet";
import { noFocusRing } from "../utils/noFocusRing";
import { allowedAttachment } from "../utils/attachment";
import { ScreenBackground } from "../components/ScreenBackground";
import {
  DEFAULT_FEED_HEADER,
  resolveHeaderZones,
  type FeedHeaderConfig,
  type FeedHeaderItem,
} from "../utils/headerZones";

export function CommunityFeedScreen({
  onOpenProfile,
  onOpenInbox,
  isFocused = true,
  header = DEFAULT_FEED_HEADER,
  slots,
  beforeCompose,
  beforeSubmitComment,
  topicRequest,
  postRequest,
  composeRequest,
  bottomChrome,
  onOpenMessages,
  onOpenExplore,
  beforeJoinGroup,
  composeButton = true,
  wrapList,
}: {
  onOpenProfile(userId: string, source?: ProfileSource): void;
  onOpenInbox?: () => void;
  /** Groups or dms module: opens the Messages page (the `messages` / `groups` / `dms`
   * header items, `tab` saying which), a group (`groupId`; `preview`: read-only, I'm not
   * a member) from a group card or the Groups home, or a DM (`conversationId`) started
   * from a post or comment menu. Absent ⇒ no messages header items, no Groups home, no
   * "Message" in menus, and group cards only join. */
  onOpenMessages?: (target?: {
    conversationId?: string;
    groupId?: string;
    preview?: boolean;
    tab?: "conversations" | "groups";
  }) => void;
  /** Groups module: opens `ExploreGroupsScreen` (the Groups home's search and "See all").
   * The Groups home (`messaging.homeLayout: "segmented"`) needs it and `onOpenMessages`. */
  onOpenExplore?: () => void;
  /** Groups module: host gate before joining from a group card or the Groups home, after
   * the SDK's account check (same contract as `beforeCompose`). Absent ⇒ the feed's
   * `beforeCompose` with `requireAccount: "feed"`, else none. */
  beforeJoinGroup?: () => Promise<boolean>;
  /** Whether this screen is the one on display. A host whose navigator keeps
   * it mounted while hidden (tabs) passes its focus state, so new-post
   * polling stops while the user is on another tab. Defaults to `true`. */
  isFocused?: boolean;
  /** The header row: three zones of items, and an optional background.
   * Defaults to `DEFAULT_FEED_HEADER` (profile · title · search, inbox). */
  header?: FeedHeaderConfig;
  slots?: PostSlots;
  /** Awaited when the `+` button is tapped, after the community rules are
   * accepted and before the composer opens (e.g. ask a signed-out user to
   * sign in). Resolving `false` (or throwing) keeps the composer closed, with
   * no error UI. Absent ⇒ the composer opens once the rules are accepted. */
  beforeCompose?: () => Promise<boolean>;
  /** Selects a topic's tab from outside, e.g. a topic tapped on a profile
   * the host navigated back from. Applied each time `requestedAt` changes, so
   * the same topic can be asked for twice; an id that isn't a tab right now (unknown,
   * or an event outside its window) is ignored. */
  topicRequest?: { topicId: string; requestedAt: number };
  /** Opens a post's thread from outside, e.g. the post a tapped push is
   * about. Applied each time `requestedAt` changes. */
  postRequest?: { postId: string; requestedAt: number };
  /** Opens the composer from outside, pre-filled: a share from the app ("share
   * this verse"). Goes through the same rules and `beforeCompose` gate as `+`.
   * The attachment is dropped (with a warning) unless its type is enabled and the
   * author may attach (`modules.attachments`). Applied each time `requestedAt`
   * changes. */
  composeRequest?: { attachment?: PostAttachment; text?: string; requestedAt: number };
  /** A host bar floating over the feed's bottom (a tab bar) that hides with
   * the feed's top bar. `hidden` is written with how far the top bar is hidden
   * as the reader scrolls (0 shown → 1 hidden), for the host to slide its bar
   * by; `height` is what the bar covers when shown, bottom safe area included.
   * The list clears it and the `+` button rides on it, down to the safe area
   * once it is gone. Absent ⇒ the host's container clears its own bottom. */
  bottomChrome?: { height: number; hidden: SharedValue<number> };
  /** Forwarded to this screen's own `ThreadSheet` as `beforeSubmitComment` —
   * see that prop's doc comment. Absent ⇒ byte-identical behavior. */
  beforeSubmitComment?: CommentGate;
  /** The floating `+` that opens the composer. `false`: none, the host opens the
   * composer itself (`composeRequest`), e.g. from a `+` in its own tab bar. Default
   * `true`. */
  composeButton?: boolean;
  /** Wraps the feed's list (the scroll view itself), e.g. in a native marker that
   * must be its direct parent so a native tab bar can follow its scroll. The list
   * comes first in the screen's tree, before the top bar drawn over it. */
  wrapList?: (list: ReactElement) => ReactElement;
}) {
  const theme = useCommunityTheme();
  const t = useT();
  const icons = useCommunityIcons();
  const cfg = useCommunityConfig();
  const styles = useThemedStyles(makeStyles);

  const [filter, setFilter] = useState<string>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activePostId, setActivePostId] = useState<string | null>(null);
  // Opened from a post's comment button: land in the reply field.
  const [focusComment, setFocusComment] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [notice, setNotice] = useState<"rejected" | "network" | null>(null);

  // Groups module: the "Feed | Groups" home, its segment kept for the session.
  const groups = groupsSettings(cfg);
  const segmented =
    !!groups &&
    messagingSettings(cfg)?.homeLayout === "segmented" &&
    !!onOpenMessages &&
    !!onOpenExplore;
  const [segment, setSegment] = useState<HomeSegment>(homeSegment);
  const onGroups = segmented && segment === "groups";
  // The SDK's account check, then this gate (see `joinGate`), then the join.
  const gate = groups ? joinGate(beforeJoinGroup, groups.requireAccount, beforeCompose) : undefined;
  // Stable against inline host callbacks: the cards below re-render only when one
  // appears or goes away.
  const latest = useRef({ onOpenMessages, gate });
  latest.current = { onOpenMessages, gate };
  const linked = !!groups && !!onOpenMessages;
  const hasGate = !!gate;
  const groupLink = useMemo<GroupLink | null>(
    () =>
      linked
        ? {
            openGroup: (groupId, preview) => latest.current.onOpenMessages?.({ groupId, preview }),
            beforeJoinGroup: hasGate ? () => latest.current.gate!() : undefined,
          }
        : null,
    [linked, hasGate],
  );

  const blockUser = useBlockUser();
  const deleteContent = useDeleteContent();
  const pinMenu = usePinMenu();
  const { show: showMenu, sheet: menuSheet } = useActionMenu();
  const topicStyles = useTopicStyles();
  // Read through a ref: the post menu stays memoized (see `renderItem`).
  const messageMenuItems = useMessageMember(onOpenMessages).menuItems;
  const messageMenu = useRef(messageMenuItems);
  messageMenu.current = messageMenuItems;

  useEffect(() => {
    emitEvent(cfg, COMMUNITY_EVENTS.opened);
    // Mount-only: the mold/the first host app fire this from a `useFocusEffect` (screen
    // gains focus); this component has no router-provided focus signal, so
    // it fires once, matching the brief's "useFocusEffect -> useEffect on
    // mount" transformation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The field updates at once; the list (switching to/from results) follows
  // when React has time — clearing the field must feel instant.
  const deferredTerm = useDeferredValue(searchTerm);
  const searchActive = searchOpen && deferredTerm.trim().length >= 2;
  const topicFilter = filter === "all" ? undefined : filter;
  const categoryFeed = useCommunityFeed(topicFilter, !searchActive);
  const searchFeed = useSearchPosts(searchActive ? deferredTerm : "");

  // `useCommunityFeed` and `useSearchPosts` are both infinite queries
  // (`.data.pages`) — the search branch used to be a single flat query, but
  // pagination for user posts and search was added back (product decision,
  // reversing the earlier scope cut), so every derived field below can now
  // branch on `searchActive` between two values of the same shape instead of
  // two different shapes. Memoized (both source apps did too —
  // `useMemo(() => feed.data?.pages.flat() ?? [], [feed.data])`): without it,
  // `posts` is a brand-new array identity on every render (e.g. every 5s
  // new-post poll tick), which would defeat `FlatList`'s own `data`-identity
  // diffing and the `renderItem`/`CommunityPost` memoization below.
  const posts: FeedPost[] = useMemo(
    () =>
      searchActive ? uniqueById(searchFeed.data?.pages) : uniqueById(categoryFeed.data?.pages),
    [searchActive, searchFeed.data, categoryFeed.data],
  );
  // "Message" in a post's menu reads its author's flag from the cache.
  usePrefetchDmFlags(onOpenMessages ? posts.map((p) => p.authorId) : []);
  // `isPending` alone (TanStack Query v5: `status === "pending"`) stays true
  // forever for a query that never runs — both `useCommunityFeed` and
  // `useSearchPosts` set `enabled: cfg.supabase !== null && ...`, so in
  // degraded mode (no `supabase` client, task brief §"degraded mode") the
  // query sits at `status: "pending"` / `fetchStatus: "idle"` permanently.
  // `isQueryLoading` (shared with the other screens hitting the same
  // hazard — profile/userPosts/thread/inbox) gates on `fetchStatus !==
  // "idle"` too, so "never asked to fetch" falls through to the plain
  // empty-state text below instead of spinning forever — required for the
  // degraded-mode acceptance test (empty state, not an infinite spinner).
  const isPending = searchActive ? isQueryLoading(searchFeed) : isQueryLoading(categoryFeed);
  const isError = searchActive ? searchFeed.isError : categoryFeed.isError;
  const activeFeed = searchActive ? searchFeed : categoryFeed;
  const hasNextPage = !!activeFeed.hasNextPage;
  const isFetchingNextPage = activeFeed.isFetchingNextPage;
  const refetch = () => (searchActive ? searchFeed.refetch() : categoryFeed.refetch());
  // The spinner only answers a pull: a background refetch (e.g. back from a
  // search) must not push the list down.
  const [pulling, setPulling] = useState(false);
  const pullToRefresh = () => {
    setPulling(true);
    refetch().finally(() => setPulling(false));
  };
  const loadMore = () => {
    if (activeFeed.hasNextPage && !activeFeed.isFetchingNextPage) {
      activeFeed.fetchNextPage();
    }
  };

  // New-post polling pauses while hidden (`isFocused`), backgrounded, or
  // searching (the search result set is not a simple newest-first topic
  // window).
  const [appActive, setAppActive] = useState(true);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setAppActive(s === "active"));
    return () => sub.remove();
  }, []);
  const polling = isFocused && appActive && !searchActive && !onGroups;
  const sinceIso = newestCreatedAt(posts);
  const newCount = useNewPostsCount(sinceIso, topicFilter, polling);

  const listRef = useRef<FlatList<FeedPost>>(null);

  // Collapsing top (header row + tabs): it overlays the list and slides up
  // as the reader scrolls down, back as soon as they scroll up (quick return).
  // iOS offsets the content with `contentInset`, so the pull-to-refresh
  // spinner sits under the top bar; Android pads the content instead.
  const [topHeight, setTopHeight] = useState(0);
  // The bar's height on the Groups side (no topic tabs there).
  const [groupsTop, setGroupsTop] = useState(0);
  const topH = useSharedValue(0);
  const hidden = useSharedValue(0);
  const lastY = useSharedValue(0);
  const insetsTop = Platform.OS === "ios";
  // With `header.topInset` the bar covers the status bar too, and stops hiding there.
  const statusInset = header.topInset ?? 0;
  const maxHide = (barHeight: number) => {
    "worklet";
    return Math.max(barHeight - statusInset, 0);
  };
  const toListTop = (animated: boolean) =>
    listRef.current?.scrollToOffset({ offset: insetsTop ? -topH.value : 0, animated });
  // Only a drag or its fling moves the bars: the scroll events iOS sends on its own (the top
  // inset applied at layout, the jump to the first post, a reflow once posts arrive) left them
  // hidden over a feed nobody had scrolled.
  const userScrolling = useSharedValue(false);
  const onListScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y + (insetsTop ? topH.value : 0);
      const dy = y - lastY.value;
      lastY.value = y;
      if (y <= 0) hidden.value = 0;
      else if (userScrolling.value)
        hidden.value = Math.min(Math.max(hidden.value + dy, 0), maxHide(topH.value));
    },
    onBeginDrag: () => {
      userScrolling.value = true;
    },
    onMomentumBegin: () => {
      userScrolling.value = true;
    },
    // Never left half-shown: settle once the finger lifts without a fling,
    // or once the fling stops.
    onEndDrag: (e) => {
      if (Math.abs(e.velocity?.y ?? 0) > 0.1) return;
      userScrolling.value = false;
      const max = maxHide(topH.value);
      hidden.value = withTiming(hidden.value > max / 2 ? max : 0, { duration: 180 });
    },
    onMomentumEnd: () => {
      userScrolling.value = false;
      const max = maxHide(topH.value);
      hidden.value = withTiming(hidden.value > max / 2 ? max : 0, { duration: 180 });
    },
  });
  const topStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -hidden.value }] }));
  // `header.background: "community"`: the screen's background, drawn again inside
  // the bar at the screen's size and held still while the bar slides.
  const sharedBackground = header.background === "community";
  const ownBackground = header.background === "community" ? undefined : header.background;
  const [screenSize, setScreenSize] = useState<{ width: number; height: number } | null>(null);
  const stillStyle = useAnimatedStyle(() => ({ transform: [{ translateY: hidden.value }] }));
  const chromeHidden = bottomChrome?.hidden;
  const chromeH = bottomChrome?.height ?? 0;
  useAnimatedReaction(
    () => (maxHide(topH.value) > 0 ? hidden.value / maxHide(topH.value) : 0),
    (progress) => {
      if (chromeHidden) chromeHidden.value = progress;
    },
  );
  // Leaving the feed (another tab, a pushed profile) brings both bars back.
  useEffect(() => {
    if (!isFocused) hidden.value = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);
  const bottomInset = useSafeAreaInsets().bottom;
  const fabDrop = bottomChrome ? Math.max(0, chromeH - bottomInset) : 0;
  const fabStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (chromeHidden?.value ?? 0) * fabDrop }],
  }));
  const pillStyle = useAnimatedStyle(() => ({ top: topH.value - hidden.value + 8 }));
  const myUid = useMyUid();

  const chooseSegment = (next: HomeSegment) => {
    if (next === segment) return;
    hidden.value = 0;
    rememberHomeSegment(next);
    setSegment(next);
    emitEvent(cfg, COMMUNITY_EVENTS.homeSegment, { segment: next });
  };

  // `+`: the rules, then the host gate, then the composer (see
  // `openComposerGuarded`). The rules sheet resolves once it has fully
  // dismissed, so a host gate that opens its own modal never overlaps it.
  const [composerOpen, setComposerOpen] = useState(false);
  const [rulesVisible, setRulesVisible] = useState(false);
  const rulesAccepted = useRulesAccepted(cfg);
  const rulesAnswer = useRef<{ accepted: boolean; resolve: (ok: boolean) => void } | null>(null);
  const opening = useRef(false);
  const requestRules = () =>
    new Promise<boolean>((resolve) => {
      rulesAnswer.current = { accepted: false, resolve };
      setRulesVisible(true);
    });
  // What a `composeRequest` pre-fills; cleared when the composer closes.
  const [composeSeed, setComposeSeed] = useState<{
    attachment: PostAttachment | null;
    text?: string;
  } | null>(null);
  const myProfile = useProfile(myUid);
  // Whether the author is admin decides whether they may attach: wait for the
  // profile (a share often mounts this screen) unless there is none to wait for.
  const profileSettled = !myUid || !myProfile.isPending;
  const myAdmin = myProfile.data?.admin ?? false;
  const composeRequestedAt = composeRequest?.requestedAt;
  const handledRequest = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!composeRequest || !profileSettled) return;
    // Keyed on `requestedAt`: the same content can be shared twice, once each.
    if (handledRequest.current === composeRequest.requestedAt) return;
    handledRequest.current = composeRequest.requestedAt;
    setComposeSeed({
      attachment: allowedAttachment(cfg, myAdmin, composeRequest.attachment),
      text: composeRequest.text,
    });
    // The new post shows in the feed.
    if (onGroups) chooseSegment("feed");
    openComposer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composeRequestedAt, profileSettled]);
  const openComposer = () => {
    if (opening.current) return;
    opening.current = true;
    Keyboard.dismiss();
    openComposerGuarded({ rulesAccepted, requestRules, beforeCompose })
      // Refused: a pending share goes too, or it would come back on the next `+`.
      .then((ok) => (ok ? setComposerOpen(true) : setComposeSeed(null)))
      .finally(() => (opening.current = false));
  };

  const showNewPosts = () => {
    refetch();
    toListTop(true);
  };

  const searchInputRef = useRef<TextInputInstance>(null);
  const clearSearch = () => {
    // Native clear too: with a predictive-text word pending, iOS puts it back
    // when only the JS value is reset, so the first tap seemed to do nothing.
    searchInputRef.current?.clear();
    setSearchTerm("");
  };

  // A topic tapped on a post (in the feed, the search results or the
  // thread) or asked for by the host: leave the search, land on its tab.
  // Already on that tab (outside a search): nothing to do, keep the reader's place.
  const currentTab = useRef({ filter, searchOpen });
  currentTab.current = { filter, searchOpen };
  const selectTopic = useCallback((topicId: string) => {
    // Not a tab right now (an ended event, an unknown id): stay put.
    if (!cfg.feedTopics().some((topic) => topic.id === topicId)) return;
    const now = currentTab.current;
    if (now.filter === topicId && !now.searchOpen) return;
    setSearchOpen(false);
    setSearchTerm("");
    setFilter(topicId);
    hidden.value = 0;
    toListTop(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const requestedTopic = topicRequest?.topicId;
  const requestedAt = topicRequest?.requestedAt;
  useEffect(() => {
    if (!requestedTopic) return;
    if (onGroups) chooseSegment("feed");
    selectTopic(requestedTopic);
    // Keyed on `requestedAt`: the same topic can be asked for twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedAt]);

  const toggleSearch = () => {
    // Search is the feed's: from the Groups side, it brings the feed back.
    if (onGroups) chooseSegment("feed");
    hidden.value = 0;
    setSearchOpen((open) => {
      if (open) setSearchTerm("");
      return !open;
    });
  };

  // Memoized: passed straight through to `renderItem` below, which is itself
  // memoized — an unmemoized callback here would still force `FlatList` to
  // reconcile every visible row on each unrelated re-render (e.g. every 5s
  // new-post poll tick, or a keystroke in the search bar).
  const openThread = useCallback((postId: string) => {
    // Leaving the composer: it must not grab the keyboard back once the sheet closes.
    Keyboard.dismiss();
    setFocusComment(false);
    setActivePostId(postId);
  }, []);
  const openThreadToComment = useCallback((postId: string) => {
    Keyboard.dismiss();
    setFocusComment(true);
    setActivePostId(postId);
  }, []);
  const requestedPost = postRequest?.postId;
  const postRequestedAt = postRequest?.requestedAt;
  useEffect(() => {
    if (requestedPost) openThread(requestedPost);
    // Keyed on `requestedAt`: the same post can be asked for twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postRequestedAt]);

  const openPostMenu = useCallback(
    (post: FeedPost) => {
      if (post.isOwn) {
        const askDelete = () =>
          Alert.alert(
            t("menu.deletePostTitle"),
            t("menu.deletePostBody"),
            [
              { text: t("menu.cancel"), style: "cancel" },
              {
                text: t("menu.delete"),
                style: "destructive",
                onPress: () => deleteContent.mutate({ kind: "post", id: post.id, postId: post.id }),
              },
            ],
            { cancelable: true },
          );
        const pin = pinMenu(post);
        if (pin.length === 0) return askDelete();
        showMenu(post.authorName, [
          ...pin,
          { text: t("menu.delete"), style: "destructive", onPress: askDelete },
          { text: t("menu.cancel"), style: "cancel" },
        ]);
        return;
      }
      showMenu(post.authorName, [
        ...pinMenu(post),
        ...messageMenu.current(post.authorId),
        {
          text: t("menu.reportPost"),
          onPress: () =>
            setReportTarget({
              kind: "post",
              id: post.id,
              authorId: post.authorId,
              authorName: post.authorName,
              authorAdmin: post.authorAdmin,
            }),
        },
        ...(post.authorAdmin
          ? []
          : [
              {
                text: t("menu.blockUser", { name: post.authorName }),
                style: "destructive" as const,
                onPress: () =>
                  Alert.alert(
                    t("menu.blockUserConfirmTitle", { name: post.authorName }),
                    t("menu.blockUserConfirmBody"),
                    [
                      { text: t("menu.cancel"), style: "cancel" },
                      {
                        text: t("menu.block"),
                        style: "destructive",
                        onPress: () => blockUser.mutate({ userId: post.authorId }),
                      },
                    ],
                  ),
              },
            ]),
        { text: t("menu.cancel"), style: "cancel" },
      ]);
    },
    [t, deleteContent, blockUser, pinMenu, showMenu],
  );

  // Memoized so `FlatList` only reconciles the visible window when one of
  // these actually changes, not on every parent re-render (poll ticks,
  // search typing, …). `slots` is out of our control — a host that passes a
  // fresh object literal on every render defeats this, same as any other
  // memoized-child pattern.
  const renderItem = useCallback(
    ({ item }: { item: FeedPost }) => (
      <CommunityPost
        post={item}
        onOpenThread={openThread}
        onPressComment={openThreadToComment}
        onOpenProfile={onOpenProfile}
        onMenu={openPostMenu}
        onPressTopic={selectTopic}
        {...slots}
      />
    ),
    [openThread, openThreadToComment, onOpenProfile, openPostMenu, selectTopic, slots],
  );

  const zones = resolveHeaderZones(header, {
    inbox: !!cfg.modules.inbox && !!onOpenInbox,
    online: !!presenceSettings(cfg),
    messaging: !!messagingSettings(cfg) && !!onOpenMessages,
    groups: !!groups && !!onOpenMessages,
    dms: !!dmsSettings(cfg) && !!onOpenMessages,
  });
  // The row bleeds out so icon glyphs sit flush with the content edge. A logo or the
  // online count first on the left lines up with the first topic tab's label instead;
  // last on the right, with the content edge.
  const startInset = firstTabLabelInset(theme) - theme.spacing(CONTROLS_GUTTER) + EDGE_INSET;
  const renderHeaderItem = (item: FeedHeaderItem, index: number, edge?: "start" | "end") => {
    const inset =
      edge === "start"
        ? { marginLeft: startInset }
        : edge === "end"
          ? { marginRight: EDGE_INSET }
          : null;
    if (typeof item === "object") {
      const height = item.height ?? LOGO_HEIGHT;
      return (
        <Image
          key={index}
          source={item.logo}
          style={[{ height, width: item.width ?? height }, inset]}
          contentFit="contain"
          accessible={!!item.accessibilityLabel}
          accessibilityRole="image"
          accessibilityLabel={item.accessibilityLabel}
        />
      );
    }
    switch (item) {
      case "title":
        return (
          <Text key={index} style={styles.headerTitle} numberOfLines={1} accessibilityRole="header">
            {t("title")}
          </Text>
        );
      case "profile":
        return (
          <PressableScale
            key={index}
            onPress={() => myUid && onOpenProfile(myUid)}
            disabled={!myUid}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={t("a11y.myProfile")}
          >
            <MyAvatar size={32} placement="header" />
          </PressableScale>
        );
      case "inbox":
        return <InboxBell key={index} onPress={onOpenInbox!} />;
      case "messages":
        return <MessagesButton key={index} kind="messages" onPress={() => onOpenMessages!()} />;
      case "groups":
        return (
          <MessagesButton
            key={index}
            kind="groups"
            onPress={() => onOpenMessages!({ tab: "groups" })}
          />
        );
      case "dms":
        return (
          <MessagesButton
            key={index}
            kind="dms"
            onPress={() => onOpenMessages!({ tab: "conversations" })}
          />
        );
      case "online":
        return <OnlinePill key={index} style={inset} />;
      case "search":
        return (
          <PressableScale
            key={index}
            onPress={toggleSearch}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={searchOpen ? t("a11y.closeSearch") : t("a11y.search")}
          >
            {searchOpen ? (
              <icons.close size={22} color={theme.colors.headerText} weight="bold" />
            ) : (
              <icons.search size={22} color={theme.colors.headerText} weight="regular" />
            )}
          </PressableScale>
        );
    }
  };

  // Event topics come and go with the clock: re-read on focus and foreground.
  const liveTopics = useMemo(() => cfg.feedTopics(), [cfg, appActive, isFocused]);
  const topicTabs = useMemo(
    () => [
      { id: "all", label: t("feed.all") },
      ...liveTopics.map((topic) => {
        const style = topicStyles[topic.id];
        return {
          id: topic.id,
          label: t(`topics.${topic.id}`),
          icon: style ? style.icon : topic.adminOnly ? icons.announcement : undefined,
          color: style ? style.color : isEventTopic(topic) ? theme.colors.accent : undefined,
        };
      }),
    ],
    [liveTopics, topicStyles, t, icons, theme],
  );
  // An event that ended while its tab was open: back to "All".
  useEffect(() => {
    if (filter !== "all" && !liveTopics.some((topic) => topic.id === filter)) setFilter("all");
  }, [liveTopics, filter]);

  // Only admins post in an `adminOnly` topic: members get no `+` on its tab.
  const adminTopic = topicFilter != null && cfg.isAdminTopic(topicFilter);
  const canCompose = !adminTopic || myAdmin;

  const list = (
    <Animated.FlatList
      ref={listRef}
      onScroll={onListScroll}
      scrollEventThrottle={16}
      contentInset={insetsTop ? { top: topHeight } : undefined}
      scrollIndicatorInsets={insetsTop ? { top: topHeight, bottom: chromeH } : { bottom: chromeH }}
      automaticallyAdjustContentInsets={false}
      data={posts}
      keyExtractor={(p: FeedPost) => p.id}
      renderItem={renderItem}
      ItemSeparatorComponent={RowSeparator}
      ListEmptyComponent={
        isPending ? (
          <ActivityIndicator color={theme.colors.accent} style={styles.spinner} />
        ) : isError ? (
          <Text style={styles.stateText}>{t("feed.unreachableRetry")}</Text>
        ) : (
          <Text style={styles.stateText}>
            {searchActive
              ? t("feed.noSearchResults")
              : adminTopic
                ? t("feed.adminTopicEmpty")
                : t("feed.empty")}
          </Text>
        )
      }
      ListFooterComponent={
        hasNextPage ? (
          <PressableScale onPress={loadMore} style={styles.loadMore}>
            {isFetchingNextPage ? (
              <ActivityIndicator size="small" color={theme.colors.accent} />
            ) : (
              <Text style={styles.loadMoreText}>{t("feed.loadMore")}</Text>
            )}
          </PressableScale>
        ) : null
      }
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          onRefresh={pullToRefresh}
          tintColor={theme.colors.accent}
          progressViewOffset={topHeight}
        />
      }
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      // Room for the `+` button under the last post. The host's
      // container clears the bottom safe area (and its tab bar).
      contentContainerStyle={{
        paddingTop: insetsTop ? 0 : topHeight,
        paddingBottom: chromeH + (composeButton ? FAB_SIZE : 0) + theme.spacing(8),
      }}
    />
  );

  return (
    <GroupLinkContext.Provider value={groupLink}>
      <ImageViewerHost>
        <View
          style={styles.root}
          onLayout={
            sharedBackground
              ? (e) => {
                  const { width, height } = e.nativeEvent.layout;
                  setScreenSize({ width, height });
                }
              : undefined
          }
        >
          <ScreenBackground />
          {/* The list comes before the top bar (drawn over it by `zIndex`): a native
          tab bar follows the screen's first scroll view, and the topic tabs hold one.
          Kept mounted (hidden) on the Groups side: the feed keeps its place. */}
          <View style={[styles.listWrap, onGroups && styles.gone]}>
            {wrapList ? wrapList(list) : list}
            {newCount > 0 && (
              <Animated.View style={[styles.newPill, pillStyle]}>
                <PressableScale onPress={showNewPosts} style={styles.newPillButton}>
                  <Text style={styles.newPillText}>{t("feed.newPosts", { count: newCount })}</Text>
                </PressableScale>
              </Animated.View>
            )}
            {composeButton && !searchOpen && canCompose && (
              <Animated.View style={[styles.fab, { bottom: chromeH + theme.spacing(4) }, fabStyle]}>
                <PressableScale
                  onPress={openComposer}
                  style={styles.fabButton}
                  accessibilityRole="button"
                  accessibilityLabel={t("feed.compose")}
                >
                  <icons.add size={26} color={theme.colors.textInverse} weight="bold" />
                </PressableScale>
              </Animated.View>
            )}
          </View>
          {onGroups && (
            <GroupsHome
              topInset={groupsTop}
              bottomInset={chromeH}
              onOpenGroup={(groupId, preview) => onOpenMessages!({ groupId, preview })}
              onOpenExplore={onOpenExplore!}
              beforeJoinGroup={gate}
              beforeCreate={beforeCompose}
            />
          )}
          <Animated.View
            style={[
              styles.top,
              ownBackground?.color != null && { backgroundColor: ownBackground.color },
              sharedBackground && styles.topClipped,
              topStyle,
            ]}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              // The Groups side's shorter bar (no topic tabs) leaves the hidden feed's
              // inset alone, so the feed comes back exactly where it was.
              if (onGroups) return setGroupsTop(h);
              if (h === topH.value) return;
              const first = topH.value === 0;
              topH.value = h;
              setTopHeight(h);
              // iOS: the inset only starts applying now; land on the first post.
              if (first && insetsTop)
                listRef.current?.scrollToOffset({ offset: -h, animated: false });
            }}
          >
            {sharedBackground && screenSize && (
              <Animated.View
                style={[styles.stillBackground, screenSize, stillStyle]}
                pointerEvents="none"
              >
                <ScreenBackground />
              </Animated.View>
            )}
            {ownBackground?.image != null && (
              <Image
                source={ownBackground.image}
                style={StyleSheet.absoluteFill}
                contentFit={ownBackground.contentFit ?? "cover"}
                pointerEvents="none"
              />
            )}
            {statusInset > 0 && <View style={{ height: statusInset }} />}
            <View style={styles.controls}>
              {zones.visible && (
                <View style={styles.headerRow}>
                  <View style={styles.headerSide}>
                    {zones.left.map((item, i) =>
                      renderHeaderItem(item, i, i === 0 ? "start" : undefined),
                    )}
                  </View>
                  {zones.center.length > 0 && (
                    <View style={styles.headerCenter}>
                      {zones.center.map((item, i) => renderHeaderItem(item, i))}
                    </View>
                  )}
                  <View style={[styles.headerSide, styles.headerSideRight]}>
                    {zones.right.map((item, i) =>
                      renderHeaderItem(item, i, i === zones.right.length - 1 ? "end" : undefined),
                    )}
                  </View>
                </View>
              )}
              {segmented && <HomeSegments segment={segment} onSelect={chooseSegment} />}
            </View>

            {/* Search bar and topic tabs share one fixed-height slot, so toggling
          between them never shifts the feed. The Groups side has neither. */}
            {!onGroups && (
              <View style={styles.switchRow}>
                {searchOpen ? (
                  <View style={styles.searchSlot}>
                    <View style={styles.searchBar}>
                      <icons.search size={16} color={theme.colors.textFaint} weight="regular" />
                      <TextInput
                        ref={searchInputRef}
                        value={searchTerm}
                        onChangeText={setSearchTerm}
                        placeholder={t("feed.searchPlaceholder")}
                        placeholderTextColor={theme.colors.textFaint}
                        autoFocus
                        returnKeyType="search"
                        style={styles.searchInput}
                      />
                      {searchTerm.length > 0 && (
                        <Pressable
                          hitSlop={10}
                          onPress={clearSearch}
                          style={styles.clearButton}
                          accessibilityRole="button"
                          accessibilityLabel={t("a11y.clearSearch")}
                        >
                          <icons.close size={12} color={theme.colors.surface} weight="bold" />
                        </Pressable>
                      )}
                    </View>
                  </View>
                ) : (
                  <TopicTabs tabs={topicTabs} selected={filter} onSelect={setFilter} />
                )}
              </View>
            )}
          </Animated.View>
          {/* `header.topInset`: the status bar strip stays put; the bar slides under it. */}
          {statusInset > 0 && (
            <View
              pointerEvents="none"
              style={[
                styles.statusCap,
                { height: statusInset },
                ownBackground?.color != null && { backgroundColor: ownBackground.color },
              ]}
            >
              {sharedBackground && screenSize && (
                <View style={[styles.stillBackground, screenSize]}>
                  <ScreenBackground />
                </View>
              )}
              {ownBackground?.image != null && (
                <Image
                  source={ownBackground.image}
                  style={[styles.stillBackground, { right: 0, height: topHeight }]}
                  contentFit={ownBackground.contentFit ?? "cover"}
                />
              )}
            </View>
          )}

          <ThreadSheet
            postId={activePostId}
            focusComment={focusComment}
            onClose={() => setActivePostId(null)}
            onOpenProfile={onOpenProfile}
            onPressTopic={selectTopic}
            onOpenMessages={onOpenMessages}
            slots={slots}
            beforeSubmitComment={beforeSubmitComment}
          />
          <ComposerSheet
            visible={composerOpen}
            defaultTopic={canCompose ? topicFilter : undefined}
            onClose={() => {
              setComposerOpen(false);
              setComposeSeed(null);
            }}
            initialAttachment={composeSeed?.attachment}
            initialText={composeSeed?.text}
            onModerationRejected={() => setNotice("rejected")}
            onPublishFailed={() => setNotice("network")}
          />
          <RulesSheet
            visible={rulesVisible}
            onAccepted={() => {
              if (rulesAnswer.current) rulesAnswer.current.accepted = true;
              setRulesVisible(false);
            }}
            onClose={() => setRulesVisible(false)}
            onDismissed={() => {
              const answer = rulesAnswer.current;
              rulesAnswer.current = null;
              answer?.resolve(answer.accepted);
            }}
          />
          <ReportSheet
            visible={reportTarget !== null}
            target={reportTarget}
            onClose={() => setReportTarget(null)}
          />
          {notice && <NoticeCard kind={notice} onDismiss={() => setNotice(null)} />}
          {menuSheet}
        </View>
      </ImageViewerHost>
    </GroupLinkContext.Provider>
  );
}

/** The hairline between two posts of the flat feed. */
function RowSeparator() {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.rowSeparator} />;
}

/**
 * The inbox entry point, with an unread dot — the only badge the SDK renders
 * itself (`useUnreadNotificationCount`). Its own component so the inbox query
 * only runs when the inbox module is on and the host wired `onOpenInbox`.
 */
function InboxBell({ onPress }: { onPress: () => void }) {
  const theme = useCommunityTheme();
  const t = useT();
  const icons = useCommunityIcons();
  const styles = useThemedStyles(makeStyles);
  const unread = useUnreadNotificationCount();
  return (
    <PressableScale
      onPress={onPress}
      style={styles.iconButton}
      accessibilityRole="button"
      accessibilityLabel={t("inbox.title")}
    >
      <icons.bell size={22} color={theme.colors.headerText} weight="regular" />
      {unread > 0 && <View style={styles.bellDot} />}
    </PressableScale>
  );
}

/** A `messages` / `groups` header item, with the unread badge per `messaging.badge`. Its
 * own component so the badge query only runs when the item shows. */
function MessagesButton({
  kind,
  onPress,
}: {
  kind: "messages" | "groups" | "dms";
  onPress: () => void;
}) {
  const theme = useCommunityTheme();
  const t = useT();
  const icons = useCommunityIcons();
  const styles = useThemedStyles(makeStyles);
  const badge = useMessagingBadge(kind);
  const Icon = kind === "groups" ? icons.groups : icons.messages;
  const label = t(
    kind === "groups" ? "groups.home.groups" : kind === "dms" ? "a11y.dms" : "messages.title",
  );
  return (
    <PressableScale
      onPress={onPress}
      style={styles.iconButton}
      accessibilityRole="button"
      accessibilityLabel={
        badge.count > 0 ? `${label}, ${t("messages.unread", { count: badge.count })}` : label
      }
    >
      <Icon size={22} color={theme.colors.headerText} weight="regular" />
      {badge.count > 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText}>{badge.count > 99 ? "99+" : badge.count}</Text>
        </View>
      ) : (
        badge.dot && <View style={styles.bellDot} />
      )}
    </PressableScale>
  );
}

/** The "Feed | Groups" selector (validated mockup A): full width under the header, the
 * Groups side carrying the unread count of the groups I follow. */
function HomeSegments({
  segment,
  onSelect,
}: {
  segment: HomeSegment;
  onSelect: (segment: HomeSegment) => void;
}) {
  const t = useT();
  const styles = useThemedStyles(makeStyles);
  const conversations = useConversations().data;
  const unread = (conversations ?? [])
    .filter((c) => c.kind === "group" && c.notify)
    .reduce((n, c) => n + c.unread, 0);
  return (
    <SegmentedTabs
      items={[
        { key: "feed", label: t("groups.home.feed"), count: 0 },
        { key: "groups", label: t("groups.home.groups"), count: unread },
      ]}
      selected={segment}
      onSelect={onSelect}
      style={styles.segments}
    />
  );
}

/** Minimum touch target (Apple HIG / Material: 44pt / 48dp). */
const ICON_TARGET = 44;
/** The header's side gutter, in theme spacing units. */
const CONTROLS_GUTTER = 5;
/** How far the header row bleeds past the content edge (half an icon's padding). */
const EDGE_INSET = (ICON_TARGET - 22) / 2;
/** The search bar that takes the topic tabs' slot. */
const CONTROL_HEIGHT = 40;
const FAB_SIZE = 56;
/** A header logo's default height (and width, for a square mark). */
const LOGO_HEIGHT = 32;

function makeStyles(theme: CommunityTheme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.colors.background, overflow: "hidden" },
    top: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
      backgroundColor: theme.colors.background,
    },
    topClipped: { overflow: "hidden" },
    stillBackground: { position: "absolute", top: 0, left: 0 },
    statusCap: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 2,
      overflow: "hidden",
      backgroundColor: theme.colors.background,
    },
    controls: { paddingHorizontal: theme.spacing(CONTROLS_GUTTER), paddingTop: theme.spacing(1) },
    // Icons sit flush with the content edge; each keeps a 44pt target.
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: ICON_TARGET,
      marginHorizontal: -EDGE_INSET,
    },
    // Both sides flex equally, so the center zone stays centered.
    headerSide: { flex: 1, flexDirection: "row", alignItems: "center", gap: theme.spacing(1) },
    headerCenter: {
      flexShrink: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing(2),
    },
    headerSideRight: { justifyContent: "flex-end" },
    headerTitle: {
      flexShrink: 1,
      paddingHorizontal: EDGE_INSET,
      ...theme.typography.title,
      color: theme.colors.headerText,
    },
    iconButton: {
      width: ICON_TARGET,
      height: ICON_TARGET,
      alignItems: "center",
      justifyContent: "center",
    },
    bellDot: {
      position: "absolute",
      top: 10,
      right: 10,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: theme.colors.accent,
      borderWidth: 1.5,
      borderColor: theme.colors.background,
    },
    countBadge: {
      position: "absolute",
      top: 6,
      right: 4,
      minWidth: 17,
      height: 17,
      borderRadius: 9,
      paddingHorizontal: 4,
      backgroundColor: theme.colors.danger,
      borderWidth: 1.5,
      borderColor: theme.colors.background,
      alignItems: "center",
      justifyContent: "center",
    },
    countBadgeText: {
      ...theme.typography.caption,
      fontSize: 10,
      lineHeight: 12,
      fontFamily: theme.fonts.bold,
      fontWeight: theme.fontWeights.bold,
      color: theme.colors.textInverse,
      fontVariant: ["tabular-nums"],
    },
    segments: { marginTop: theme.spacing(1), marginBottom: theme.spacing(2.5) },
    switchRow: {
      // The border sits inside the height: without its share the tab row
      // overflows by a hairline and scrolls vertically.
      height: TABS_ROW_HEIGHT + StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.hairline,
    },
    searchSlot: { flex: 1, justifyContent: "center", paddingHorizontal: theme.spacing(5) },
    searchBar: {
      height: CONTROL_HEIGHT,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing(2),
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: theme.radius.pill,
      paddingHorizontal: theme.spacing(3.5),
    },
    searchInput: {
      flex: 1,
      ...theme.typography.body,
      color: theme.colors.textPrimary,
      padding: 0,
      ...noFocusRing,
    },
    clearButton: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: theme.colors.textFaint,
      alignItems: "center",
      justifyContent: "center",
    },
    listWrap: { flex: 1, position: "relative" },
    gone: { display: "none" },
    rowSeparator: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.hairline },
    spinner: { marginTop: theme.spacing(8) },
    stateText: {
      ...theme.typography.meta,
      color: theme.colors.textMuted,
      textAlign: "center",
      marginTop: theme.spacing(8),
      marginBottom: theme.spacing(2),
    },
    loadMore: {
      alignSelf: "center",
      backgroundColor: theme.colors.surfaceMuted,
      borderRadius: theme.radius.pill,
      paddingVertical: theme.spacing(2.5),
      paddingHorizontal: theme.spacing(5),
      borderWidth: 1,
      borderColor: theme.colors.border,
      marginTop: theme.spacing(1),
      marginBottom: theme.spacing(3),
      minWidth: 96,
      alignItems: "center",
    },
    loadMoreText: {
      ...theme.typography.meta,
      fontFamily: theme.fonts.medium,
      fontWeight: theme.fontWeights.medium,
      color: theme.colors.textMuted,
    },
    // Positioned under the top bar as it slides (`pillStyle`).
    newPill: { position: "absolute", alignSelf: "center", zIndex: 1 },
    newPillButton: {
      backgroundColor: theme.colors.accent,
      borderRadius: theme.radius.pill,
      paddingVertical: theme.spacing(2),
      paddingHorizontal: theme.spacing(4.5),
      ...theme.shadow,
    },
    // Aligned with the rows' content edge, above the host's bottom bar
    // (`bottomChrome`) or the host's container edge.
    fab: { position: "absolute", right: theme.spacing(4) },
    fabButton: {
      width: FAB_SIZE,
      height: FAB_SIZE,
      borderRadius: FAB_SIZE / 2,
      backgroundColor: theme.colors.accent,
      alignItems: "center",
      justifyContent: "center",
      ...theme.shadow,
    },
    newPillText: {
      ...theme.typography.meta,
      fontFamily: theme.fonts.bold,
      fontWeight: theme.fontWeights.bold,
      color: theme.colors.textInverse,
    },
  });
}
