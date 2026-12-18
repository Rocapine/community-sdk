// A pushed screen's header row, handed to a host that draws its own native header
// (a native stack with the system back button). `header: "host"` on a screen, or
// `screenHeader: "host"` on `CommunityUIProvider`: the screen draws no row and reports
// what the row would show through `onHeaderChange`.
import { createContext, useContext, useEffect, useRef } from "react";
import type { CommunityIconName } from "../icons";

/** `"own"` (default): the screen draws its header row (back button, title, buttons).
 * `"host"`: no row and no top space; the host's header shows what `onHeaderChange`
 * reports. */
export type ScreenHeaderMode = "own" | "host";

/** A button the row offers (back excepted). */
export type ScreenHeaderAction = {
  /** Stable across renders, e.g. `"more"`, `"block"`. */
  id: string;
  /** Localized; also the accessibility label. */
  label: string;
  /** The icon the row draws, by role (see `CommunityIconName`). */
  icon?: CommunityIconName;
  destructive?: boolean;
  /** Shown but not tappable right now (e.g. "mark all as read" with nothing unread). */
  disabled?: boolean;
  /** A toggle's state (e.g. a group chat's notifications). */
  checked?: boolean;
  onPress?: () => void;
  /** A menu the button opens (e.g. a profile's "…"), in place of `onPress`. */
  menu?: ScreenHeaderAction[];
};

export type ScreenHeader = {
  title: string;
  subtitle?: string;
  /** The row's title opens something (a DM's profile, a group's details). */
  onPressTitle?: () => void;
  actions: ScreenHeaderAction[];
};

/** The props every pushed screen takes for this. */
export type ScreenHeaderProps = {
  /** Who draws the header row. Defaults to `CommunityUIProvider`'s `screenHeader`,
   * else `"own"`. */
  header?: ScreenHeaderMode;
  /** With `header: "host"`: called with the row's title and buttons, then again each
   * time they change. The callbacks inside always run the screen's latest state. */
  onHeaderChange?: (header: ScreenHeader) => void;
};

export const ScreenHeaderContext = createContext<ScreenHeaderMode>("own");

/** What the header shows, callbacks reduced to their presence: an unchanged key means
 * the host has nothing new to draw. */
export function headerKey(header: ScreenHeader): string {
  return JSON.stringify(header, (_key, value) => (typeof value === "function" ? true : value));
}

function findAction(actions: ScreenHeaderAction[], path: string[]): ScreenHeaderAction | undefined {
  let list: ScreenHeaderAction[] | undefined = actions;
  let found: ScreenHeaderAction | undefined;
  for (const id of path) {
    found = list?.find((action) => action.id === id);
    list = found?.menu;
  }
  return found;
}

/** `header` with callbacks that call the latest header's (found by id), so a header
 * reported once keeps working as the screen's state moves on. */
export function bindHeader(header: ScreenHeader, latest: () => ScreenHeader): ScreenHeader {
  const bind = (actions: ScreenHeaderAction[], path: string[]): ScreenHeaderAction[] =>
    actions.map((action) => {
      const at = [...path, action.id];
      return {
        ...action,
        onPress: action.onPress && (() => findAction(latest().actions, at)?.onPress?.()),
        menu: action.menu && bind(action.menu, at),
      };
    });
  return {
    ...header,
    onPressTitle: header.onPressTitle && (() => latest().onPressTitle?.()),
    actions: bind(header.actions, []),
  };
}

/** Whether the host draws the header; in that case, reports `header` to
 * `onHeaderChange` whenever what it shows changes. */
export function useScreenHeader(props: ScreenHeaderProps, header: ScreenHeader): boolean {
  const fallback = useContext(ScreenHeaderContext);
  const host = (props.header ?? fallback) === "host";
  const latest = useRef({ header, onHeaderChange: props.onHeaderChange });
  latest.current = { header, onHeaderChange: props.onHeaderChange };
  const key = host && props.onHeaderChange ? headerKey(header) : null;
  useEffect(() => {
    if (key === null) return;
    latest.current.onHeaderChange?.(bindHeader(latest.current.header, () => latest.current.header));
  }, [key]);
  return host;
}
