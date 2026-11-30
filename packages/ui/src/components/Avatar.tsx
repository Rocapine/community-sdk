// The one place the SDK draws a user's avatar (feed rows, comments, the reply
// bar, profiles, the edit preview, the header profile button, the composer).
// A host restyles every one of them at once through `CommunityUIProvider`'s
// `renderAvatar` (e.g. a gradient per member, a ring on admin accounts), told
// whose avatar it is and where; the default stays dependency-free: the photo, else
// the initial on a flat colour.
import { useIsOnline, useMyUid, useProfile, type MemberBadges } from "@rocapine/community-core";
import { Image } from "expo-image";
import type { ReactElement } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAvatarRenderer, useCommunityTheme } from "../ThemeProvider";
import { initialOf } from "../utils/initial";
import { useMyAuthorName } from "../utils/myName";
import { onlineLookupId } from "../utils/onlineDot";
import { OnlineDot } from "./OnlineDot";

/** Where an avatar is drawn: a post's author, a comment's, a profile's header, the
 * feed header's profile button, the composer, the thread's reply bar, the profile
 * edit sheet's preview, a row of the blocked-members list, a chat message's author,
 * a group's picture (`userId` null), a row of a group's member list, a DM's other member
 * (`dm`: a row of the Messages list or the requests, with the online dot; `dmHeader`: the
 * DM's header, which says "Online" in words instead). */
export type AvatarPlacement =
  | "post"
  | "comment"
  | "profile"
  | "header"
  | "composer"
  | "reply"
  | "edit"
  | "blocked"
  | "message"
  | "group"
  | "member"
  | "dm"
  | "dmHeader";

export type AvatarRenderProps = {
  /** The member's community id; null when unknown (e.g. the viewer before sign-in). */
  userId: string | null;
  /** The group's id for a group's picture (`placement` "group"), null otherwise: a stable
   * seed for a per-group look (a gradient by id, like members get by `userId`). */
  groupId: string | null;
  name: string;
  url: string | null;
  size: number;
  /** An admin (house) account. */
  admin: boolean;
  /** The member's public handle; null when unknown. */
  handle: string | null;
  placement: AvatarPlacement;
  /** The member's visible badges (badges module); `{}` when none or unknown. */
  badges: MemberBadges;
  /** The member is online now (presence module). The SDK draws the green dot
   * itself, around whatever `renderAvatar` returns; this is for hosts that want
   * to react to it too. */
  online: boolean;
};

type AvatarProps = Omit<AvatarRenderProps, "admin" | "handle" | "badges" | "online" | "groupId"> &
  Partial<Pick<AvatarRenderProps, "admin" | "handle" | "badges" | "groupId">> & {
    /** The surface behind the avatar, for the dot's ring; defaults to the page background. */
    ringColor?: string;
  };

const NO_BADGES: MemberBadges = {};

export function Avatar({
  admin = false,
  handle = null,
  badges = NO_BADGES,
  groupId = null,
  ringColor,
  ...rest
}: AvatarProps): ReactElement {
  const render = useAvatarRenderer();
  const theme = useCommunityTheme();
  const online = useIsOnline(onlineLookupId(rest.placement, rest.userId));
  const props: AvatarRenderProps = { ...rest, groupId, admin, handle, badges, online };
  return (
    <View style={{ width: rest.size, height: rest.size }}>
      {render ? render(props) : <DefaultAvatar {...props} />}
      {online ? (
        <OnlineDot size={rest.size} ringColor={ringColor ?? theme.colors.background} />
      ) : null}
    </View>
  );
}

/** The viewer's own avatar (feed header, composer, reply bar). */
export function MyAvatar({
  size,
  placement,
}: {
  size: number;
  placement: AvatarPlacement;
}): ReactElement {
  const myUid = useMyUid();
  const me = useProfile(myUid).data;
  const myAuthorName = useMyAuthorName();
  return (
    <Avatar
      userId={myUid}
      name={myAuthorName()}
      url={me?.avatarUrl ?? null}
      size={size}
      placement={placement}
      admin={me?.admin ?? false}
      handle={me?.handle ?? null}
      badges={me?.badges}
    />
  );
}

function DefaultAvatar({ name, url, size, placement }: AvatarRenderProps): ReactElement {
  const theme = useCommunityTheme();
  // A group's picture is a rounded square, a member's a circle.
  const radius =
    placement === "group" ? (size >= 64 ? theme.radius.md : theme.radius.sm) : size / 2;
  const round = { width: size, height: size, borderRadius: radius };
  if (url) return <Image source={{ uri: url }} style={round} contentFit="cover" />;
  return (
    <View
      style={[
        round,
        styles.fallback,
        { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.borderStrong },
      ]}
    >
      <Text
        style={{
          fontFamily: theme.typography.title.fontFamily,
          fontWeight: theme.typography.title.fontWeight,
          fontSize: Math.round(size * 0.44),
          color: theme.colors.accent,
        }}
      >
        {initialOf(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
