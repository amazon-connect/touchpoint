import { act, type FC } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance,
} from "vitest";

import { type ConnectConversationHandler } from "../connect";
import { type Context } from "../core";
import { type VoiceState, initiateVoice } from "../voice";
import { FullscreenVoice } from "./FullscreenVoice";
import { type ScreenShareControl } from "./ScreenShare";
import { VoiceMini } from "./VoiceMini";

vi.mock("../voice", () => ({ initiateVoice: vi.fn() }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const fakeVoiceHandler = () => ({
  setMicrophone: vi.fn(() => Promise.resolve()),
  setSpeakers: vi.fn(() => Promise.resolve()),
  retry: vi.fn(() => Promise.resolve()),
  startScreenShare: vi.fn(() => Promise.resolve()),
  stopScreenShare: vi.fn(() => Promise.resolve()),
  disconnect: vi.fn(() => Promise.resolve()),
});

interface Call {
  voiceHandler: ReturnType<typeof fakeVoiceHandler>;
  signal: AbortSignal | undefined;
  resolve: () => void;
  reject: () => void;
  report: (change: Partial<VoiceState>) => void;
}

const connectedState: VoiceState = {
  isTerminated: false,
  isUserSpeaking: false,
  isApplicationSpeaking: false,
  isSpeakersEnabled: true,
  isMicEnabled: true,
  screenShare: "unavailable",
};

let calls: Call[];
let consoleError: MockInstance;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  calls = [];
  vi.mocked(initiateVoice)
    .mockClear()
    .mockImplementation(
      (_handler, _context, onStateChanged, signal) =>
        new Promise((resolve, reject) => {
          const voiceHandler = fakeVoiceHandler();
          calls.push({
            voiceHandler,
            signal,
            resolve: () => {
              resolve(voiceHandler);
            },
            reject: () => {
              reject(new Error("StartWebRTCContact failed"));
            },
            report: (change) => {
              onStateChanged?.({ ...connectedState, ...change });
            },
          });
        }),
    );
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  expect(
    consoleError.mock.calls.filter(
      ([message]) => message !== "[touchpoint] voice connection failed:",
    ),
  ).toEqual([]);
  consoleError.mockRestore();
});

const run = (step: () => void): Promise<void> =>
  act(async () => {
    step();
  });

interface ViewProps {
  handler: ConnectConversationHandler;
  context: Context;
  onVoiceSessionEnded: () => void;
  onScreenShareChange: (control: ScreenShareControl | null) => void;
}

const FullscreenView: FC<ViewProps> = (props) => (
  <FullscreenVoice
    colorMode="light"
    responses={[]}
    speakersEnabled={true}
    showTranscript={false}
    modalityComponents={{}}
    {...props}
  />
);

const MiniView: FC<ViewProps> = (props) => (
  <VoiceMini
    responses={[]}
    showTranscript={false}
    modalityComponents={{}}
    onClose={undefined}
    {...props}
  />
);

const handlerA = {} as ConnectConversationHandler;
const handlerB = {} as ConnectConversationHandler;
const contextA: Context = { page: "a" };
const contextB: Context = { page: "b" };

describe.each([
  { name: "FullscreenVoice", View: FullscreenView, micLabel: "Voice" },
  { name: "VoiceMini", View: MiniView, micLabel: "Microphone" },
])("$name", ({ View, micLabel }) => {
  let ended: Mock<() => void>;
  let screenShare: Mock<(control: ScreenShareControl | null) => void>;

  beforeEach(() => {
    ended = vi.fn();
    screenShare = vi.fn();
  });

  const show = ({
    handler = handlerA,
    context = contextA,
    viewKey = 0,
  }: {
    handler?: ConnectConversationHandler;
    context?: Context;
    viewKey?: number;
  } = {}): Promise<void> =>
    run(() => {
      root.render(
        <View
          key={viewKey}
          handler={handler}
          context={context}
          onVoiceSessionEnded={ended}
          onScreenShareChange={screenShare}
        />,
      );
    });

  const click = (
    button: HTMLButtonElement | null | undefined,
  ): Promise<void> => {
    if (button == null) {
      throw new Error("The button is not on screen");
    }
    return run(() => {
      button.click();
    });
  };

  const micButton = (): HTMLButtonElement | null =>
    container.querySelector<HTMLButtonElement>(
      `button[aria-label="${micLabel}"]:not([disabled])`,
    );

  const retryButton = (): HTMLButtonElement | undefined =>
    Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Retry",
    );

  const expectLoader = (): void => {
    expect(micButton()).toBeNull();
    expect(retryButton()).toBeUndefined();
    expect(container.textContent).not.toContain("The conversation has ended");
  };

  const expectShows = async (shown: Call): Promise<void> => {
    await click(micButton());
    for (const call of calls) {
      if (call === shown) {
        expect(call.voiceHandler.setMicrophone).toHaveBeenCalled();
      } else {
        expect(call.voiceHandler.setMicrophone).not.toHaveBeenCalled();
      }
    }
  };

  it("disconnects a call that connects after the view unmounts", async () => {
    await show();
    await run(() => {
      root.unmount();
    });
    expect(calls[0].signal?.aborted).toBe(true);
    await run(() => {
      calls[0].resolve();
    });
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("disconnects a call that connects in the same update as the unmount", async () => {
    await show();
    await act(async () => {
      calls[0].resolve();
      await Promise.resolve();
      root.unmount();
    });
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("disconnects a connected call when the view unmounts", async () => {
    await show();
    await run(() => {
      calls[0].resolve();
    });
    await expectShows(calls[0]);
    await run(() => {
      root.unmount();
    });
    expect(calls[0].signal?.aborted).toBe(true);
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("disconnects a retried call that connects after the view unmounts", async () => {
    await show();
    await run(() => {
      calls[0].reject();
    });
    await click(retryButton());
    expect(calls).toHaveLength(2);
    await run(() => {
      root.unmount();
    });
    await run(() => {
      calls[1].resolve();
    });
    expect(calls[1].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("disconnects the first call when the context changes while it connects", async () => {
    await show({ context: contextA });
    await show({ context: contextB });
    expect(calls).toHaveLength(2);
    expect(initiateVoice).toHaveBeenLastCalledWith(
      handlerA,
      contextB,
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(calls[0].signal?.aborted).toBe(true);
    expect(calls[1].signal?.aborted).toBe(false);
    await run(() => {
      calls[0].resolve();
    });
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    expectLoader();
    await run(() => {
      calls[1].resolve();
    });
    await expectShows(calls[1]);
    expect(calls[1].voiceHandler.disconnect).not.toHaveBeenCalled();
  });

  it("keeps the second call when the first connects after it", async () => {
    await show({ context: contextA });
    await show({ context: contextB });
    await run(() => {
      calls[1].resolve();
    });
    await run(() => {
      calls[0].resolve();
    });
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    await expectShows(calls[1]);
    expect(calls[1].voiceHandler.disconnect).not.toHaveBeenCalled();
  });

  it("keeps the second call when the first fails after it", async () => {
    await show({ context: contextA });
    await show({ context: contextB });
    await run(() => {
      calls[1].resolve();
    });
    await run(() => {
      calls[0].reject();
    });
    expect(consoleError).not.toHaveBeenCalled();
    expect(retryButton()).toBeUndefined();
    await expectShows(calls[1]);
  });

  it("disconnects the first call when the handler changes after it connected", async () => {
    await show({ handler: handlerA });
    await run(() => {
      calls[0].resolve();
    });
    await show({ handler: handlerB });
    expect(calls).toHaveLength(2);
    expect(initiateVoice).toHaveBeenLastCalledWith(
      handlerB,
      contextA,
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    expectLoader();
    await run(() => {
      calls[1].resolve();
    });
    await expectShows(calls[1]);
    expect(calls[1].voiceHandler.disconnect).not.toHaveBeenCalled();
  });

  it("stops showing a shared screen when the handler changes", async () => {
    await show({ handler: handlerA });
    await run(() => {
      calls[0].resolve();
    });
    await run(() => {
      calls[0].report({ screenShare: "sharing" });
    });
    expect(screenShare).toHaveBeenLastCalledWith(
      expect.objectContaining({ state: "sharing" }),
    );
    await show({ handler: handlerB });
    expectLoader();
    expect(screenShare).toHaveBeenLastCalledWith(null);
    await run(() => {
      calls[1].resolve();
    });
    await expectShows(calls[1]);
    await run(() => {
      root.unmount();
    });
    expect(calls[1].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("ignores state changes from a call it replaced", async () => {
    await show({ handler: handlerA });
    await run(() => {
      calls[0].resolve();
    });
    await show({ handler: handlerB });
    await run(() => {
      calls[1].resolve();
    });
    await run(() => {
      calls[0].report({ isTerminated: true });
    });
    expect(ended).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("The conversation has ended");
    await expectShows(calls[1]);
  });

  it("reports the end of the call it shows", async () => {
    await show();
    await run(() => {
      calls[0].resolve();
    });
    await run(() => {
      calls[0].report({ isTerminated: true });
    });
    expect(ended).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("The conversation has ended");
  });

  it("leaves the ended view when the context changes", async () => {
    await show({ context: contextA });
    await run(() => {
      calls[0].resolve();
    });
    await run(() => {
      calls[0].report({ isTerminated: true });
    });
    await show({ context: contextB });
    expectLoader();
    await run(() => {
      calls[1].resolve();
    });
    await expectShows(calls[1]);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("shows the loader, not Retry, when the context changes after a failure", async () => {
    await show({ context: contextA });
    await run(() => {
      calls[0].reject();
    });
    expect(retryButton()).toBeDefined();
    await show({ context: contextB });
    expectLoader();
    await run(() => {
      calls[1].reject();
    });
    await click(retryButton());
    await run(() => {
      calls[2].resolve();
    });
    await expectShows(calls[2]);
    expect(consoleError).toHaveBeenCalledTimes(2);
  });

  it("disconnects a retried call when the context changes after it connected", async () => {
    await show({ context: contextA });
    await run(() => {
      calls[0].reject();
    });
    await click(retryButton());
    await run(() => {
      calls[1].resolve();
    });
    await show({ context: contextB });
    expect(calls).toHaveLength(3);
    expect(calls[1].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    await run(() => {
      calls[2].resolve();
    });
    await expectShows(calls[2]);
    expect(calls[2].voiceHandler.disconnect).not.toHaveBeenCalled();
  });

  it("disconnects a retried call when the context changes while it connects", async () => {
    await show({ context: contextA });
    await run(() => {
      calls[0].reject();
    });
    await click(retryButton());
    await show({ context: contextB });
    expect(calls).toHaveLength(3);
    expect(calls[1].signal?.aborted).toBe(true);
    expectLoader();
    await run(() => {
      calls[1].resolve();
    });
    expect(calls[1].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    await run(() => {
      calls[2].resolve();
    });
    await expectShows(calls[2]);
    expect(calls[2].voiceHandler.disconnect).not.toHaveBeenCalled();
  });

  it("disconnects the first view's call and keeps the remounted view's call", async () => {
    await show({ viewKey: 1 });
    await show({ viewKey: 2 });
    expect(calls).toHaveLength(2);
    await run(() => {
      calls[1].resolve();
    });
    await run(() => {
      calls[0].resolve();
    });
    expect(calls[0].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
    await expectShows(calls[1]);
    expect(calls[1].voiceHandler.disconnect).not.toHaveBeenCalled();
    await run(() => {
      root.unmount();
    });
    expect(calls[1].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });

  it("connects on Retry after failing twice", async () => {
    await show();
    await run(() => {
      calls[0].reject();
    });
    await click(retryButton());
    expectLoader();
    await run(() => {
      calls[1].reject();
    });
    await click(retryButton());
    await run(() => {
      calls[2].resolve();
    });
    expect(consoleError).toHaveBeenCalledTimes(2);
    await expectShows(calls[2]);
    await run(() => {
      root.unmount();
    });
    expect(calls[2].voiceHandler.disconnect).toHaveBeenCalledTimes(1);
  });
});
