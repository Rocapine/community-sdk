// Pure mapping between community backend rows and UI models.
// No React Native / Supabase imports: this module is exercised by vitest in a node env.

import type { CommunityTopicDef } from "./config";

export const FEED_PAGE_SIZE = 20;

// ============ DB-MIRRORING LIMITS (DO NOT CHANGE WITHOUT CHECKING THE DB) ============
// Client-side mirrors of the community backend's check constraints, so the cap is an
// invisible input limit instead of a generic insert error. Verified against the mold's
// own constants on 2026-08-31 — POST_MAX_LENGTH and COMMENT_MAX_LENGTH differ from the
// task brief's placeholder values (600 / 300); the mold/DB values below win.

export const POST_MAX_LENGTH = 2000;
export const COMMENT_MAX_LENGTH = 1000;

// Poll defaults: an app may change them per install (`modules.polls`, `pollLimits`), with
// the same values on the backend (`poll_set_limits`, polls/002).
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 4;
export const POLL_OPTION_MAX_LENGTH = 60;

export interface PostImage {
  /** Public URL, or a local `file://` uri on optimistic items. */
  url: string;
  width: number;
  height: number;
}

/** A re-encoded local file, ready to upload. */
export type LocalImage = PostImage;

type ImageColumns = {
  image_path?: string | null;
  image_width?: number | null;
  image_height?: number | null;
};

/** Null unless the row has a path and both dimensions and the images module
 * gave a bucket base (`imageBase`, ending in `/`). */
export function mapImage(row: ImageColumns, imageBase: string | undefined): PostImage | null {
  if (!imageBase || !row.image_path || !row.image_width || !row.image_height) return null;
  return { url: imageBase + row.image_path, width: row.image_width, height: row.image_height };
}

/** Raw shape returned by the feed select (see the services layer). */
export interface PostRow {
  id: string;
  author_id: string;
  topic: string | null;
  content: string;
  status: "visible" | "hidden" | "deleted";
  pinned_at: string | null;
  created_at: string;
  profiles: {
    username: string | null;
    is_admin: boolean | null;
    handle: string | null;
    avatar_url: string | null;
  } | null;
  likes: { count: number }[];
  comments: { count: number }[];
  /** Empty for a post without a poll; absent entirely when the polls module
   * is off (the embed is then not part of the select). */
  poll_options?: PollOptionRow[];
  /** At most one row: server-filtered to the reader's locale. Absent when the
   * translation module is off. */
  post_translations?: TranslationRowEmbed[];
  /** Absent when the images module is off (columns not in the select). */
  image_path?: string | null;
  image_width?: number | null;
  image_height?: number | null;
  /** The author's visible badges. Absent when the badges module is off. */
  author_badges?: { visible_badges: MemberBadges | null } | null;
  /** Absent when the attachments module is off. */
  attachment?: PostAttachment | null;
}

export interface PollOptionRow {
  id: string;
  idx: number;
  label: string;
  /** At most one row: server-filtered to the reader's locale. */
  poll_option_translations?: { content: string }[];
}

/** One embedded translation row, filtered server-side on the reader locale. */
export interface TranslationRowEmbed {
  locale: string;
  source_locale: string;
  content: string;
}

export interface TranslationInfo {
  text: string;
  /** Detected language of the original (short code: en, es, pt…). */
  sourceLocale: string;
}

export interface CommentRow {
  id: string;
  post_id: string;
  author_id: string;
  /** The comment this one replies to (core/010_comment_threads.sql). */
  parent_id?: string | null;
  /** `comment_likes(count)` embed. */
  comment_likes?: { count: number }[];
  content: string;
  status: "visible" | "hidden" | "deleted";
  created_at: string;
  profiles: {
    username: string | null;
    is_admin: boolean | null;
    handle: string | null;
    avatar_url: string | null;
    /** Absent when the badges module is off. */
    visible_badges?: MemberBadges | null;
  } | null;
  /** At most one row: server-filtered to the reader's locale. Absent when the
   * translation module is off. */
  comment_translations?: TranslationRowEmbed[];
  /** Absent when the images module is off (columns not in the select). */
  image_path?: string | null;
  image_width?: number | null;
  image_height?: number | null;
}

export interface PollOption {
  id: string;
  label: string;
  /** Label in the reader locale when the translation module provided one. */
  translatedLabel: string | null;
  votes: number;
}

export interface FeedPoll {
  /** In creation order (idx). */
  options: PollOption[];
  /** Option id I voted for; null until I vote. */
  myOptionId: string | null;
  totalVotes: number;
}

/** Batched per-post poll state fetched alongside a feed page:
 * counts is option_id -> votes, myVotes is post_id -> my option_id. */
export interface PollData {
  counts: ReadonlyMap<string, number>;
  myVotes: ReadonlyMap<string, string>;
}

export const EMPTY_POLL_DATA: PollData = { counts: new Map(), myVotes: new Map() };

/** Batched per-post reaction state fetched alongside a feed page (generalized from
 * a host app's prayer-style feature: prayerCount/hasPrayed -> reactionCount/hasReacted).
 * `lastReactorName` mirrors the backend's security-definer summary RPC, which returns
 * each post's most recent reactor's display name alongside the count. */
export interface ReactionData {
  counts: ReadonlyMap<string, number>;
  mine: ReadonlySet<string>;
  lastReactorName: ReadonlyMap<string, string | null>;
}

export const EMPTY_REACTION_DATA: ReactionData = {
  counts: new Map(),
  mine: new Set(),
  lastReactorName: new Map(),
};

/** One member badge's data: app-defined JSON (e.g. `{ since: "2026-10-01T…" }` for a
 * streak, `{ month: 5 }` for a pregnancy). The app computes it; the member only
 * chooses whether it shows. */
export type MemberBadgeData = Record<string, unknown>;
/** A member's visible badges, keyed by the app's badge ids. */
export type MemberBadges = Record<string, MemberBadgeData>;
/** A reference to the app's own content, attached to a post (attachments module):
 * the app draws its card and opens it. Never a URL. */
export type PostAttachment = { type: string; id: string };

/** Where a badge can show: next to the author on posts, on comments, on the profile. */
export type BadgePlacement = "post" | "comment" | "profile";

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  /** Admin house account — renders a verified seal. */
  authorAdmin: boolean;
  /** Unique public handle, e.g. "marie-4821". Null on stale caches. */
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  /** App-defined free text; unknown values stay visible under their raw id (see normalizeTopic). */
  topic: string | null;
  text: string;
  /** 'deleted' rows are excluded at the query level, so never present here. */
  status: "visible" | "hidden";
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  isOwn: boolean;
  createdAt: string;
  /** Set when the dashboard pinned this post; pinned posts sort first. */
  pinnedAt: string | null;
  /** Present when the post carries a poll. */
  poll: FeedPoll | null;
  /** Generic "reaction" module count (e.g. a "pray for" tap); the label/verb is host-defined. */
  reactionCount: number;
  hasReacted: boolean;
  /** Display name of the most recent reactor, for a "X and N others reacted" affordance;
   * null when nobody has reacted yet or the reaction module is off. */
  lastReactorName: string | null;
  /** Reader-locale translation; null when the item is already in the reader's language,
   * not translated yet, or the module is off. `text` stays the original. */
  translation: TranslationInfo | null;
  /** Null when the post has no photo or the images module is off. */
  image: PostImage | null;
  /** The author's visible badges; `{}` when none, hidden, or the module is off. */
  authorBadges: MemberBadges;
  /** The app content this post shares; null when none or the module is off. */
  attachment: PostAttachment | null;
}

export interface ThreadComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAdmin: boolean;
  authorHandle: string | null;
  authorAvatarUrl: string | null;
  text: string;
  isOwn: boolean;
  createdAt: string;
  /** Reader-locale translation; null when the item is already in the reader's language,
   * not translated yet, or the module is off. `text` stays the original. */
  translation: TranslationInfo | null;
  /** Null when the comment has no photo or the images module is off. */
  image: PostImage | null;
  /** The comment this one replies to; null for a top-level comment. */
  parentId: string | null;
  likeCount: number;
  likedByMe: boolean;
  /** The author's visible badges; `{}` when none, hidden, or the module is off. */
  authorBadges: MemberBadges;
}

/**
 * Public display name, with a host-configured fallback for profiles not yet named.
 * Accepts either a raw username or any profile-shaped object carrying one (a row's
 * `.profiles`, a `ProfileRow`, or a previously-mapped `CommunityProfile`). An unnamed
 * profile that picked a handle shows the handle before the fallback (handles are only
 * auto-assigned once a username exists, so this only kicks in for a chosen one).
 */
export function displayName(
  profile: string | null | undefined | { username?: string | null; handle?: string | null },
  fallback: string,
): string {
  if (typeof profile === "string" || profile == null) return profile?.trim() || fallback;
  return profile.username?.trim() || profile.handle?.trim() || fallback;
}

/**
 * The topic column is app-defined free text. Unlike the mold (which dropped topics
 * unknown to the app's static list), unknown topics stay visible under their raw id —
 * the topics list is now host-config-driven and may lag behind live data.
 */
export function normalizeTopic(
  raw: string | null,
  topics: readonly CommunityTopicDef[],
): string | null {
  if (!raw) return null;
  const known = topics.find((t) => t.id === raw);
  return known ? known.id : raw;
}

export interface ProfileRow {
  id: string;
  username: string | null;
  handle: string | null;
  is_admin: boolean | null;
  bio: string | null;
  avatar_url: string | null;
  /** The badges module's columns, absent when it is off. */
  visible_badges?: MemberBadges | null;
  hidden_badges?: string[] | null;
}

export interface CommunityProfile {
  id: string;
  name: string;
  handle: string | null;
  admin: boolean;
  bio: string | null;
  avatarUrl: string | null;
  /** Raw username, when available (pre-fallback, unlike `name`); populated by
   * mapProfileRow so a CommunityProfile can itself be threaded back into displayName(). */
  username?: string | null;
  /** Badges module: the visible badges (`{}` when none or the module is off) and
   * the ids the owner hides (their toggles). */
  badges: MemberBadges;
  hiddenBadges: string[];
}

/** One member the caller blocked, for the "Blocked members" list. */
export interface BlockedMember {
  id: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
  blockedAt: string;
}

/** Raw shape returned by the `list_blocked_members` RPC. */
export interface BlockedMemberRow {
  id: string;
  username: string | null;
  handle: string | null;
  avatar_url: string | null;
  blocked_at: string;
}

export function mapBlockedMemberRow(row: BlockedMemberRow, fallback: string): BlockedMember {
  return {
    id: row.id,
    name: displayName(row, fallback),
    handle: row.handle ?? null,
    avatarUrl: row.avatar_url ?? null,
    blockedAt: row.blocked_at,
  };
}

export function mapProfileRow(row: ProfileRow, fallback: string): CommunityProfile {
  return {
    id: row.id,
    name: displayName(row, fallback),
    handle: row.handle ?? null,
    admin: row.is_admin ?? false,
    bio: row.bio ?? null,
    avatarUrl: row.avatar_url ?? null,
    // Raw username (pre-fallback), so a mapped CommunityProfile can itself be threaded back
    // into displayName() elsewhere — see the field doc on CommunityProfile.
    username: row.username ?? null,
    badges: row.visible_badges ?? NO_BADGES,
    hiddenBadges: row.hidden_badges ?? [],
  };
}

const NO_BADGES: MemberBadges = {};

/** A host streak as the two streak badges (`STREAK_BADGES`); keys left out when
 * there is nothing to show. */
export function streakBadgeData(streak: {
  startedAt: string | null;
  bestDays: number;
}): MemberBadges {
  const badges: MemberBadges = {};
  if (streak.startedAt) badges.streak = { since: streak.startedAt };
  const best = Math.max(0, Math.floor(streak.bestDays));
  if (best > 0) badges.bestStreak = { days: best };
  return badges;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Full days since a streak began (0 for the first 24 hours). */
export function streakDays(startedAt: string, now = Date.now()): number {
  return Math.max(0, Math.floor((now - Date.parse(startedAt)) / DAY_MS));
}

export type StreakTier = "bronze" | "silver" | "gold";

/** Bronze under 30 days, silver from 30 to 90, gold beyond 90. */
export function streakTier(days: number): StreakTier {
  return days > 90 ? "gold" : days >= 30 ? "silver" : "bronze";
}

function embedToTranslation(rows: TranslationRowEmbed[] | undefined): TranslationInfo | null {
  const row = rows?.[0];
  return row ? { text: row.content, sourceLocale: row.source_locale } : null;
}

/** Assemble a FeedPoll from the embedded option rows + batched vote data. */
export function buildPoll(
  options: PollOptionRow[] | undefined,
  counts: ReadonlyMap<string, number>,
  myOptionId: string | null,
): FeedPoll | null {
  if (!options || options.length === 0) return null;
  const mapped = [...options]
    .sort((a, b) => a.idx - b.idx)
    .map((o) => ({
      id: o.id,
      label: o.label,
      translatedLabel: o.poll_option_translations?.[0]?.content ?? null,
      votes: counts.get(o.id) ?? 0,
    }));
  return {
    options: mapped,
    myOptionId,
    totalVotes: mapped.reduce((sum, o) => sum + o.votes, 0),
  };
}

/** Integer percentage for a result bar; a zero-vote poll shows 0% everywhere. */
export function pollPercent(votes: number, totalVotes: number): number {
  if (totalVotes <= 0) return 0;
  return Math.round((votes / totalVotes) * 100);
}

export function mapPostRow(
  row: PostRow,
  myUid: string,
  fallback: string,
  topics: readonly CommunityTopicDef[],
  likedPostIds: ReadonlySet<string>,
  pollData: PollData = EMPTY_POLL_DATA,
  reactionData: ReactionData = EMPTY_REACTION_DATA,
  /** Host extension point (`CommunityConfig.feed.transformPost`), run last with
   * the raw row (including any `extraPostColumns`) this post was built from. */
  transformPost?: (post: FeedPost, row: Record<string, unknown>) => FeedPost,
  imageBase?: string,
): FeedPost {
  const post: FeedPost = {
    id: row.id,
    authorId: row.author_id,
    authorName: displayName(row.profiles, fallback),
    authorAdmin: row.profiles?.is_admin ?? false,
    authorHandle: row.profiles?.handle ?? null,
    authorAvatarUrl: row.profiles?.avatar_url ?? null,
    topic: normalizeTopic(row.topic, topics),
    text: row.content,
    status: row.status === "hidden" ? "hidden" : "visible",
    likeCount: row.likes[0]?.count ?? 0,
    commentCount: row.comments[0]?.count ?? 0,
    likedByMe: likedPostIds.has(row.id),
    isOwn: row.author_id === myUid,
    createdAt: row.created_at,
    pinnedAt: row.pinned_at,
    poll: buildPoll(row.poll_options, pollData.counts, pollData.myVotes.get(row.id) ?? null),
    reactionCount: reactionData.counts.get(row.id) ?? 0,
    hasReacted: reactionData.mine.has(row.id),
    lastReactorName: reactionData.lastReactorName.get(row.id) ?? null,
    translation: embedToTranslation(row.post_translations),
    image: mapImage(row, imageBase),
    authorBadges: row.author_badges?.visible_badges ?? NO_BADGES,
    attachment: row.attachment ?? null,
  };
  return transformPost ? transformPost(post, row as unknown as Record<string, unknown>) : post;
}

/**
 * Optimistic vote application: moves my vote to `optionId` on the matching
 * post, shifting per-option counts; the total only grows on a first vote.
 */
export function applyPollVote(post: FeedPost, postId: string, optionId: string): FeedPost {
  if (post.id !== postId || !post.poll) return post;
  const prev = post.poll.myOptionId;
  if (prev === optionId) return post;
  return {
    ...post,
    poll: {
      options: post.poll.options.map((o) => ({
        ...o,
        votes: o.votes + (o.id === optionId ? 1 : 0) - (o.id === prev ? 1 : 0),
      })),
      myOptionId: optionId,
      totalVotes: post.poll.totalVotes + (prev === null ? 1 : 0),
    },
  };
}

/**
 * Optimistic reaction application: +1 and hasReacted on the given post
 * (idempotent: re-applying to an already-reacted post is a no-op that returns
 * the same object back). Generalized from a host app's applyPrayer — the
 * caller is expected to have already located the target post (e.g. via
 * `posts.map((p) => (p.id === postId ? applyReaction(p) : p))`).
 */
export function applyReaction(post: FeedPost, on = true): FeedPost {
  if (post.hasReacted === on) return post;
  return {
    ...post,
    hasReacted: on,
    reactionCount: Math.max(0, post.reactionCount + (on ? 1 : -1)),
  };
}

export function mapCommentRow(
  row: CommentRow,
  myUid: string,
  fallback: string,
  imageBase?: string,
  likedByMe = false,
): ThreadComment {
  return {
    id: row.id,
    postId: row.post_id,
    authorId: row.author_id,
    authorName: displayName(row.profiles, fallback),
    authorAdmin: row.profiles?.is_admin ?? false,
    authorHandle: row.profiles?.handle ?? null,
    authorAvatarUrl: row.profiles?.avatar_url ?? null,
    text: row.content,
    isOwn: row.author_id === myUid,
    createdAt: row.created_at,
    translation: embedToTranslation(row.comment_translations),
    image: mapImage(row, imageBase),
    parentId: row.parent_id ?? null,
    likeCount: row.comment_likes?.[0]?.count ?? 0,
    likedByMe,
    authorBadges: row.profiles?.visible_badges ?? NO_BADGES,
  };
}

/** Floating pill label. "1 new post" / "N new posts". */
export function newPostsLabel(count: number): string {
  return count === 1 ? "1 new post" : `${count} new posts`;
}

/**
 * Max createdAt across loaded posts. posts[0] is no longer the newest once a
 * pinned post floats to the top, and the new-posts pill must not count the
 * already-visible pinned post as "new".
 */
export function newestCreatedAt(posts: readonly { createdAt: string }[]): string | null {
  let newest: string | null = null;
  for (const p of posts) {
    if (newest === null || Date.parse(p.createdAt) > Date.parse(newest)) newest = p.createdAt;
  }
  return newest;
}

/** A chat conversation (a group, later a DM) in the member's list. */
export type Conversation = {
  id: string;
  kind: "dm" | "group";
  lastMessageAt: string | null;
  lastMessage: {
    id: string;
    body: string | null;
    authorId: string;
    /** The last message's attachment, when the backend returns it (for host previews). */
    attachment?: PostAttachment | null;
  } | null;
  unread: number;
  notify: boolean;
  role: "member" | "creator";
  /** A group's live name (null for a DM, or a group never approved yet). */
  title: string | null;
  /** A group's live picture. */
  imageUrl: string | null;
  /** A group's status as the caller may know it; null for a DM. */
  groupStatus: GroupStatus | null;
  /** A DM's other member (dms module); null for a group, or a DM across a block. */
  peerId: string | null;
  /** My side of a DM (dms module); null for a group. The conversation list only holds
   * my active conversations, so it is always `"active"` there: requests come from
   * `useDmRequests`. */
  requestState: "active" | "request" | null;
};

/** A DM request waiting for my answer (dms module): the sender's latest message I
 * may read, and who they are to me. */
export type DmRequest = {
  conversationId: string;
  senderId: string;
  lastBody: string | null;
  lastHasImage: boolean;
  lastAt: string;
  groupsInCommon: number;
  /** Up to 3, most active first. */
  commonGroupNames: string[];
  memberSince: string;
};

/** `pending`: not reviewed yet; `hidden`: hidden by a moderator (R13). Only the
 * creator and admins ever read a group that isn't `visible`. */
export type GroupStatus = "pending" | "visible" | "hidden";

/** One message of a conversation. */
export type ChatMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  body: string | null;
  imagePath: string | null;
  attachment: PostAttachment | null;
  replyTo: { id: string; authorId: string; body: string | null; deleted: boolean } | null;
  /** `hidden`: removed by moderation or an app admin; only its author still reads it. */
  status: "pending" | "visible" | "hidden" | "deleted";
  /** Who left the "deleted" placeholder (`status: "deleted"` only). */
  deletedBy: "author" | "creator" | null;
  editedAt: string | null;
  createdAt: string;
  likeCount: number;
  likedByMe: boolean;
};

/** A group. `status` and `rejectedFields` are only known to its creator/admin
 * (RPC `my_group_review`): "visible" and empty for everyone else. */
export type Group = {
  id: string;
  name: string;
  description: string;
  imageUrl: string | null;
  memberCount: number;
  lastActivityAt: string;
  isMember: boolean;
  status: GroupStatus;
  rejectedFields: string[];
  isCreator: boolean;
  /** My active membership's role (null when not a member): a creator who is still
   * one manages the group, as the server's `can_manage_group` does. */
  myRole: "member" | "creator" | null;
  /** Who created it (a group report names them); null in search results. */
  creatorId: string | null;
  /** A manager removed me from it (until readmitted); false in search results. */
  removed: boolean;
};
