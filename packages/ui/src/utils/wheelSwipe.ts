// Web trackpads: a two-finger swipe right on a message replies, like a finger swipe on a
// phone. The browser sends it as wheel events with no "release", so the reply fires once,
// at the threshold, and the gesture ends after a short pause between events.
import { swipeOffset, swipeTriggered } from "./chatGestures";

/** The pause (ms) between wheel events that ends a trackpad swipe. */
export const WHEEL_IDLE_MS = 160;

export type WheelSwipe = { travel: number; fired: boolean };
export const WHEEL_START: WheelSwipe = { travel: 0, fired: false };

/** One wheel event. Null when it is mostly vertical (the list's scroll, left alone);
 * otherwise the next state, the bubble's offset and whether this event replies. Fingers
 * moving right send a negative `deltaX` (natural scrolling). */
export function wheelSwipeStep(
  state: WheelSwipe,
  deltaX: number,
  deltaY: number,
): { state: WheelSwipe; offset: number; reply: boolean } | null {
  if (Math.abs(deltaX) <= Math.abs(deltaY)) return null;
  const travel = Math.max(0, state.travel - deltaX);
  const reply = !state.fired && swipeTriggered(travel);
  return { state: { travel, fired: state.fired || reply }, offset: swipeOffset(travel), reply };
}
