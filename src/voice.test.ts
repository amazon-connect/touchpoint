import { beforeEach, describe, expect, it, vi } from "vitest";

import { type ConnectConversationHandler } from "./connect";
import { MissingAudioPermissionsError, initiateVoice } from "./voice";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}

const deferred = <T>(): Deferred<T> => {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const audioVideo = {
  bindAudioElement: vi.fn(() => Promise.resolve()),
  listAudioInputDevices: vi.fn(),
  startAudioInput: vi.fn(),
  stopAudioInput: vi.fn(() => Promise.resolve()),
  addObserver: vi.fn(),
  realtimeSubscribeToAttendeeIdPresence: vi.fn(),
  realtimeUnmuteLocalAudio: vi.fn(),
  realtimeMuteLocalAudio: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  stopContentShare: vi.fn(),
};

const sessions = vi.fn();

vi.mock("amazon-chime-sdk-js", () => ({
  ConsoleLogger: vi.fn(),
  DefaultDeviceController: vi.fn(),
  LogLevel: { WARN: 2 },
  MeetingSessionStatusCode: { Left: 1 },
  MeetingSessionConfiguration: class {
    credentials = { attendeeId: "local" };
  },
  DefaultMeetingSession: class {
    audioVideo = audioVideo;
    constructor() {
      sessions();
    }
  },
}));

let connectionData: Deferred<unknown>;
let devices: Deferred<Array<{ deviceId: string }>>;
let microphone: Deferred<undefined>;

const handler = {
  startWebRtcContact: () => connectionData.promise,
} as unknown as ConnectConversationHandler;

const connection = { meeting: {}, attendee: {} };

const audioElements = (): number => document.querySelectorAll("audio").length;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
  connectionData = deferred();
  devices = deferred();
  microphone = deferred();
  audioVideo.listAudioInputDevices.mockImplementation(() => devices.promise);
  audioVideo.startAudioInput.mockImplementation(() => microphone.promise);
});

describe("initiateVoice", () => {
  it("opens no microphone when aborted before the connection data returns, and connects on the next run", async () => {
    const controller = new AbortController();
    const aborted = initiateVoice(handler, {}, undefined, controller.signal);
    controller.abort();
    connectionData.resolve(connection);
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(sessions).not.toHaveBeenCalled();
    expect(audioVideo.listAudioInputDevices).not.toHaveBeenCalled();
    expect(audioVideo.startAudioInput).not.toHaveBeenCalled();
    expect(audioElements()).toBe(0);

    connectionData = deferred();
    const connected = initiateVoice(
      handler,
      {},
      undefined,
      new AbortController().signal,
    );
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    microphone.resolve(undefined);
    await connected;
    expect(audioVideo.startAudioInput).toHaveBeenCalledWith("mic");
    expect(audioVideo.start).toHaveBeenCalledTimes(1);
    expect(audioElements()).toBe(1);
  });

  it("opens no microphone when aborted while it lists the devices", async () => {
    const controller = new AbortController();
    const aborted = initiateVoice(handler, {}, undefined, controller.signal);
    connectionData.resolve(connection);
    await settle();
    expect(audioVideo.listAudioInputDevices).toHaveBeenCalledTimes(1);
    expect(audioElements()).toBe(1);
    controller.abort();
    expect(audioElements()).toBe(0);
    devices.resolve([{ deviceId: "mic" }]);
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(audioVideo.startAudioInput).not.toHaveBeenCalled();
    expect(audioVideo.start).not.toHaveBeenCalled();
    expect(audioElements()).toBe(0);
  });

  it("removes its audio element when aborted while the microphone opens, stops the microphone on a late grant, and connects on the next run", async () => {
    const controller = new AbortController();
    const aborted = initiateVoice(handler, {}, undefined, controller.signal);
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    await settle();
    expect(audioVideo.startAudioInput).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(audioElements()).toBe(0);
    expect(audioVideo.stopAudioInput).not.toHaveBeenCalled();
    microphone.resolve(undefined);
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(audioVideo.stopAudioInput).toHaveBeenCalledTimes(1);
    expect(audioVideo.start).not.toHaveBeenCalled();
    expect(audioElements()).toBe(0);

    connectionData = deferred();
    devices = deferred();
    microphone = deferred();
    const connected = initiateVoice(
      handler,
      {},
      undefined,
      new AbortController().signal,
    );
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    microphone.resolve(undefined);
    await connected;
    expect(audioVideo.start).toHaveBeenCalledTimes(1);
    expect(audioElements()).toBe(1);
  });

  it("rejects with the abort, not a permission error, when the microphone is denied after an abort", async () => {
    const controller = new AbortController();
    const aborted = initiateVoice(handler, {}, undefined, controller.signal);
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    await settle();
    controller.abort();
    expect(audioElements()).toBe(0);
    microphone.reject(new DOMException("denied", "NotAllowedError"));
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(audioVideo.start).not.toHaveBeenCalled();
    expect(audioElements()).toBe(0);
  });

  it("disconnects cleanly when aborted after it connected", async () => {
    const controller = new AbortController();
    const connected = initiateVoice(handler, {}, undefined, controller.signal);
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    microphone.resolve(undefined);
    const voiceHandler = await connected;
    expect(audioElements()).toBe(1);
    controller.abort();
    await voiceHandler.disconnect();
    expect(audioVideo.stop).toHaveBeenCalledTimes(1);
    expect(audioVideo.stopAudioInput).toHaveBeenCalledTimes(1);
    expect(audioElements()).toBe(0);
  });

  it("reports a denied microphone as missing permissions when nothing aborts", async () => {
    const failed = initiateVoice(
      handler,
      {},
      undefined,
      new AbortController().signal,
    );
    connectionData.resolve(connection);
    devices.resolve([{ deviceId: "mic" }]);
    microphone.reject(new DOMException("denied", "NotAllowedError"));
    await expect(failed).rejects.toBeInstanceOf(MissingAudioPermissionsError);
    expect(audioVideo.start).not.toHaveBeenCalled();
    expect(audioElements()).toBe(0);
  });
});
