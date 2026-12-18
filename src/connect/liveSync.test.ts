import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type LiveSyncSocketConfig,
  type LiveSyncSocketOptions,
  openLiveSyncSocket,
} from "./liveSync";

const KEY = "k".repeat(43);
const TICKET = "1".repeat(42) + "_";
const KEY_WAIT_MS = 2500;
// A contact of its own for each test: the page-wide key and socket state is per contact.
let contactCount = 0;
let CONTACT = "";
const item = () => `touchpointLiveSyncSessionKey-${CONTACT}`;

const config = (contactId = CONTACT): LiveSyncSocketConfig => ({
  host: "ws.nlu.acxd.connect.us-west-2.amazonaws.com",
  deploymentKey: "deployment-key",
  apiKey: "api-key",
  contactId,
  languageCode: "en-US",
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
  closed = false;
  constructor(public url: string) {
    super();
    FakeSocket.all.push(this);
  }
  get query(): URLSearchParams {
    return new URL(this.url).searchParams;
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
  drop(): void {
    this.readyState = 3;
    this.dispatchEvent(new CloseEvent("close"));
  }
  close(): void {
    this.readyState = 3;
    this.closed = true;
  }
}

const keyFrame = (key = KEY, conversationId = CONTACT) => ({
  classification: "liveSyncSessionKey",
  conversationId,
  sessionKey: key,
});

type Answer = { status: number; body?: unknown } | "network";

const fakeFetch = (answers: Answer[] = []) => {
  const requests: {
    url: string;
    headers: Record<string, string>;
    body: string;
  }[] = [];
  const impl = vi.fn((url: string, init: RequestInit) => {
    requests.push({
      url,
      headers: init.headers as Record<string, string>,
      body: init.body as string,
    });
    const answer = answers.shift() ?? { status: 200, body: { ticket: TICKET } };
    if (answer === "network")
      return Promise.reject(new TypeError("Failed to fetch"));
    return Promise.resolve({
      status: answer.status,
      json: () =>
        typeof answer.body === "string"
          ? Promise.reject(new SyntaxError("bad json"))
          : Promise.resolve(answer.body),
    });
  });
  return { impl: impl as unknown as typeof fetch, requests };
};

const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
};

const stubFetch = (impl: typeof fetch): void => {
  vi.stubGlobal("fetch", impl);
};

const latest = (): FakeSocket => {
  const ws = FakeSocket.all[FakeSocket.all.length - 1];
  if (ws == null) throw new Error("no socket");
  return ws;
};
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

const open = (extra: Partial<LiveSyncSocketOptions> = {}, cfg = config()) =>
  openLiveSyncSocket(cfg, {
    onAction: () => undefined,
    ...extra,
  });

describe("Live Sync socket", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.all = [];
    CONTACT = `contact-${++contactCount}`;
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("fetch", fakeFetch().impl);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("declares protocol 2, keeps the key out of the actions, stores it, and is ready when it comes", async () => {
    const storage = memoryStorage();
    const actions: unknown[] = [];
    let ready = 0;
    const socket = open({
      storage,
      onAction: (a) => actions.push(a),
      onReady: () => (ready += 1),
    });
    await tick();
    const ws = latest();
    expect(ws.query.get("protocol")).toBe("2");
    expect(ws.query.get("ticket")).toBeNull();
    ws.open();
    expect(ready).toBe(0); // waiting for the key
    ws.frame(keyFrame());
    ws.frame({ classification: "custom", action: "open_account" });
    expect(ready).toBe(1);
    expect(socket.sessionKey).toBe(KEY);
    expect(storage.items.get(item())).toBe(KEY);
    expect(actions).toEqual([
      { classification: "custom", action: "open_account" },
    ]);
    expect(ws.url).not.toContain(KEY);
    socket.close();
  });

  it("ignores a key for another contact or a malformed one", async () => {
    const socket = open();
    await tick();
    latest().open();
    latest().frame(keyFrame(KEY, "someone-else"));
    latest().frame(keyFrame("too-short"));
    expect(socket.sessionKey).toBeUndefined();
    socket.close();
  });

  it("is ready without a key after the wait, and again when a key arrives later", async () => {
    let ready = 0;
    const socket = open({ onReady: () => (ready += 1) });
    await tick();
    latest().open();
    await tick(KEY_WAIT_MS);
    expect(ready).toBe(1);
    latest().frame(keyFrame());
    expect(ready).toBe(2);
    expect(socket.sessionKey).toBe(KEY);
    socket.close();
  });

  it("reconnects with a fresh ticket while a key is held, and is ready at once", async () => {
    const { impl, requests } = fakeFetch();
    let ready = 0;
    stubFetch(impl);
    const socket = open({ onReady: () => (ready += 1) });
    await tick();
    latest().open();
    latest().frame(keyFrame());
    latest().drop();
    await tick(1000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(latest().query.get("ticket")).toBe(TICKET);
    expect(latest().query.get("protocol")).toBe("2");
    const request = requests[0];
    expect(request?.url).toBe(
      "https://nlu.acxd.connect.us-west-2.amazonaws.com/nlu/c/deployment-key/connect-en-US/reconnect-ticket",
    );
    expect(request?.headers["nlx-session-key"]).toBe(KEY);
    expect(request?.headers["nlx-api-key"]).toBe("api-key");
    expect(JSON.parse(request?.body ?? "{}")).toEqual({
      conversationId: CONTACT,
    });
    expect(request?.url).not.toContain(KEY);
    latest().open();
    expect(ready).toBe(2);
    socket.close();
  });

  it.each([403, 404])(
    "drops the key on a %d and connects without a ticket",
    async (status) => {
      const storage = memoryStorage();
      const { impl, requests } = fakeFetch([{ status }]);
      stubFetch(impl);
      const socket = open({ storage });
      await tick();
      latest().open();
      latest().frame(keyFrame());
      latest().drop();
      await tick(1000);
      expect(requests).toHaveLength(1);
      expect(latest().query.get("ticket")).toBeNull();
      expect(socket.sessionKey).toBeUndefined();
      expect(storage.items.size).toBe(0);
      socket.close();
    },
  );

  it.each<[string, Answer]>([
    ["a 503", { status: 503 }],
    ["a network failure", "network"],
    ["an unreadable answer", { status: 200, body: "not json" }],
  ])(
    "asks again once after %s, then connects without a ticket and keeps the key",
    async (_, answer) => {
      const { impl, requests } = fakeFetch([answer, answer]);
      stubFetch(impl);
      const socket = open();
      await tick();
      latest().open();
      latest().frame(keyFrame());
      latest().drop();
      await tick(3000);
      expect(requests).toHaveLength(2);
      expect(latest().query.get("ticket")).toBeNull();
      expect(socket.sessionKey).toBe(KEY);
      socket.close();
    },
  );

  it("reads a stored key back, so the first connect after a reload uses a ticket", async () => {
    const storage = memoryStorage();
    storage.setItem(item(), KEY);
    const socket = open({ storage });
    expect(socket.sessionKey).toBe(KEY);
    await tick();
    expect(latest().query.get("ticket")).toBe(TICKET);
    socket.close();
  });

  it("keeps the key in memory when storage is blocked", async () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    const socket = open({
      storage: { getItem: blocked, setItem: blocked, removeItem: blocked },
    });
    await tick();
    latest().open();
    latest().frame(keyFrame());
    expect(socket.sessionKey).toBe(KEY);
    socket.end();
    expect(socket.sessionKey).toBeUndefined();
  });

  it("runs one socket per contact: a newer one stops the older and shares the key", async () => {
    const older = open();
    await tick();
    const olderWs = latest();
    olderWs.open();
    olderWs.frame(keyFrame());
    const newer = open();
    expect(olderWs.closed).toBe(true);
    expect(newer.sessionKey).toBe(KEY);
    await tick();
    expect(latest().query.get("ticket")).toBe(TICKET);
    latest().open();
    // The older one doesn't come back, and its end leaves the key to the newer one.
    await tick(5000);
    expect(FakeSocket.all).toHaveLength(2);
    older.end();
    expect(newer.sessionKey).toBe(KEY);
    newer.end();
    expect(newer.sessionKey).toBeUndefined();
  });

  it("doesn't connect until a hidden page is shown", async () => {
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    const socket = open();
    await tick(1000);
    expect(FakeSocket.all).toHaveLength(0);
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await tick();
    expect(FakeSocket.all).toHaveLength(1);
    socket.close();
    visibility.mockRestore();
  });

  it("forgets the key at the end and stops", async () => {
    const storage = memoryStorage();
    const socket = open({ storage });
    await tick();
    latest().open();
    latest().frame(keyFrame());
    socket.end();
    expect(socket.sessionKey).toBeUndefined();
    expect(storage.items.size).toBe(0);
    latest().drop();
    await tick(5000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
