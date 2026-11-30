import { describe, expect, it } from "vitest";
import { SWIPE_REPLY_AT } from "../utils/chatGestures";
import { WHEEL_START, wheelSwipeStep } from "../utils/wheelSwipe";

describe("wheelSwipeStep", () => {
  it("leaves mostly vertical wheel events to the list", () => {
    expect(wheelSwipeStep(WHEEL_START, -4, 10)).toBeNull();
    expect(wheelSwipeStep(WHEEL_START, 5, -5)).toBeNull();
  });

  it("replies once, when the rightward travel crosses the threshold", () => {
    let state = WHEEL_START;
    const replies: boolean[] = [];
    for (let i = 0; i < 10; i++) {
      const step = wheelSwipeStep(state, -SWIPE_REPLY_AT / 4, 0)!;
      state = step.state;
      replies.push(step.reply);
    }
    expect(replies.filter(Boolean)).toHaveLength(1);
    expect(replies.indexOf(true)).toBe(3);
  });

  it("never moves the bubble left", () => {
    const step = wheelSwipeStep(WHEEL_START, 30, 0)!;
    expect(step.offset).toBe(0);
    expect(step.reply).toBe(false);
  });
});
