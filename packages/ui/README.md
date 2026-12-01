# @rocapine/community-ui

Themable, ready-to-mount React Native screens and components for the
Community SDK: feed, thread, profile, profile edit, notification inbox,
composer, poll block, rules/report sheets. Navigation is by callback props
(`onOpenProfile(userId)`, `onOpenThread(postId)`, ...) — this package has no
dependency on `expo-router` or `react-navigation`; you mount its screens
inside your own router.

```bash
npm install @rocapine/community-ui
```

Peer dependencies (beyond `@rocapine/community-core`'s own):
`react-native >=0.74.0`, `react-native-reanimated >=3.16.0`,
`@gorhom/bottom-sheet >=5.1.0`, `react-native-gesture-handler >=2.16.1`,
`react-native-safe-area-context >=4.10.0`, `expo-image >=1.10.0`, `expo-haptics >=13.0.0`,
`expo-image-picker >=16.0.0`, `expo-symbols >=0.4.0`, `expo-image-manipulator >=13.0.0`.
`expo-image-manipulator` is optional too: with it, avatars are resized to
512px JPEG before upload (`resizeAvatar`, also exported for your own
picker); without it they upload as picked. **With the images module
(`modules.images`) it is required** (see Images below).
`expo-symbols` is an **optional** peer (`peerDependenciesMeta`) —
skip it if you pass a complete `icons` set to `CommunityUIProvider` (see
Icons below); the default icon set only requires it once a default icon
actually renders.

The sheets (thread, report, rules, profile edit) are built on
`@gorhom/bottom-sheet` for swipe-to-close and keyboard handling; it is pure JS
on top of gesture-handler and reanimated, and each sheet brings its own
`GestureHandlerRootView`/`SafeAreaProvider`, so no provider is needed in your
app.

## Provider

```tsx
import { CommunityUIProvider } from "@rocapine/community-ui";

<CommunityUIProvider
  theme={{ colors: { accent: "#6C4DF6" } }}
  translations={{ locale: "es-ES", overrides: { "rules.accept": "Estoy de acuerdo" } }}
>
  {/* your screens */}
</CommunityUIProvider>;
```

`CommunityUIProvider` must sit inside `@rocapine/community-core`'s
`CommunityProvider` (see the root README's quickstart). `theme` and
`translations` are both optional — omit either to get the neutral defaults.
`screenHeader="host"` hands every pushed screen's header row to your navigator (see
Native navigation).

## Theming

`theme` is a `DeepPartial<CommunityTheme>`, merged over `defaultTheme` via
`mergeTheme` (exported, in case you want to build a theme object outside the
provider). `useCommunityTheme()` reads the resolved theme in your own
components; `useThemedStyles(factory)` memoizes a `StyleSheet.create(...)`
against theme identity (avoids rebuilding style objects on every render).

`CommunityTheme` shape:

```ts
type CommunityTheme = {
  colors: {
    background: string;
    surface: string;
    surfaceMuted: string;
    border: string;
    borderStrong: string;
    hairline: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    textFaint: string;
    textInverse: string;
    accent: string;
    accentSoft: string;
    danger: string;
    success: string;
    like: string;
    reaction: string; // active reaction icon + count
    admin: string;
    pinned: string;
  };
  fonts: {
    regular: string | undefined;
    medium: string | undefined;
    bold: string | undefined;
    serifBold: string | undefined;
    serifBoldItalic: string | undefined;
  };
  // Paired with each family; default 400 / 500 / 600. Lets a host that loads one
  // family with several weights (expo-font `fontDefinitions`) get real bold text.
  fontWeights: { regular: FontWeight; medium: FontWeight; bold: FontWeight };
  // The named text styles every component draws with. Derived from `fonts` and
  // `fontWeights`; override any role, field by field (see below).
  typography: Record<
    "display" | "title" | "heading" | "body" | "bodySmall" | "label" | "meta" | "caption" | "input",
    {
      fontFamily: string | undefined;
      fontWeight: FontWeight;
      fontSize: number;
      lineHeight?: number;
      letterSpacing?: number;
    }
  >;
  // The only four radii used. Nested surfaces are concentric: a `lg` card with
  // `spacing(4)` padding holds `sm` children.
  radius: { sm: number; md: number; lg: number; pill: number };
  spacing: (n: number) => number; // default: n * 4
  shadow: {
    shadowColor: string;
    shadowOpacity: number;
    shadowRadius: number;
    shadowOffset: { width: number; height: number };
    elevation: number;
  };
};
```

The default theme is a neutral placeholder palette (`accent: "#4C6FFF"`,
system fonts) — no app branding. `like`/`reaction`/`admin`/`pinned` default to
`accent` too but are separate tokens so you can diverge them.

### Typography

| Role        | Size | Family (default) | Used for                                              |
| ----------- | ---- | ---------------- | ----------------------------------------------------- |
| `display`   | 24   | `serifBold`      | a profile's name                                      |
| `title`     | 20   | `serifBold`      | the feed header's title, notice titles                |
| `heading`   | 22   | `serifBold`      | sheet titles                                          |
| `body`      | 15   | `regular`        | post text                                             |
| `bodySmall` | 14   | `regular`        | comments, bios                                        |
| `label`     | 15   | `medium`         | buttons, tabs, author names                           |
| `meta`      | 13   | `regular`        | handle · time, counts                                 |
| `caption`   | 12   | `regular`        | helpers, pills                                        |
| `input`     | 16   | `regular`        | text fields (16 stops iOS Safari zooming in on focus) |

A host that only sets `fonts` keeps working: the roles follow. To give the header
title its own font without touching the other serif text:

```ts
theme={{ typography: { title: { fontFamily: "Orbitron-Bold" } } }}
```

Some styles keep a heavier weight than their role (an author name is `label` in
`fonts.bold`); they still take the role's size.

Icons receive `weight: "fill"` in their active state (liked, reacted), so a
custom icon can swap glyphs there instead of filling the outline one.

## i18n

Framework-free, no i18next. 23 built-in locales ship as plain objects:
`en`, `es-ES`, `es-419`, `fr`, `fr-vous`, `de`, `it`, `pl`, `pt-PT`, `pt-BR`,
`ko`, `ro`, `uk`, `nl`, `ru`, `el`, `hu`, `sv`, `nb`, `da`, `hr`, `sk`, `cs`
(all exported by name, e.g.
`import { en, esES, es419, fr, frVous, de, it, pl, ptPT, ptBR, ko, ro, uk, nl, ru, el, hu, sv, nb, da, hr, sk, cs } from "@rocapine/community-ui"`).
Norwegian ships as Bokmål under `nb`; `no` / `no-NO` resolve to it.

```tsx
<CommunityUIProvider translations={{ locale: "pt-BR", overrides: { "rules.accept": "..." } }}>
```

Lookup order for a key: `overrides` → `catalog[locale]` (exact match) →
`catalog[baseLocale]` (base-language match — a locale not shipped verbatim
falls back to its language family's designated base: `es`/any other `es-*`
region falls back to `es-ES`, `pt`/any other `pt-*` region falls back to
`pt-PT`, and any other language's regional variant, e.g. `it-CH`, falls back
to its bare-language catalog, e.g. `it`) → `catalog.en` → the key itself
(never a blank string). A numeric `params.count` selects `<key>.<category>`
for the locale's CLDR plural category (`pluralCategory`, exported — `one`/`other`,
plus `few`/`many` for Polish and `few` for Ukrainian, Russian, Croatian, Czech, Slovak and Romanian, falling back to `.other` when a catalog only ships
the binary pair), i.e. `<key>.one` /
`<key>.other` (through the same fallback chain) before falling back to the
bare key — e.g. `t("feed.newPosts", { count: 3 })`.
Interpolation uses `{name}`-style placeholders, not i18next's `{{name}}`.

**Topic labels**: a topic's display label resolves through the key
`topics.<id>` — the `id` you gave it in `CommunityConfig.topics`. Built-in
ids (`news`, `general`, `question`, ...) already have translations in every
shipped locale; any topic id you invent needs its own `topics.<yourId>`
override in every locale you support, since it won't exist in the built-in
catalogs.

**Translation keys**: `translation.translatedFrom` / `translation.original` /
`translation.showOriginal` / `translation.showTranslation` (the per-item
caption line, see Translations below) and `language.en` / `.es` / `.pt` /
`.it` / `.pl` / `.fr` / `.de` / `.ko` / `.ro` / `.uk` / `.nl` / `.ru` / `.el` / `.hu` /
`.sv` / `.nb` / `.da` / `.hr` / `.sk` / `.cs` (language names used to fill in
`translation.translatedFrom`) ship in all 23 built-in locales.

**The `COMMUNITY_REACTION_PUSH_TEXT` caveat**: the reaction module's push
copy (server-side, in the `notify-reaction` Edge Function) is built-in and
localized per recipient for the common "one reactor" case across all 23
locales. The `COMMUNITY_REACTION_PUSH_TEXT` secret (see
`docs/backend-runbook.md`) overrides that template — but it is a **single
string, not a per-locale map**: setting it replaces the built-in copy for
every recipient locale at once with the one string you set (with `{name}`
substituted). If you set this secret, pick wording that reads acceptably in
translation, or don't set it and rely on the neutral built-in copy. The
"and N others" multi-reactor phrasing always comes from the built-in
per-locale table regardless — there is no secret for it.

## Icons

Not every app uses [expo-symbols](https://docs.expo.dev/versions/latest/sdk/symbols/),
so the icon set is injectable — `expo-symbols` is an optional peer
(see above), not a hard dependency. Every icon this package renders is
looked up by a semantic role name (`CommunityIconName`: `like`, `comment`,
`reaction`, `menu`, `back`, `close`, `send`, `bell`, `notificationsOn`,
`notificationsOff`, `search`, `adminSeal`, `pin`, `announcement`, `checkmark`,
`poll`, `add`, `warning`, `compose`, `image`, `reply`, `markAllRead`, `streak`,
`messages`, `groups`), never by a glyph name. `notificationsOn` / `notificationsOff`
(a group chat's notifications toggle) are new in 0.22.2: a complete set must add them. `image` (the composer's
"add an image" button) is new with the images module: a host that types a
**complete** `CommunityIconSet` must add it; at runtime a role you didn't pass
falls back to the default, so nothing breaks for a partial set.

```tsx
import { CommunityUIProvider, type CommunityIconSet } from "@rocapine/community-ui";
import { Feather } from "@expo/vector-icons";

// Bring your own icon library — map each role to a component that accepts
// { size?, color?, weight?: "regular" | "fill" | "bold" }.
const icons: Partial<CommunityIconSet> = {
  like: ({ size, color }) => <Feather name="heart" size={size} color={color} />,
  comment: ({ size, color }) => <Feather name="message-circle" size={size} color={color} />,
  menu: ({ size, color }) => <Feather name="more-horizontal" size={size} color={color} />,
  // ...the rest fall back to the built-in expo-symbols-backed (SF Symbols on iOS, Material Symbols on Android) defaults
};

<CommunityUIProvider icons={icons}>{/* your screens */}</CommunityUIProvider>;
```

Unset names fall back to `defaultIcons` (exported, expo-symbols-backed (SF Symbols on iOS, Material Symbols on Android)). Supply
every `CommunityIconName` and you never need `expo-symbols`
installed at all — the default set only `require`s it lazily, inside a
default icon's own render, so it throws a clear error (naming the fix:
install expo-symbols, or pass a complete `icons` set to
`CommunityUIProvider`) only if a default icon actually renders without it.
Read the merged set yourself with `useCommunityIcons()` (e.g. to build your
own slot content) — it returns the full `CommunityIconSet` (defaults merged
with your `icons` override), not just what you passed.

## Slots

Render-prop customization points that receive the SDK's own default node so
you can wrap, replace, or ignore it:

- `CommunityPost`'s `renderPostFooter?: (post: FeedPost, defaults: ReactNode, ctx) => ReactNode`
  and `renderReactionButton?: (post: FeedPost, defaultButton: ReactNode, ctx) => ReactNode`
  — passed through from `CommunityFeedScreen`'s own `slots` prop
  (`PostSlots`). `renderReactionButton` is how you swap the generic reaction
  button for something app-specific (e.g. a themed prayer/support sheet)
  while keeping everything else about the post card unchanged.
  `onPressReaction?: (post, ctx) => void` replaces the reaction's toggle: a
  tap calls it and records nothing, so your own flow can react at its end
  with `useReactToPost` (e.g. a prayer flow that reacts on "Amen"). For that
  flow's sheet, `<CommunityPost post={post} preview … />` renders a read-only
  quote of the post (author line, three lines of text, no footer or menu).
  If your slot opens its own native `Modal`, open it through
  `ctx.presentModal(() => setOpen(true))`: inside `ThreadSheet` (itself a
  Modal) it closes the thread first and opens yours once it's gone — iOS
  can't stack two Modals and would leave an invisible layer that blocks every
  touch. Elsewhere it just runs your callback.
  `ctx.reaction` is `{ active, count, toggle }`: a custom reaction button reads
  its state and toggles it (honouring `onPressReaction`) without a hook of its
  own. For a word next to the icon ("Yum"), no slot is needed:
  `modules.reaction: { key, label: "Yum" }`; the active colour is
  `colors.reaction`.
- `isOptimistic(post)` (core): true while a just-sent post/comment still has
  its temporary id. Server actions keyed on the id (reactions, likes, votes)
  must wait; the author fields are already yours.
- `NotificationInboxScreen`'s `renderInboxRow?: (item: InboxItem, defaults: ReactNode | null, meta) => ReactNode`
  — called for every row; `defaults` is a built-in row for a recognized kind
  (`like`/`comment`/`reply`/`reaction`/`admin_post`, the `group_*` events) or `null` for an
  app-defined custom kind the SDK doesn't know how to render itself (e.g. a
  `support_reply` notification your own backend inserts). `meta` is
  `{ unread, open, parts }`: `open()` does what tapping the built-in row does
  (opens the post, marks the item read), and `parts` (`icon`, `title`,
  `excerpt`, `timeLabel`) are the built-in row's pieces, so a row of your own
  design keeps the SDK's copy and icons.

## Screens

| Screen                    | Key props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CommunityFeedScreen`     | `onOpenProfile(userId, source?)`, `onOpenInbox?()`, `isFocused?: boolean` (pass your navigator's focus so new-post polling stops on other tabs), `header?: FeedHeaderConfig` (see Feed header), `composeRequest?` (see Attachments), `slots?: PostSlots`, `beforeCompose?`, `beforeSubmitComment?` (see Gating submissions), `topicRequest?` (see Topics), `postRequest?` (see Pushes), `bottomChrome?` (see Feed, composer and topics), `composeButton?`, `wrapList?` (see Native navigation)                                       |
| `ThreadSheet`             | `postId: string \| null`, `focusComment?: boolean` (open with the reply field focused), `onClose()`, `onOpenProfile(userId, source?)`, `onPressTopic?(topicId)` (see Topics), `slots?: PostSlots`, `beforeSubmitComment?` — self-contained sheet, render it once and drive it by `postId`; gates the first comment behind `RulesSheet` like the composer does                                                                                                                                                                        |
| `ProfileScreen`           | `userId: string`, `source?: "post" \| "comment"` (hand back the `source` from `onOpenProfile`, for the `profileOpened` event), `onOpenThread(postId, focusComment?)`, `onBack?()`, `onOpenBlockedMembers?()` (adds the "…" menu to your own profile, with "Blocked members" calling it; open `BlockedMembersScreen`), `topInset?: number` (feed `useSafeAreaInsets().top` when mounting it as a full-screen route), `onPressTopic?(topicId)` (see Topics), `slots?: PostSlots`, `header?`, `onHeaderChange?` (see Native navigation) |
| `ProfileEditSheet`        | `visible: boolean`, `onClose()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `NotificationInboxScreen` | `onOpenPost(postId)`, `onOpenCommunity?()` (row with no post attached), `onOpenMessages?({ groupId, preview? })` (groups module: the group a group event is about), `renderInboxRow?(item, defaults, { unread, open, parts })` (see Slots above); an announcement with no author reads `inbox.newsFromTeam` — override it with your app's name; `header?`, `onHeaderChange?` (see Native navigation)                                                                                                                                 |
| `BlockedMembersScreen`    | `onBack?()` — the members I blocked, each with Unblock; mount it from `ProfileScreen`'s `onOpenBlockedMembers` or your settings (a block hides both members from each other, so this is the way back); `header?`, `onHeaderChange?` (see Native navigation)                                                                                                                                                                                                                                                                          |

The groups module's screens (`MessagesScreen`, `ConversationScreen`,
`ExploreGroupsScreen`, `GroupDetailsScreen`, `GroupMembersScreen`) and their props are
in [`docs/integration.md`](../../docs/integration.md#messaging-groups-module).

Plus standalone components you can use directly: `PressableScale` (the
package's press feedback for buttons with a visible surface — a 0.98 scale-down,
no opacity change, optional `haptic`; icon buttons and links stay plain `Pressable`s), `CommunityPost`,
`PollBlock` (takes `showOriginal?: boolean` to render each option's
original `label` instead of its `translatedLabel`, mirroring the post/thread
toggle below), `NoticeCard`, `ComposerSheet` (the full-screen composer the feed's `+` opens; mount it yourself to compose from elsewhere), `Avatar`, `RulesSheet`, `ReportSheet`, and
the package's own `CommunitySheet` primitive (built on `@gorhom/bottom-sheet`, installed as a peer; no provider to mount).

See `examples/expo-app/App.tsx` for a complete, working wiring of
`CommunityFeedScreen` + `ProfileScreen` + `NotificationInboxScreen` +
`ThreadSheet` behind a simple `useState`-driven router.

## Native navigation

A host with its platform's own navigation (a native stack with the system back button,
a native tab bar) can draw the chrome around the SDK's screens itself. Every option
below is off by default.

**Pushed screens.** `ProfileScreen`, `NotificationInboxScreen`, `BlockedMembersScreen`,
`MessagesScreen`, `RequestsScreen`, `ConversationScreen`, `ExploreGroupsScreen`,
`GroupDetailsScreen` and `GroupMembersScreen` take `header?: "own" | "host"`. `"own"`
(the default) draws the screen's header row. `"host"` draws no row, no back button and no
top space (`ProfileScreen` ignores `topInset`): your header clears the top. The screen
then reports what its row would show to `onHeaderChange?(header: ScreenHeader)`, on
mount and each time it changes:

```ts
type ScreenHeader = {
  title: string;
  subtitle?: string; // e.g. "3 pending", "Online"
  onPressTitle?: () => void; // a DM's title opens the profile, a group's its details
  actions: ScreenHeaderAction[]; // the row's buttons, back excepted
};
type ScreenHeaderAction = {
  id: string; // stable, e.g. "more", "block"
  label: string; // localized, also the accessibility label
  icon?: CommunityIconName; // the icon role the row draws (draw it with useCommunityIcons())
  destructive?: boolean;
  disabled?: boolean;
  checked?: boolean; // a toggle's state
  onPress?: () => void;
  menu?: ScreenHeaderAction[]; // a menu the button opens, e.g. a profile's "…"
};
```

The callbacks always run the screen's latest state, so a header you set once keeps
working. Each screen reports:

| Screen                    | Title, subtitle                           | Actions                                                                     |
| ------------------------- | ----------------------------------------- | --------------------------------------------------------------------------- |
| `ProfileScreen`           | the member's name                         | `more` (menu): `blockedMembers` on your own profile, `block` on another's   |
| `NotificationInboxScreen` | `inbox.title`                             | `markAllRead` (with `inboxReadMode: "tap"`; `disabled` with nothing unread) |
| `BlockedMembersScreen`    | `blocked.title`                           | none                                                                        |
| `MessagesScreen`          | `messages.title`                          | `newMessage` (dms with the `"newMessage"` entry point)                      |
| `RequestsScreen`          | `dms.requests.title`, the pending count   | none                                                                        |
| `ConversationScreen`      | the peer's or group's name, who is online | `notify` (a group I'm active in; `checked` while notifications are on)      |
| `ExploreGroupsScreen`     | `groups.explore.title`                    | `create`                                                                    |
| `GroupDetailsScreen`      | `groups.details.title`                    | none                                                                        |
| `GroupMembersScreen`      | `groups.members.title`                    | none                                                                        |

`CommunityUIProvider`'s `screenHeader="host"` sets the default for every screen; a
screen's `header` wins. `onBack` keeps its role where the SDK leaves a screen by itself
(a block from a profile, a declined DM request). `MessagesScreen` without
`onOpenRequests` shows the requests inside itself with their own row: pass
`onOpenRequests` to push them as a route.

```tsx
<ProfileScreen
  userId={userId}
  onOpenThread={openThread}
  onBack={router.back}
  header="host"
  onHeaderChange={(h) =>
    navigation.setOptions({ title: h.title /* , header buttons from h.actions */ })
  }
/>
```

**Feed.** `composeButton={false}` removes the floating `+`; open the composer yourself
with `composeRequest={{ requestedAt: Date.now() }}` (same rules and `beforeCompose` gate),
e.g. from a `+` in your tab bar. `wrapList={(list) => …}` wraps the feed's scroll view,
e.g. in react-native-screens' `ScrollViewMarker` (its direct parent) so a native tab bar
follows the feed's scroll. The list comes first in the screen's tree, before the top bar
drawn over it, since a native tab bar looks for the screen's first scroll view.

## Feed header

`CommunityFeedScreen`'s header row is set by `header`: three zones, `left`,
`center` and `right`, each a row of items. The center zone stays centered whatever
the sides hold; a zone left out is empty. A `header` that sets no zone at all (only a
`background`, say) keeps the default zones; `left: []` hides the row.

| Item                                             | Shows                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `"title"`                                        | the community's name (the `title` translation key, `typography.title`)                                                          |
| `{ logo, height?, width?, accessibilityLabel? }` | an image, e.g. your logo (pass the source matching your theme); 32 high, square unless `width` is set                           |
| `"profile"`                                      | the user's avatar, opening their own profile through `onOpenProfile(myUid)`; drawn by `renderAvatar` with `placement: "header"` |
| `"search"`                                       | the search toggle                                                                                                               |
| `"inbox"`                                        | the notification bell, only with `modules.inbox` on and `onOpenInbox` given                                                     |
| `"online"`                                       | the live online count, only with `modules.presence` on (dropped otherwise)                                                      |

The default, `DEFAULT_FEED_HEADER`, is `{ left: ["profile"], center: ["title"], right: ["search", "inbox"] }`.

```tsx
<CommunityFeedScreen
  header={{
    left: [{ logo: require("./lotus.png"), accessibilityLabel: "Acme" }],
    center: ["title"],
    right: ["search"],
  }}
  …
/>
```

A left-aligned title is `left: ["title"]` with no `center`; a logo next to the name is
`center: [{ logo }, "title"]`.

### Backgrounds

- `header.background: { image?, color?, contentFit? }` paints behind the header row and
  the topic tabs, and moves with them when they hide on scroll.
- `header.topInset` (your safe area's top) hands the status bar area to the feed: stop
  padding it yourself, and the header background reaches behind the status bar. The bar
  then stops hiding at the status bar, so that area is never left empty.
- `CommunityUIProvider`'s `background: { image, contentFit?, opacity? }` sits fixed behind
  the feed, the notification center and profiles. Post rows turn transparent over it;
  sheets, the thread and the composer keep `colors.background`. The feed's top bar keeps
  its own background: `header.background: "community"` gives it this one, laid out for
  the whole screen and held still while the bar hides, so bar and feed read as one image.
- `colors.headerText` (title, header icons, selected tab) and `colors.headerTextMuted`
  (other tabs) default to `textPrimary` / `textMuted`: set them when the bar's
  background calls for other text, e.g. white over a dark image on a light theme.

```tsx
<CommunityUIProvider
  background={{ image: stars }}
  theme={{ colors: { headerText: "#FFF", headerTextMuted: "rgba(255,255,255,0.65)" } }}
>
  <CommunityFeedScreen header={{ background: "community", topInset: insets.top }} … />
</CommunityUIProvider>
```

## Feed, composer and topics

The feed is flat: full-width post rows separated by hairlines, the avatar in a
first column and `name › topic · time` on one line, the `…` menu at its end.
Topics are scrollable tabs. An event topic's tab is tinted in `accent`, an admin-only
topic's leads with the `announcement` icon; `CommunityUIProvider`'s
`topicStyles={{ nnn: { icon, color } }}` gives any topic its own icon and tint
instead. A body longer than six lines is cut with "View
more" at the end of its last line (tapping expands it for good). Times count
seconds, then minutes, hours, days, months and years. An admin's `…` menu also
pins and unpins a post: pinned posts lead "All" and their topic, newest pin first. A
topic holds at most `maxPinnedPerTopic` pinned posts (core config, default 1): pinning
one more shows a warning instead.

A round `+` button (bottom right, `feed.compose` label) opens `ComposerSheet`,
a full-screen page sheet: Cancel / Post on top, the topic pill under the
user's name, a toolbar on the keyboard with the photo and poll buttons and a
character ring. An admin also gets two options above the toolbar: "Pin" (the post
is pinned once created, within `maxPinnedPerTopic`) and, with the push module,
"Notify everyone" (the post is pushed to every member once published, even later by
moderation, and then appears in their notification center). With `adminPostsNotifyAll`
every admin post does that, and the option is not shown. Before it opens, the `+` asks for the community rules (first
time) and then awaits your `beforeCompose` (see Gating submissions). Posting
closes the sheet and publishes optimistically; a failed publish puts the draft
back for the next `+`, and Cancel on a draft asks to discard it.

**Topics.** Tapping a post's topic in the feed, its search results or its
thread selects that tab. Elsewhere it calls your `onPressTopic(topicId)`
(`ProfileScreen`, `ThreadSheet`); route back to the feed and pass
`topicRequest={{ topicId, requestedAt: Date.now() }}` — the feed applies it
each time `requestedAt` changes. Without `onPressTopic`, topics there are not
tappable.

**Comments.** A comment can be liked and replied to. Replies show one level
deep under their root comment; replying to a reply answers its author
("Replying to @handle" above the field). A reply notifies only the author of
the comment it answers.

**Host tab bar.** The feed's top bar hides as the reader scrolls down and
comes back on the way up. A host whose tab bar floats over the feed can hide it
in step: pass `bottomChrome={{ height, hidden }}`, where `height` is what the
bar covers (bottom safe area included) and `hidden` a Reanimated shared value
the feed writes from 0 (shown) to 1 (hidden); slide your bar by it. The list
clears the bar and the `+` button rides on it.

**Pushes.** Every community push carries `{ route: "/community", kind, postId }`.
To open the post from a tapped push, route to the feed and pass
`postRequest={{ postId, requestedAt: Date.now() }}` (applied each time
`requestedAt` changes), then call `useMarkPostNotificationsRead()(postId, kind)`
from core so the matching inbox items count as read.

**Avatars.** Every avatar the SDK draws (rows, comments, header button,
profiles, composer, edit preview) goes through `Avatar`. Pass
`renderAvatar={({ userId, groupId, name, url, size, admin, handle, placement, badges }) => …}` to `CommunityUIProvider`
to draw your own (e.g. a gradient per member, keyed by `userId`, and per group, keyed by
`groupId` on a group's picture); the default is the photo, else the initial on a flat colour.

**Member badges** (badges module). Declare your badges in `modules.badges`, e.g.
`{ pregnancy: { placements: ["post", "comment", "profile"] } }`, return their data
from `host.getBadges()` (`{ pregnancy: { month: 5 } }`), and draw them with
`renderMemberBadge={({ id, data, placement, size }) => …}` on `CommunityUIProvider`
(`size: "small"` next to a name, `"large"` on the profile; return null to show
nothing). It is called as a plain function, once per badge shown, so it must not call
hooks: return an element, `(p) => <MyBadge {...p} />`, and use hooks inside `MyBadge`. The profile shows each one above its `badge.<id>.label` string, and the
owner's profile sheet gets a `badge.<id>.toggle` switch per badge. Without a
renderer, `STREAK_BADGES` (`streak: { since }`, `bestStreak: { days }`) draw as the
built-in pills (`defaultMemberBadge`): the flame and label on a tint of
`streakBronze` / `streakSilver` / `streakGold`, nothing under one day.

**Online presence** (presence module). With `modules.presence` on, post, comment and
profile avatars carry a green dot while the member is online, the `"online"` header item
shows the count (a pill collapsing to a dot after `collapseAfterMs`, or with
`appearance: "text"` the dot and "N online" as plain text, always in full, the dot pulsing
once on the first arrival), and the profile edit sheet
gets an "Activity status" switch ("Show when I'm online"). A custom `renderAvatar` also receives `online: boolean`; the SDK draws the dot around it, so don't draw another. The host runs `startPresenceHeartbeat`, see the core README.

## Attachments

With `modules.attachments: { types: ["verse"], membersCanAttach: true }`, a post can
carry one reference to your app's content, `{ type, id }`. The post stores nothing
else: `CommunityUIProvider`'s `renderAttachment(attachment, { placement, open })`
draws the card from your own data (`placement`: `post`, `thread` or `composer`; null
for an unknown type), and `onOpenAttachment(attachment)` opens it in your app (its
call goes through the thread's modal handoff). To share from a detail screen, navigate
to the community and pass `composeRequest={{ attachment, text?, requestedAt: Date.now() }}`
to `CommunityFeedScreen`: the composer opens with the card, after the same rules and
`beforeCompose` gate as `+`. An attachment replaces a photo or a poll, and the post still
needs text (pushes and inbox rows would otherwise read it as a photo): pass a
`text` in the request to pre-fill it. Members can attach
only when `membersCanAttach` is true; admin accounts always can (enforced in the
UI).

## Images

With `modules.images: true` (core) and the backend `images` module installed:

- **Composer.** A photo button sits in the keyboard toolbar, disabled while a
  poll is open (a post carries a poll _or_ an image). The chosen photo shows
  under the text with a ✕; tapping the button again replaces it. Publish is
  enabled with text **or** an image.
- **Feed.** The image sits in the post's text column with `radius.md` corners,
  aspect ratio kept, height capped at 4:5 (taller is center-cropped) and wide
  images floored at 1.91:1; the frame has its final size before the pixels
  load, so nothing jumps. Tapping opens the full-screen viewer (pinch / double
  tap to zoom, swipe down to close).
- **Thread.** A comment's image is at most 60% of the comment column, same caps.
  In the reply bar, while the field is focused (or an image is attached), the
  avatar on the left becomes the add-image button; the photo shows as a small
  thumbnail above the bar. Inside the thread the viewer is an overlay within
  the sheet's own Modal — never a second Modal on top (iOS freezes).
- **Requirement.** `expo-image-manipulator` (native module ⇒ new build). It
  re-encodes every photo to JPEG 0.8, long edge ≤ 1600 px, which also strips
  EXIF/GPS; the original is never uploaded. Without it the image buttons are
  hidden and a dev build warns once.
- **Gating.** `beforeSubmitComment` drafts carry the attached
  `image?: LocalImage` (see Gating submissions).
- **Exports.** `ImageViewerHost` provides the full-screen viewer;
  `CommunityFeedScreen` and `ProfileScreen` already wrap themselves in it. A
  host that renders `CommunityPost` in its own screen wraps that screen in
  `ImageViewerHost` to get the viewer. A host that renders `CommunityPost`
  inside its own `CommunitySheet` must **not** wrap it: that would stack a
  second Modal on the sheet's. Image-only rows in the inbox read
  `image.photo` ("📷 Photo", in all 13 catalogs); the other new strings are
  `composer.addImage`, `composer.removeImage`, `a11y.openImage` and
  `a11y.closeImage`.

## Translations

When the translation module is on and a post, comment or poll has a
reader-locale translation, `CommunityPost` and `ThreadSheet`'s comment rows
show it by default with a caption line underneath — "Translated from
English · See original" — that toggles back to the original text on tap
(emitting `community_translation_toggled`). `PollBlock` follows the same
`showOriginal` state for its option labels. The display logic is exported
as pure helpers so you can build your own row: `displayText(item,
showOriginal)` picks the translation or the original text, and
`translationLine(t, item, showOriginal)` builds the caption string (or
`null` for an untranslated item) — both typed against the `Translatable`
shape `{ text, translation: { text, sourceLocale } | null }`.

## Gating submissions

`CommunityFeedScreen`'s `beforeCompose` runs when the `+` is tapped, once the
rules are accepted and before the composer opens (nothing has been typed
yet). `ThreadSheet`'s `beforeSubmitComment` (also forwarded by the feed)
intercepts a comment right before it is created. Both are async checks:

```ts
type BeforeCompose = () => Promise<boolean>;

type BeforeSubmitComment = (draft: {
  postId: string;
  body: string;
  image?: LocalImage; // images module
}) => Promise<boolean>;
```

Both props are optional and **default-inert** — omit them and behavior is
byte-identical to before they existed. When present, the SDK `await`s the
promise before its own mutation runs: resolving `true` lets the submit
through (or opens the composer); resolving `false` (or the promise rejecting)
aborts it silently — no mutation, no error UI, the comment draft kept exactly
as typed so the user can retry. A second tap during the await can't fire the
gate twice. Because `beforeCompose` runs before the composer's Modal exists,
it may present its own modal (a sign-in sheet, a paywall) — iOS can't stack
one on the composer.

A typical use is a Superwall paywall that only lets the post through once the
viewer is entitled. **The promise must settle on every path** — entitled,
paywall dismissed, paywall error — otherwise the submit button stays disabled
until the composer remounts:

```tsx
import { usePlacement } from "expo-superwall";

function useGate() {
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const { registerPlacement } = usePlacement({
    onDismiss: (_info, result) => {
      // Dismissed without converting → abort, keep the draft.
      if (result.type !== "purchased" && result.type !== "restored") pending.current?.(false);
    },
    onError: () => pending.current?.(false),
  });
  return (placement: string) =>
    new Promise<boolean>((resolve) => {
      pending.current = resolve;
      registerPlacement({ placement, feature: () => resolve(true) }).catch(() => resolve(false));
    });
}

const gate = useGate();
<CommunityFeedScreen
  onOpenProfile={openProfile}
  beforeCompose={() => gate("community_post")}
  beforeSubmitComment={() => gate("community_comment")}
/>;
```
