import { describe, expect, it, vi } from "vitest";
import { bindHeader, headerKey, type ScreenHeader } from "../utils/screenHeader";

const header = (onBlock: () => void, title = "Ada"): ScreenHeader => ({
  title,
  actions: [
    {
      id: "more",
      label: "More options",
      icon: "menu",
      menu: [{ id: "block", label: "Block Ada", destructive: true, onPress: onBlock }],
    },
  ],
});

describe("headerKey", () => {
  it("ignores new callback identities", () => {
    expect(headerKey(header(() => {}))).toBe(headerKey(header(() => {})));
  });

  it("changes with what the header shows", () => {
    const noop = () => {};
    expect(headerKey(header(noop, "Ada"))).not.toBe(headerKey(header(noop, "Grace")));
  });

  it("changes when a callback appears or goes away", () => {
    expect(headerKey({ title: "Chat", actions: [] })).not.toBe(
      headerKey({ title: "Chat", onPressTitle: () => {}, actions: [] }),
    );
  });
});

describe("bindHeader", () => {
  it("keeps what the header shows", () => {
    const bound = bindHeader(
      header(() => {}),
      () => header(() => {}),
    );
    expect(headerKey(bound)).toBe(headerKey(header(() => {})));
  });

  it("runs the latest callbacks, found by id, menus included", () => {
    const first = vi.fn();
    const latest = vi.fn();
    let current = header(first);
    const bound = bindHeader(current, () => current);
    current = header(latest);
    bound.actions[0].menu![0].onPress!();
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledOnce();
  });

  it("does nothing once the action is gone", () => {
    const onBlock = vi.fn();
    let current = header(onBlock);
    const bound = bindHeader(current, () => current);
    current = { title: "Ada", actions: [] };
    bound.actions[0].menu![0].onPress!();
    expect(onBlock).not.toHaveBeenCalled();
  });

  it("binds the title's tap too", () => {
    const open = vi.fn();
    const current: ScreenHeader = { title: "Group", onPressTitle: open, actions: [] };
    bindHeader(current, () => current).onPressTitle!();
    expect(open).toHaveBeenCalledOnce();
  });
});
