import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createConnectChatConversation } from "./conversation";

const KEY = "k".repeat(43);
// A contact of its own for each test: the page-wide key and socket state is per contact.
let contactCount = 0;
let CONTACT = "";
const item = () => `touchpointLiveSyncSessionKey-${CONTACT}`;
const keyFrame = () => ({
  classification: "liveSyncSessionKey",
  conversationId: CONTACT,
  sessionKey: KEY,
});

/** Enough of a WebSocket for reconnecting-websocket. */
class FakeSocket extends EventTarget {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static all: FakeSocket[] = [];
  readyState = 0;
  binaryType = "blob";
  constructor(public url: string) {
    super();
    FakeSocket.all.push(this);
  }
  open(): void {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  frame(data: unknown): void {
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(data) }),
    );
  }
  close(): void {
    this.readyState = 3;
  }
}

const fakeChatSession = () => {
  const handlers: Record<string, (event: unknown) => void> = {};
  const on = (name: string) => (cb: (event: unknown) => void) => {
    handlers[name] = cb;
  };
  return {
    handlers,
    session: {
      onMessage: on("message"),
      onConnectionEstablished: on("established"),
      onConnectionBroken: on("broken"),
      onTyping: on("typing"),
      onDeliveredReceipt: on("delivered"),
      onReadReceipt: on("read"),
      onEnded: on("ended"),
      connect: vi.fn(() => Promise.resolve()),
      getChatDetails: () => ({
        connectionDetails: { connectionToken: "conn-1" },
      }),
    },
  };
};

const nluPosts = () =>
  (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls
    .map(([url, init]) => ({
      url: url as string,
      headers: (init as RequestInit).headers as Record<string, string>,
    }))
    .filter((r) => r.url.includes("/nlu/"));
const contextPosts = () => nluPosts().filter((p) => p.url.endsWith("/context"));

const setup = async (onPost: () => void = () => undefined) => {
  const { session, handlers } = fakeChatSession();
  const connect = (window as any).connect;
  vi.spyOn(connect.ChatSession, "setGlobalConfig").mockImplementation(
    () => undefined,
  );
  vi.spyOn(connect.ChatSession, "create").mockReturnValue(session);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      onPost();
      return Promise.resolve({ status: 200, json: () => Promise.resolve({}) });
    }),
  );
  const handler = createConnectChatConversation({
    details: {
      contactId: CONTACT,
      participantId: "p-1",
      participantToken: "t-1",
    },
    globalConfig: { endpoint: "https://participant.example" },
    liveSync: {
      host: "ws.nlu.example.test",
      deploymentKey: "dk",
      apiKey: "ak",
    },
  }) as unknown as {
    sendContext: (c: Record<string, unknown>) => Promise<void>;
    sendStep: (p: {
      stepId: string;
      scriptId: string;
      apiKey: string;
    }) => Promise<void>;
  };
  await vi.waitFor(() => expect(handlers.message).toBeDefined());
  await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1));
  const ws = FakeSocket.all[0];
  if (ws == null) throw new Error("no socket");
  return { handler, handlers, ws };
};

describe("Live Sync session key on a Connect chat", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    FakeSocket.all = [];
    CONTACT = `contact-${++contactCount}`;
    window.sessionStorage.clear();
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts the context with the key once it comes, and sends it on script steps", async () => {
    const { handler, ws } = await setup();
    await handler.sendContext({ screen: "accounts" }); // before the socket opens: no key yet
    ws.open();
    expect(contextPosts()).toHaveLength(1);
    ws.frame(keyFrame());
    await vi.waitFor(() => expect(contextPosts()).toHaveLength(2));
    expect(contextPosts()[1]?.headers["nlx-session-key"]).toBe(KEY);
    expect(ws.url).toContain("protocol=2");
    await handler.sendStep({
      stepId: "s-1",
      scriptId: "j-1",
      apiKey: "script-key",
    });
    const step = nluPosts().find((p) => p.url.includes("/nlu/t/"));
    expect(step?.headers["nlx-session-key"]).toBe(KEY);
    expect(step?.headers["nlx-api-key"]).toBe("script-key");
    expect(window.sessionStorage.getItem(item())).toBe(KEY);
  });

  it("sends the context again, once, with a key that arrives after it was posted", async () => {
    vi.useFakeTimers();
    try {
      const { handler, ws } = await setup();
      await handler.sendContext({ screen: "accounts" });
      ws.open();
      await vi.advanceTimersByTimeAsync(3000); // no key in time: posted without one
      const before = contextPosts().length;
      ws.frame(keyFrame()); // the service learns of the conversation, and pushes the key
      await vi.advanceTimersByTimeAsync(10);
      expect(contextPosts()).toHaveLength(before + 1);
      expect(contextPosts().at(-1)?.headers["nlx-session-key"]).toBe(KEY);
    } finally {
      vi.useRealTimers();
    }
  });

  it("forgets the key when the chat's contact ends", async () => {
    const { handlers, ws } = await setup();
    ws.open();
    ws.frame(keyFrame());
    expect(window.sessionStorage.getItem(item())).toBe(KEY);
    handlers.ended?.({});
    expect(window.sessionStorage.getItem(item())).toBeNull();
  });
});
