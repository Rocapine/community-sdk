// React Query hooks over the messaging, groups and dms services. Every query and
// subscription is off unless its module (messaging: groups or dms) is on and a backend
// is configured: the services throw when it is off.

import {
  focusManager,
  hashKey,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  dmsSettings,
  groupsSettings,
  messagingSettings,
  type ResolvedCommunityConfig,
} from "./config";
import {
  acceptRequest,
  blockAndReportRequest,
  declineRequest,
  fetchAcceptsDms,
  fetchDmFlags,
  fetchDmRequests,
  fetchPeerRead,
  searchMembers,
  setAcceptsDms,
  startDm,
} from "./dms-service";
import { COMMUNITY_EVENTS, emitEvent } from "./events";
import {
  GROUP_MEMBERS_PAGE_SIZE,
  GROUPS_PAGE_SIZE,
  createGroup,
  deleteGroup,
  editGroup,
  fetchGroup,
  fetchGroupMembers,
  fetchGroupOnlineCounts,
  fetchGroupRemovals,
  joinGroup,
  leaveGroup,
  readmitMember,
  removeMember,
  searchGroups,
  setGroupNotify,
} from "./groups-service";
import { isOptimistic, ownAuthorFields, useMyUid } from "./hooks";
import {
  CONVERSATIONS_KEY,
  DMS_KEY,
  DM_REQUESTS_KEY,
  GROUPS_KEY,
  MESSAGES_KEY,
  GROUPS_SEARCH_KEY,
  UNREAD_MESSAGES_KEY,
  groupKey,
  dmFlagKey,
  groupMembersKey,
  memberSearchKey,
  messagesKey,
  peerReadKey,
} from "./keys";
import { readerLocale } from "./locale";
import {
  MESSAGES_PAGE_SIZE,
  deleteMessage,
  editMessage,
  fetchAccountLinked,
  fetchConversations,
  fetchMessages,
  markConversationRead,
  sendMessage,
  setMessageLike,
  translateMessage,
  unreadFollowedMessages,
  type SendMessageInput,
} from "./messaging-service";
import type { ChatMessage, CommunityProfile, Conversation, Group } from "./models";
import { createOnlineBatcher } from "./presence";
import { PRESENCE_POLL_MS } from "./presence-hooks";
import { useCommunityConfig } from "./provider";
import { CHANGE_DEBOUNCE_MS, sendTyping, subscribeConversation, subscribeDms } from "./realtime";

export const TYPING_TTL_MS = 5000;
// Like the inbox: the badge stays honest while the app is open, even without push.
const BADGE_POLL_MS = 120_000;
const ACCOUNT_LINKED_KEY = ["community", "accountLinked"] as const;

type MessageCursor = { createdAt: string; id: string };
export type MessagesData = InfiniteData<ChatMessage[], MessageCursor | undefined>;

const messagingEnabled = (cfg: ResolvedCommunityConfig) =>
  messagingSettings(cfg) !== null && cfg.supabase !== null;
export const groupsEnabled = (cfg: ResolvedCommunityConfig) =>
  groupsSettings(cfg) !== null && cfg.supabase !== null;
const dmsEnabled = (cfg: ResolvedCommunityConfig) =>
  dmsSettings(cfg) !== null && cfg.supabase !== null;

// ============ CONVERSATIONS & BADGE ============

export function conversationsQueryOptions(cfg: ResolvedCommunityConfig) {
  return {
    queryKey: CONVERSATIONS_KEY,
    queryFn: () => fetchConversations(cfg),
    enabled: messagingEnabled(cfg),
    staleTime: 30_000,
    refetchInterval: BADGE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  };
}

export function unreadMessagesQueryOptions(cfg: ResolvedCommunityConfig) {
  return {
    ...conversationsQueryOptions(cfg),
    queryKey: UNREAD_MESSAGES_KEY,
    queryFn: () => unreadFollowedMessages(cfg),
  };
}

export function accountLinkedQueryOptions(cfg: ResolvedCommunityConfig) {
  return {
    queryKey: ACCOUNT_LINKED_KEY,
    queryFn: () => fetchAccountLinked(cfg),
    enabled: messagingEnabled(cfg),
    staleTime: 60_000,
    retry: 1,
  };
}

/** My pending requests, my conversations and the badge: what a DM change can move. */
const invalidateDms = (queryClient: QueryClient) =>
  Promise.all(
    [DM_REQUESTS_KEY, CONVERSATIONS_KEY, UNREAD_MESSAGES_KEY].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );

/** One DM subscription per query client and member, however many hooks watch it. */
const dmsWatchers = new WeakMap<QueryClient, { uid: string; users: number; stop(): void }>();

/** The subscription behind `useDmsLive`, split out so it can be driven without React:
 * the server's `changed` on my own channel (dms/005) refetches my pending requests, my
 * conversations and the badge, once per event however many watchers (the badge, the
 * list, the requests) are mounted. `uid`: the signed-in member (nothing until known).
 * Nothing with dms off. Returns the unsubscribe. */
export function watchDms(
  cfg: ResolvedCommunityConfig,
  queryClient: QueryClient,
  uid: string | null,
): () => void {
  if (!dmsEnabled(cfg) || !uid) return () => {};
  let w = dmsWatchers.get(queryClient);
  if (!w || w.uid !== uid) {
    w = { uid, users: 0, stop: subscribeDms(cfg, uid, () => void invalidateDms(queryClient)) };
    dmsWatchers.set(queryClient, w);
  }
  const own = w;
  own.users++;
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (--own.users > 0) return;
    if (dmsWatchers.get(queryClient) === own) dmsWatchers.delete(queryClient);
    own.stop();
  };
}

/** Keeps my DM requests, conversations and badge live while mounted (`watchDms`),
 * on the channel of whoever is signed in (an account switch resubscribes). */
export function useDmsLive(): void {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  const uid = useMyUid();
  useEffect(() => watchDms(cfg, queryClient, uid), [cfg, queryClient, uid]);
}

/** My active conversations, latest activity first. Live for DMs (`useDmsLive`). */
export function useConversations() {
  useDmsLive();
  return useQuery(conversationsQueryOptions(useCommunityConfig()));
}

/** False only when the accounts module is installed and I have no linked account;
 * null until known. */
export function useAccountLinked(): boolean | null {
  const opts = accountLinkedQueryOptions(useCommunityConfig());
  const data = useQuery(opts).data;
  return opts.enabled && data !== undefined ? data : null;
}

/** What a header badge counts: everything (`messages`, the Messages page), or only what
 * its button opens (`dms`, `groups`), so a group message never lights the DMs button. */
export type MessagingBadgeScope = "messages" | "dms" | "groups";

/** The header badge per `messaging.badge`. A muted group (notify off) never lights
 * `followed` or `dot`. DMs and pending requests always count: the backend's followed
 * count has them, `all` adds `pendingRequests`. A `dms` or `groups` scope counts from
 * the conversation list, the `dms` one adding `pendingRequests` in every mode. */
export function messagingBadge(
  badge: "followed" | "all" | "dot",
  followedUnread: number | undefined,
  conversations: Conversation[] | undefined,
  pendingRequests = 0,
  scope: MessagingBadgeScope = "messages",
): { count: number; dot: boolean } {
  if (scope !== "messages") {
    const kind = scope === "dms" ? "dm" : "group";
    const count =
      (conversations ?? [])
        .filter((c) => c.kind === kind && (badge === "all" || c.kind === "dm" || c.notify))
        .reduce((n, c) => n + c.unread, 0) + (scope === "dms" ? pendingRequests : 0);
    return badge === "dot" ? { count: 0, dot: count > 0 } : { count, dot: false };
  }
  if (badge === "all")
    return {
      count: (conversations ?? []).reduce((n, c) => n + c.unread, 0) + pendingRequests,
      dot: false,
    };
  if (badge === "dot") return { count: 0, dot: (followedUnread ?? 0) > 0 };
  return { count: followedUnread ?? 0, dot: false };
}

/** The badge's queries: only those `messaging.badge` and the scope read are enabled (DM
 * requests: with dms, and `all` or the `dms` scope only). */
export function messagingBadgeQueries(
  cfg: ResolvedCommunityConfig,
  scope: MessagingBadgeScope = "messages",
) {
  const badge = messagingSettings(cfg)?.badge ?? "followed";
  const followed = unreadMessagesQueryOptions(cfg);
  const all = conversationsQueryOptions(cfg);
  const requests = dmRequestsQueryOptions(cfg);
  const scoped = scope !== "messages";
  return {
    badge,
    on: all.enabled,
    followed: { ...followed, enabled: followed.enabled && badge !== "all" && !scoped },
    all: { ...all, enabled: all.enabled && (badge === "all" || scoped) },
    requests: {
      ...requests,
      enabled: requests.enabled && scope !== "groups" && (badge === "all" || scope === "dms"),
    },
  };
}

export function useMessagingBadge(scope: MessagingBadgeScope = "messages"): {
  count: number;
  dot: boolean;
} {
  useDmsLive();
  const q = messagingBadgeQueries(useCommunityConfig(), scope);
  const f = useQuery(q.followed).data;
  const c = useQuery(q.all).data;
  const r = useQuery(q.requests).data;
  // A disabled query keeps its cached data: answer the module-off case here.
  return q.on
    ? messagingBadge(q.badge, f, c, q.requests.enabled ? (r?.length ?? 0) : 0, scope)
    : { count: 0, dot: false };
}

// ============ MESSAGES ============

const cursorOf = (page: ChatMessage[]): MessageCursor | undefined => {
  const last = [...page].reverse().find((m) => !isOptimistic(m));
  // The raw createdAt string: a Date round trip would drop its microseconds.
  return last ? { createdAt: last.createdAt, id: last.id } : undefined;
};

export function messagesQueryOptions(cfg: ResolvedCommunityConfig, conversationId: string | null) {
  return {
    queryKey: messagesKey(conversationId ?? "none"),
    queryFn: ({ pageParam }: { pageParam: MessageCursor | undefined }) =>
      fetchMessages(cfg, conversationId!, pageParam ? { before: pageParam } : {}),
    initialPageParam: undefined as MessageCursor | undefined,
    // A short first page is the whole conversation. Later pages may have lost rows to a
    // refresh (see mergeNewest), so only an empty one ends the history.
    getNextPageParam: (lastPage: ChatMessage[], allPages: ChatMessage[][]) =>
      (allPages.length === 1 ? lastPage.length >= MESSAGES_PAGE_SIZE : lastPage.length > 0)
        ? cursorOf(lastPage)
        : undefined,
    enabled: messagingEnabled(cfg) && !!conversationId,
    staleTime: 30_000,
    retry: 1,
  };
}

/** a before b in the conversation's order (created_at, id). */
const older = (a: ChatMessage, b: ChatMessage) =>
  a.createdAt < b.createdAt || (a.createdAt === b.createdAt && a.id < b.id);

/** Replaces the newest page with `fresh` (the conversation's newest page as the server
 * reads it now): rows it no longer returns (hidden, deleted by an admin) disappear,
 * changed ones update. Older pages keep only what is older than `fresh`, and only when
 * `fresh` reaches the cache: after a long disconnect a full page of newer messages would
 * leave a hole, so the history restarts from `fresh`. A message being sent stays on top. */
export function mergeNewest(data: MessagesData, fresh: ChatMessage[]): MessagesData {
  const sending = (data.pages[0] ?? []).filter(isOptimistic);
  const oldest = fresh[fresh.length - 1];
  const complete = fresh.length < MESSAGES_PAGE_SIZE;
  const cachedNewest = (data.pages[0] ?? []).find((m) => !isOptimistic(m));
  const overlaps = !!oldest && !!cachedNewest && !older(cachedNewest, oldest);
  const pages = [[...sending, ...fresh]];
  const pageParams: (MessageCursor | undefined)[] = [undefined];
  if (!complete && oldest && overlaps)
    data.pages.forEach((page, i) => {
      const rest = page.filter((m) => !isOptimistic(m) && older(m, oldest));
      if (rest.length > 0) {
        pages.push(rest);
        pageParams.push(data.pageParams[i]);
      }
    });
  return { pages, pageParams };
}

/** Refetches a loaded conversation's newest page and merges it in. Fail-soft: the next
 * change, rejoin or focus tries again. */
export async function refreshNewestMessages(
  cfg: ResolvedCommunityConfig,
  queryClient: QueryClient,
  conversationId: string,
): Promise<void> {
  const key = messagesKey(conversationId);
  if (!queryClient.getQueryData(key)) return; // the first load is still to come
  // A page load in flight would overwrite the merge with the pages it started from: wait.
  if (queryClient.isFetching({ queryKey: key }) > 0) {
    setTimeout(
      () => void refreshNewestMessages(cfg, queryClient, conversationId),
      CHANGE_DEBOUNCE_MS,
    );
    return;
  }
  let fresh: ChatMessage[];
  try {
    fresh = await fetchMessages(cfg, conversationId);
  } catch {
    return;
  }
  queryClient.setQueryData<MessagesData>(key, (d) => (d ? mergeNewest(d, fresh) : d));
}

/** A conversation's messages, newest page first (`pages[0][0]` is the newest message),
 * live while mounted: a Realtime change refetches the newest page, and the badge. `dm`:
 * the conversation is a DM (see `subscribeConversation`). */
export function useMessages(conversationId: string | null, { dm = false }: { dm?: boolean } = {}) {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  const opts = messagesQueryOptions(cfg, conversationId);
  const query = useInfiniteQuery(opts);
  const live = opts.enabled;
  useEffect(() => {
    if (!live || !conversationId) return;
    return subscribeConversation(
      cfg,
      conversationId,
      {
        onChange: () => {
          void refreshNewestMessages(cfg, queryClient, conversationId);
          void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
          void queryClient.invalidateQueries({ queryKey: UNREAD_MESSAGES_KEY });
        },
        onTyping: () => {},
        // The member count, and for a member just removed the removed state; in a DM, a
        // block or an unblock (dms/004): the list's peer and my pending requests.
        onMembers: () => {
          void invalidateGroup(queryClient, conversationId);
          void queryClient.invalidateQueries(
            { queryKey: DM_REQUESTS_KEY },
            { cancelRefetch: false },
          );
        },
      },
      { dm },
    );
  }, [cfg, queryClient, conversationId, live, dm]);
  return query;
}

/** Applies `fn` to every cached message of a conversation (null drops it). */
function mapMessages(
  queryClient: QueryClient,
  conversationId: string,
  fn: (m: ChatMessage) => ChatMessage | null,
) {
  queryClient.setQueryData<MessagesData>(messagesKey(conversationId), (d) =>
    d
      ? {
          ...d,
          pages: d.pages.map((p) =>
            p.flatMap((m) => {
              const r = fn(m);
              return r ? [r] : [];
            }),
          ),
        }
      : d,
  );
}

const conversationKind = (queryClient: QueryClient, id: string) =>
  queryClient.getQueryData<Conversation[]>(CONVERSATIONS_KEY)?.find((c) => c.id === id)?.kind ??
  "group";

export type SendMessageContext = { tempId: string; draft: SendMessageInput };

/** The options behind `useSendMessage`, split out so they can be driven without React.
 * The message shows at once (`id = "optimistic-…"`, `imagePath` = the local uri); on
 * any error it is removed and the draft comes back as `context.draft` in `onError`. */
export function sendMessageMutationOptions(
  cfg: ResolvedCommunityConfig,
  queryClient: QueryClient,
): UseMutationOptions<ChatMessage, Error, SendMessageInput, SendMessageContext> {
  return {
    onMutate: async (draft) => {
      const key = messagesKey(draft.conversationId);
      // Cancelling the first load would leave the conversation empty: only a refetch.
      if (queryClient.getQueryData(key)) await queryClient.cancelQueries({ queryKey: key });
      const tempId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const target = draft.replyToId
        ? queryClient
            .getQueryData<MessagesData>(key)
            ?.pages.flat()
            .find((m) => m.id === draft.replyToId)
        : undefined;
      const optimistic: ChatMessage = {
        id: tempId,
        conversationId: draft.conversationId,
        authorId: ownAuthorFields(queryClient).authorId,
        body: draft.body ?? null,
        imagePath: draft.imageUri ?? null,
        attachment: draft.attachment ?? null,
        replyTo: draft.replyToId
          ? {
              id: draft.replyToId,
              authorId: target?.authorId ?? "",
              body: target?.status === "visible" ? target.body : null,
              deleted: !!target && (target.status === "deleted" || target.status === "hidden"),
            }
          : null,
        status: "visible",
        deletedBy: null,
        editedAt: null,
        createdAt: new Date().toISOString(),
        likeCount: 0,
        likedByMe: false,
      };
      queryClient.setQueryData<MessagesData>(key, (d) =>
        d ? { ...d, pages: [[optimistic, ...(d.pages[0] ?? [])], ...d.pages.slice(1)] } : d,
      );
      return { tempId, draft };
    },
    mutationFn: (draft) => sendMessage(cfg, draft),
    onSuccess: (message, draft, context) => {
      // A refresh may have brought the real row already: the placeholder takes its place.
      const hasTemp = !!queryClient
        .getQueryData<MessagesData>(messagesKey(draft.conversationId))
        ?.pages.some((p) => p.some((m) => m.id === context.tempId));
      mapMessages(queryClient, draft.conversationId, (m) =>
        m.id === context.tempId ? message : hasTemp && m.id === message.id ? null : m,
      );
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
      emitEvent(cfg, COMMUNITY_EVENTS.messageSent, {
        conversationId: draft.conversationId,
        messageId: message.id,
        kind: conversationKind(queryClient, draft.conversationId),
        hasImage: !!draft.imageUri,
        hasAttachment: !!draft.attachment,
        isReply: !!draft.replyToId,
      });
    },
    onError: (_error, draft, context) => {
      if (context)
        mapMessages(queryClient, draft.conversationId, (m) => (m.id === context.tempId ? null : m));
    },
  };
}

export function useSendMessage() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation(sendMessageMutationOptions(cfg, queryClient));
}

type MessageRef = { conversationId: string; messageId: string };

export function useEditMessage() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, body }: MessageRef & { body: string }) =>
      editMessage(cfg, messageId, body),
    onSuccess: (message, { conversationId, messageId }) => {
      mapMessages(queryClient, conversationId, (m) => (m.id === messageId ? message : m));
      emitEvent(cfg, COMMUNITY_EVENTS.messageEdited, { conversationId, messageId });
    },
  });
}

/** What a delete leaves, as `delete_message` does it: my own message ⇒ the author's
 * placeholder; an app admin on another's ⇒ hidden, gone from the list (null); a group
 * creator on another's ⇒ the creator's placeholder. */
export function afterDelete(m: ChatMessage, me: string, meAdmin: boolean): ChatMessage | null {
  if (m.authorId !== me && meAdmin) return null;
  return {
    ...m,
    status: "deleted",
    body: null,
    imagePath: null,
    attachment: null,
    deletedBy: m.authorId === me ? "author" : "creator",
  };
}

/** Deletes my message, or another's as the group creator / an admin. */
export function useDeleteMessage() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId }: MessageRef) => deleteMessage(cfg, messageId),
    onSuccess: (_data, { conversationId, messageId }) => {
      const { authorId: me, authorAdmin } = ownAuthorFields(queryClient);
      mapMessages(queryClient, conversationId, (m) => {
        if (m.id === messageId) return afterDelete(m, me, authorAdmin);
        if (m.replyTo?.id === messageId)
          return { ...m, replyTo: { ...m.replyTo, body: null, deleted: true } };
        return m;
      });
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
      emitEvent(cfg, COMMUNITY_EVENTS.messageDeleted, { conversationId, messageId });
    },
  });
}

/** Optimistic like toggle on the conversation's cache. */
export function useToggleMessageLike() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, liked }: MessageRef & { liked: boolean }) =>
      setMessageLike(cfg, messageId, liked),
    onMutate: async ({ conversationId, messageId, liked }) => {
      const key = messagesKey(conversationId);
      const previous = queryClient.getQueryData<MessagesData>(key);
      if (previous) await queryClient.cancelQueries({ queryKey: key });
      mapMessages(queryClient, conversationId, (m) =>
        m.id === messageId && m.likedByMe !== liked
          ? { ...m, likedByMe: liked, likeCount: Math.max(0, m.likeCount + (liked ? 1 : -1)) }
          : m,
      );
      return { previous };
    },
    onError: (_e, { conversationId }, context) => {
      if (context?.previous)
        queryClient.setQueryData(messagesKey(conversationId), context.previous);
    },
    onSuccess: (_data, { conversationId, messageId, liked }) => {
      if (liked) emitEvent(cfg, COMMUNITY_EVENTS.messageLiked, { conversationId, messageId });
    },
  });
}

/** A message in the reader's locale; resolves to the translated text. */
export function useTranslateMessage() {
  const cfg = useCommunityConfig();
  return useMutation({
    mutationFn: ({ messageId }: MessageRef) =>
      translateMessage(cfg, messageId, readerLocale(cfg) ?? cfg.host.getLocale()),
    onSuccess: (_text, { conversationId, messageId }) =>
      emitEvent(cfg, COMMUNITY_EVENTS.messageTranslated, { conversationId, messageId }),
  });
}

/** While mounted and `active`: marks the conversation read now, on each new message, and
 * whenever the app comes back to the foreground. `active`: the chat screen has the focus
 * (pass the navigator's `useIsFocused()`), so a chat covered by another screen stays unread. */
export function useMarkConversationRead(conversationId: string | null, active = true): void {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  const enabled = messagingEnabled(cfg) && !!conversationId && active;
  useEffect(() => {
    if (!enabled || !conversationId) return;
    const key = messagesKey(conversationId);
    const hash = hashKey(key);
    const newest = () =>
      queryClient.getQueryData<MessagesData>(key)?.pages[0]?.find((m) => !isOptimistic(m))?.id;
    let marked: string | undefined | null = null;
    const mark = () => {
      if (!focusManager.isFocused()) return;
      marked = newest();
      markConversationRead(cfg, conversationId).then(
        () => {
          queryClient.setQueryData<Conversation[]>(CONVERSATIONS_KEY, (list) =>
            list?.map((c) => (c.id === conversationId ? { ...c, unread: 0 } : c)),
          );
          void queryClient.invalidateQueries({ queryKey: UNREAD_MESSAGES_KEY });
        },
        () => {}, // the next message or focus tries again
      );
    };
    mark();
    const stopCache = queryClient.getQueryCache().subscribe((e) => {
      if (e.type === "updated" && e.query.queryHash === hash && newest() !== marked) mark();
    });
    const stopFocus = focusManager.subscribe((focused) => {
      if (focused) mark();
    });
    return () => {
      stopCache();
      stopFocus();
    };
  }, [cfg, queryClient, conversationId, enabled]);
}

// ============ TYPING ============

/** The ids typing now; each expires `ttlMs` after its last event. */
export function createTypingTracker(onChange: (ids: string[]) => void, ttlMs = TYPING_TTL_MS) {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const emit = () => onChange([...timers.keys()]);
  return {
    add(userId: string) {
      const isNew = !timers.has(userId);
      clearTimeout(timers.get(userId));
      timers.set(
        userId,
        setTimeout(() => {
          timers.delete(userId);
          emit();
        }, ttlMs),
      );
      if (isNew) emit();
    },
    stop() {
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
    },
  };
}

/** Who is typing in the conversation, and `notifyTyping` to call on each keystroke
 * (throttled). Nothing when `messaging.typingIndicator` is false. */
export function useTyping(
  conversationId: string | null,
  { dm = false }: { dm?: boolean } = {},
): {
  typingUserIds: string[];
  notifyTyping(): void;
} {
  const cfg = useCommunityConfig();
  const on =
    messagingEnabled(cfg) && messagingSettings(cfg)?.typingIndicator === true && !!conversationId;
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  useEffect(() => {
    if (!on || !conversationId) return;
    const tracker = createTypingTracker(setTypingUserIds);
    const stop = subscribeConversation(
      cfg,
      conversationId,
      { onChange: () => {}, onTyping: tracker.add },
      { dm },
    );
    return () => {
      stop();
      tracker.stop();
      setTypingUserIds([]);
    };
  }, [cfg, conversationId, on, dm]);
  const notifyTyping = useCallback(() => {
    if (on && conversationId) sendTyping(cfg, conversationId);
  }, [cfg, conversationId, on]);
  return { typingUserIds: on ? typingUserIds : [], notifyTyping };
}

// ============ GROUPS ============

/** Visible groups, latest activity first; an empty query lists them all. */
export function useGroupSearch(query: string) {
  const cfg = useCommunityConfig();
  const cleaned = query.trim();
  const locale = readerLocale(cfg);
  return useInfiniteQuery({
    queryKey: [...GROUPS_SEARCH_KEY, cleaned, locale ?? "src"],
    queryFn: ({ pageParam }) => searchGroups(cfg, { query: cleaned, before: pageParam }),
    initialPageParam: undefined as { id: string; lastActivityAt: string } | undefined,
    getNextPageParam: (last: Group[]) => {
      const g = last[last.length - 1];
      return last.length >= GROUPS_PAGE_SIZE && g
        ? { id: g.id, lastActivityAt: g.lastActivityAt }
        : undefined;
    },
    enabled: groupsEnabled(cfg),
    staleTime: 30_000,
    retry: 1,
  });
}

/** One group; null when unreadable or deleted. */
export function useGroup(id: string | null) {
  const cfg = useCommunityConfig();
  const locale = readerLocale(cfg);
  return useQuery({
    queryKey: groupKey(id ?? "none", locale),
    queryFn: () => fetchGroup(cfg, id!),
    enabled: groupsEnabled(cfg) && !!id,
    staleTime: 30_000,
    retry: 1,
  });
}

/** A group's active members, the creator first (members only). */
export function useGroupMembers(id: string | null, query = "") {
  const cfg = useCommunityConfig();
  const cleaned = query.trim();
  return useInfiniteQuery({
    queryKey: [...groupMembersKey(id ?? "none"), cleaned],
    queryFn: ({ pageParam }) => fetchGroupMembers(cfg, id!, { query: cleaned, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last: unknown[], all: unknown[][]) =>
      last.length >= GROUP_MEMBERS_PAGE_SIZE ? all.length * GROUP_MEMBERS_PAGE_SIZE : undefined,
    enabled: groupsEnabled(cfg) && !!id,
    staleTime: 30_000,
    retry: 1,
  });
}

/** Online members per group (presence module); `{}` when off or not loaded. */
export function useGroupOnlineCounts(ids: string[]): Record<string, number> {
  const cfg = useCommunityConfig();
  const enabled = groupsEnabled(cfg) && !!cfg.modules.presence && ids.length > 0;
  const q = useQuery({
    queryKey: [...GROUPS_KEY, "online", [...ids].sort()],
    queryFn: () => fetchGroupOnlineCounts(cfg, ids),
    enabled,
    refetchInterval: PRESENCE_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: 30_000,
    retry: 1,
  });
  return enabled ? (q.data ?? {}) : {};
}

const invalidateGroups = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: GROUPS_KEY }),
    queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY }),
    queryClient.invalidateQueries({ queryKey: UNREAD_MESSAGES_KEY }),
  ]);

/** One group, its members, and the lists that say whether I'm in it (my conversations,
 * Explore's search). A fetch already running is kept, not restarted. */
export const invalidateGroup = (queryClient: QueryClient, id: string) =>
  Promise.all(
    [[...GROUPS_KEY, "group", id], groupMembersKey(id), GROUPS_SEARCH_KEY, CONVERSATIONS_KEY].map(
      (queryKey) => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false }),
    ),
  );

/** Refreshes a group now and, with `everyMs`, again every `everyMs` until stopped (the
 * driver behind `useRefreshGroupOnFocus`). Returns the stop. */
export function refreshGroup(queryClient: QueryClient, id: string, everyMs?: number): () => void {
  void invalidateGroup(queryClient, id);
  if (!everyMs) return () => {};
  const timer = setInterval(() => void invalidateGroup(queryClient, id), everyMs);
  return () => clearInterval(timer);
}

/** Refreshes a group each time its screen gets the focus (and on mount): a removal, a
 * readmission or a join seen while the screen was away, or before the app had it cached.
 * With `everyMs`, also every `everyMs` while focused: a removed member's screen hears of
 * a readmission, which nothing broadcasts to them (they can't join the channel). */
export function useRefreshGroupOnFocus(id: string | null, focused: boolean, everyMs?: number) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (focused && id) return refreshGroup(queryClient, id, everyMs);
  }, [queryClient, id, focused, everyMs]);
}

/** Creates a group (pending until moderation approves it); resolves to its id. */
export function useCreateGroup() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description: string; imageUri?: string }) =>
      createGroup(cfg, input),
    onSuccess: (groupId) => {
      void invalidateGroups(queryClient);
      emitEvent(cfg, COMMUNITY_EVENTS.groupCreated, { groupId });
    },
  });
}

export function useEditGroup() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      groupId,
      ...input
    }: {
      groupId: string;
      name?: string;
      description?: string;
      imageUri?: string;
    }) => editGroup(cfg, groupId, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: GROUPS_KEY }),
  });
}

/** `source`: where the join was tapped (explore, preview, share card…), for analytics. */
export function useJoinGroup() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId }: { groupId: string; source?: string }) => joinGroup(cfg, groupId),
    onSuccess: (_d, { groupId, source }) => {
      void invalidateGroups(queryClient);
      emitEvent(cfg, COMMUNITY_EVENTS.groupJoined, { groupId, source: source ?? null });
    },
  });
}

export function useLeaveGroup() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId }: { groupId: string }) => leaveGroup(cfg, groupId),
    onSuccess: (_d, { groupId }) => {
      void invalidateGroups(queryClient);
      emitEvent(cfg, COMMUNITY_EVENTS.groupLeft, { groupId });
    },
  });
}

/** Follow (push + badge) or mute a group, optimistically on the conversation list. */
export function useSetGroupNotify() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, notify }: { groupId: string; notify: boolean }) =>
      setGroupNotify(cfg, groupId, notify),
    onMutate: async ({ groupId, notify }) => {
      await queryClient.cancelQueries({ queryKey: CONVERSATIONS_KEY });
      const previous = queryClient.getQueryData<Conversation[]>(CONVERSATIONS_KEY);
      queryClient.setQueryData<Conversation[]>(CONVERSATIONS_KEY, (list) =>
        list?.map((c) => (c.id === groupId ? { ...c, notify } : c)),
      );
      return { previous };
    },
    onError: (_e, _v, context) => {
      if (context?.previous) queryClient.setQueryData(CONVERSATIONS_KEY, context.previous);
    },
    onSuccess: (_d, { groupId, notify }) =>
      emitEvent(cfg, COMMUNITY_EVENTS.groupNotificationsToggled, { groupId, on: notify }),
    onSettled: () => invalidateGroups(queryClient),
  });
}

/** The creator removes a member. */
export function useRemoveMember() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, userId }: { groupId: string; userId: string }) =>
      removeMember(cfg, groupId, userId),
    onSuccess: (_d, { groupId }) => void invalidateGroup(queryClient, groupId),
  });
}

/** The creator lets a removed member back in (they may join again). */
export function useReadmitMember() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, userId }: { groupId: string; userId: string }) =>
      readmitMember(cfg, groupId, userId),
    onSuccess: (_d, { groupId }) =>
      void queryClient.invalidateQueries({ queryKey: groupMembersKey(groupId) }),
  });
}

/** Members removed from a group (its managers only; `enabled` false for anyone else). */
export function useGroupRemovals(id: string | null, query = "", enabled = true) {
  const cfg = useCommunityConfig();
  const cleaned = query.trim();
  return useQuery({
    // Under groupMembersKey: removing or readmitting a member refreshes both lists.
    queryKey: [...groupMembersKey(id ?? "none"), "removed", cleaned],
    queryFn: () => fetchGroupRemovals(cfg, id!, cleaned),
    enabled: groupsEnabled(cfg) && !!id && enabled,
    staleTime: 30_000,
    retry: 1,
  });
}

/** The creator or an admin deletes a group: gone for everyone. */
export function useDeleteGroup() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId }: { groupId: string }) => deleteGroup(cfg, groupId),
    onSuccess: () => void invalidateGroups(queryClient),
  });
}

// ============ DMS ============

export function dmRequestsQueryOptions(cfg: ResolvedCommunityConfig) {
  return {
    queryKey: DM_REQUESTS_KEY,
    queryFn: () => fetchDmRequests(cfg),
    enabled: dmsEnabled(cfg),
    staleTime: 30_000,
    refetchInterval: BADGE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  };
}

/** DM requests waiting for my answer, newest first. Live (`useDmsLive`). */
export function useDmRequests() {
  useDmsLive();
  return useQuery(dmRequestsQueryOptions(useCommunityConfig()));
}

export type DmSource = "profile" | "newMessage" | "contextMenu";

/** The options behind `useStartDm`, split out so they can be driven without React. */
export function startDmMutationOptions(
  cfg: ResolvedCommunityConfig,
  queryClient: QueryClient,
): UseMutationOptions<string, Error, { recipientId: string; source: DmSource }> {
  return {
    mutationFn: ({ recipientId }) => startDm(cfg, recipientId),
    onSuccess: (conversationId, { source }) => {
      void invalidateDms(queryClient);
      emitEvent(cfg, COMMUNITY_EVENTS.dmStarted, { conversationId, source });
    },
  };
}

/** Opens (or creates) my DM with a member; resolves to its conversation id. `source`:
 * where it was started, for analytics. */
export function useStartDm() {
  return useMutation(startDmMutationOptions(useCommunityConfig(), useQueryClient()));
}

/** A declined (or blocked) request's messages are never shown again: drop them from the cache. */
const forgetRequest = (queryClient: QueryClient, conversationId: string) =>
  queryClient.removeQueries({ queryKey: [...MESSAGES_KEY, conversationId] });

export type ReportReason = Parameters<typeof blockAndReportRequest>[2];

type AnswerAction = "accept" | "decline" | "block";
/** What each answer takes: block also needs the report's reason. */
export type RequestAnswerVars<A extends AnswerAction> = A extends "block"
  ? { conversationId: string; reason: ReportReason }
  : { conversationId: string };

/** The options behind `useAcceptRequest` / `useDeclineRequest` / `useBlockAndReportRequest`. */
export function requestAnswerMutationOptions<A extends AnswerAction>(
  cfg: ResolvedCommunityConfig,
  queryClient: QueryClient,
  action: A,
): UseMutationOptions<void, Error, RequestAnswerVars<A>> {
  return {
    mutationFn: (v) =>
      action === "accept"
        ? acceptRequest(cfg, v.conversationId)
        : action === "decline"
          ? declineRequest(cfg, v.conversationId)
          : blockAndReportRequest(cfg, v.conversationId, (v as RequestAnswerVars<"block">).reason),
    onSuccess: (_d, { conversationId }) => {
      if (action !== "accept") forgetRequest(queryClient, conversationId);
      emitEvent(
        cfg,
        action === "accept"
          ? COMMUNITY_EVENTS.dmRequestAccepted
          : action === "decline"
            ? COMMUNITY_EVENTS.dmRequestDeclined
            : COMMUNITY_EVENTS.dmRequestBlocked,
        { conversationId },
      );
      // A block hides the sender everywhere, like useBlockUser.
      void (action === "block"
        ? queryClient.invalidateQueries({ queryKey: ["community"] })
        : invalidateDms(queryClient));
    },
  };
}

const useRequestAnswer = <A extends AnswerAction>(action: A) =>
  useMutation(requestAnswerMutationOptions(useCommunityConfig(), useQueryClient(), action));

export const useAcceptRequest = () => useRequestAnswer("accept");

/** Silent for the sender. */
export const useDeclineRequest = () => useRequestAnswer("decline");

/** Blocks the sender, reports the request (`reason`) and declines it. */
export const useBlockAndReportRequest = () => useRequestAnswer("block");

/** My "Receive direct messages" switch; null until known or with dms off. */
export function useAcceptsDms(): boolean | null {
  const cfg = useCommunityConfig();
  const enabled = dmsEnabled(cfg);
  const data = useQuery({
    queryKey: [...DMS_KEY, "acceptsDms"],
    queryFn: () => fetchAcceptsDms(cfg),
    enabled,
    staleTime: 60_000,
    retry: 1,
  }).data;
  return enabled && data !== undefined ? data : null;
}

export function useSetAcceptsDms() {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  const key = [...DMS_KEY, "acceptsDms"];
  return useMutation({
    mutationFn: ({ on }: { on: boolean }) => setAcceptsDms(cfg, on),
    onMutate: async ({ on }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<boolean>(key);
      queryClient.setQueryData(key, on);
      return { previous };
    },
    onError: (_e, _v, context) => queryClient.setQueryData(key, context?.previous),
  });
}

export function peerReadQueryOptions(cfg: ResolvedCommunityConfig, conversationId: string | null) {
  return {
    queryKey: peerReadKey(conversationId ?? "none"),
    queryFn: () => fetchPeerRead(cfg, conversationId!),
    // staleTime 0: refetched on every focus.
    enabled: dmsEnabled(cfg) && dmsSettings(cfg)?.readReceipts === true && !!conversationId,
    retry: 1,
  };
}

/** When the DM's peer last read it ("Seen", under my last message only); null when read
 * receipts are off, on a request, or not known yet. Refetched when the peer reads (the
 * server's `read` broadcast), on each change of the conversation and on focus. */
export function usePeerRead(conversationId: string | null): string | null {
  const cfg = useCommunityConfig();
  const queryClient = useQueryClient();
  const opts = peerReadQueryOptions(cfg, conversationId);
  const data = useQuery(opts).data;
  const live = opts.enabled;
  useEffect(() => {
    if (!live || !conversationId) return;
    const refetch = () =>
      void queryClient.invalidateQueries({ queryKey: peerReadKey(conversationId) });
    return subscribeConversation(cfg, conversationId, {
      onChange: refetch,
      onRead: refetch,
      onTyping: () => {},
    });
  }, [cfg, queryClient, conversationId, live]);
  return live ? (data ?? null) : null;
}

// One batched profile_dm_flags call per 30 ms for every id asked across the screen.
const dmFlagBatchers = new WeakMap<ResolvedCommunityConfig, (id: string) => Promise<boolean>>();
function dmFlagBatcher(cfg: ResolvedCommunityConfig) {
  let b = dmFlagBatchers.get(cfg);
  if (!b) dmFlagBatchers.set(cfg, (b = createOnlineBatcher((ids) => fetchDmFlags(cfg, ids))));
  return b;
}

export function dmFlagQueryOptions(cfg: ResolvedCommunityConfig, userId: string) {
  return {
    queryKey: dmFlagKey(userId),
    queryFn: () => dmFlagBatcher(cfg)(userId),
    enabled: dmsEnabled(cfg),
    staleTime: 60_000,
    retry: 1,
  };
}

/** Per member id: whether I may message them (the "Message" button): an existing DM, or
 * a new one they accept. False while loading or with dms off. */
export function useDmFlags(ids: string[]): Record<string, boolean> {
  const cfg = useCommunityConfig();
  const enabled = dmsEnabled(cfg);
  const results = useQueries({ queries: ids.map((id) => dmFlagQueryOptions(cfg, id)) });
  const values = results.map((r) => r.data === true);
  // A stable object while the answers don't change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(
    () => Object.fromEntries(ids.map((id, i) => [id, enabled && values[i]!])),
    [enabled, ids.join(), values.join()],
  );
}

/** Members for the "new message" picker; empty for an empty query or with dms off. */
export function useMemberSearch(query: string): {
  members: CommunityProfile[];
  isLoading: boolean;
} {
  const cfg = useCommunityConfig();
  const cleaned = query.trim();
  const enabled = dmsEnabled(cfg) && cleaned.length > 0;
  const q = useQuery({
    queryKey: memberSearchKey(cleaned),
    queryFn: () => searchMembers(cfg, cleaned),
    enabled,
    staleTime: 30_000,
    retry: 1,
  });
  return { members: enabled ? (q.data ?? []) : [], isLoading: enabled && q.isLoading };
}
