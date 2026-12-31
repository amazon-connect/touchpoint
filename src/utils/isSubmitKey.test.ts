import { describe, expect, it } from "vitest";

import { isSubmitKey, type SubmitKeyEvent } from "./isSubmitKey";

const keydown = (overrides: Partial<SubmitKeyEvent> = {}): SubmitKeyEvent => ({
  key: "Enter",
  shiftKey: false,
  isComposing: false,
  keyCode: 13,
  ...overrides,
});

describe("isSubmitKey", () => {
  it("submits on a plain Enter", () => {
    expect(isSubmitKey(keydown())).toBe(true);
  });

  it("does not submit on Shift+Enter", () => {
    expect(isSubmitKey(keydown({ shiftKey: true }))).toBe(false);
  });

  it("does not submit on other keys", () => {
    expect(isSubmitKey(keydown({ key: "a", keyCode: 65 }))).toBe(false);
  });

  it("does not submit when Enter confirms an IME composition", () => {
    expect(isSubmitKey(keydown({ isComposing: true, keyCode: 229 }))).toBe(
      false,
    );
  });

  // Safari fires the confirming keydown after `compositionend`, so
  // `isComposing` is already false and only `keyCode` 229 identifies it.
  it("does not submit on Safari's confirming Enter", () => {
    expect(isSubmitKey(keydown({ keyCode: 229 }))).toBe(false);
  });
});
