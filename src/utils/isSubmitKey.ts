/**
 * The parts of a native `keydown` event that decide whether it submits the
 * message input.
 */
export type SubmitKeyEvent = Pick<
  KeyboardEvent,
  "key" | "shiftKey" | "isComposing" | "keyCode"
>;

// `keyCode` reported for a keydown that an IME is handling.
const IME_PROCESSING_KEY_CODE = 229;

/**
 * Whether a `keydown` on the message input should send the message.
 *
 * Enter that confirms an IME composition (Japanese, Chinese, Korean, ...) must
 * not send. Safari fires that keydown after `compositionend`, when
 * `isComposing` is already false, so `keyCode` is checked as well.
 * @param event - the native keyboard event
 * @returns `true` for a plain Enter outside of an IME composition
 */
export const isSubmitKey = (event: SubmitKeyEvent): boolean =>
  event.key === "Enter" &&
  !event.shiftKey &&
  !event.isComposing &&
  event.keyCode !== IME_PROCESSING_KEY_CODE;
