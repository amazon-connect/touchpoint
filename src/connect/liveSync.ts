/**
 * Live Sync action socket. Amazon Connect pushes page-driving actions (navigation,
 * form filling, custom actions) to the browser over a receive-only WebSocket; this opens
 * that socket, reconnecting as needed, and forwards each parsed message to `onAction`.
 *
 * The service can lock a conversation to the pages it has issued a session key, and refuse
 * Live Sync requests without it:
 *
 * - Every connect declares `protocol=2`. The service pushes the conversation's key as a socket
 *   message; it is kept for this contact and never reaches `onAction`.
 * - While a key is held, each reconnect first exchanges it for a single-use ticket
 *   (`POST …/reconnect-ticket`) and connects with `ticket=`.
 * - The key is kept in the given Web Storage, so a reload reconnects with it. It never goes in
 *   a URL or a log.
 */
import ReconnectingWebSocket from "reconnecting-websocket";
import { debug } from "../liveSync/debug";

/** Connection details for the Live Sync action socket. */
export interface LiveSyncSocketConfig {
  /** Host of the Live Sync action socket (e.g. `ws.nlu.acxd.connect.<region>.amazonaws.com`). */
  host: string;
  /** Deployment key for the Live Sync socket. */
  deploymentKey: string;
  /** API key for the Live Sync socket. */
  apiKey: string;
  /** Amazon Connect contact ID; sent as `conversationId` on the wire. */
  contactId: string;
  /** Language code; the channel key is `connect-<languageCode>`. */
  languageCode: string;
}

/** The part of the Web Storage API the session key needs. */
export type LiveSyncKeyStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

/** Options for {@link openLiveSyncSocket}. */
export interface LiveSyncSocketOptions {
  /** Called with each parsed action pushed by Amazon Connect. */
  onAction: (action: unknown) => void;
  /**
   * Called when context should be posted: once a connection is open and its key is in hand (or
   * has not come within {@link KEY_WAIT_MS}), and again whenever a key arrives later.
   */
  onReady?: () => void;
  /** Where the session key is kept across a reload. `null`: memory only. */
  storage?: LiveSyncKeyStorage | null;
}

/** A running Live Sync socket. */
export interface LiveSyncSocket {
  /** The session key the service issued for this contact, if one arrived. */
  readonly sessionKey: string | undefined;
  /** Stops the socket. The key is kept, for a socket that replaces this one. */
  close: () => void;
  /** The contact ended: stops the socket and forgets the key. */
  end: () => void;
}

/** How long a fresh connection waits for its key before posting without it. */
const KEY_WAIT_MS = 2500;
const TOKEN = /^[A-Za-z0-9_-]{32,512}$/;

/** The storage item for a contact. */
const sessionKeyItem = (contactId: string): string =>
  `touchpointLiveSyncSessionKey-${contactId}`;

// One socket per contact in the page: a newer one stops the older, and they share the key.
const keys = new Map<string, string>();
const owners = new Map<string, () => void>();

// Storage can be blocked (a third-party iframe): the key is then kept in memory only.
const safely = <T>(f: () => T): T | undefined => {
  try {
    return f();
  } catch {
    return undefined;
  }
};

/**
 * Opens the Live Sync action socket, reconnecting until {@link LiveSyncSocket.close} or
 * {@link LiveSyncSocket.end}.
 * @param config - socket connection details
 * @param options - callbacks, storage and test seams
 * @returns the running socket
 */
export const openLiveSyncSocket = (
  config: LiveSyncSocketConfig,
  options: LiveSyncSocketOptions,
): LiveSyncSocket => {
  const { storage } = options;
  const scope = `${config.host}|${config.contactId}`;
  const item = sessionKeyItem(config.contactId);
  const httpHost = config.host.replace(/^ws\./, "");

  if (!keys.has(scope)) {
    const stored = safely(() => storage?.getItem(item));
    if (stored != null && TOKEN.test(stored)) keys.set(scope, stored);
  }
  const putKey = (key: string): void => {
    keys.set(scope, key);
    safely(() => storage?.setItem(item, key));
  };
  const dropKey = (): void => {
    keys.delete(scope);
    safely(() => storage?.removeItem(item));
  };

  const fetchTicket = async (key: string): Promise<string | undefined> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(
          `https://${httpHost}/nlu/c/${config.deploymentKey}/connect-${config.languageCode}/reconnect-ticket`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "nlx-api-key": config.apiKey,
              "nlx-session-key": key,
            },
            body: JSON.stringify({ conversationId: config.contactId }),
          },
        );
        if (res.status === 403 || res.status === 404) {
          debug(
            `Reconnect ticket refused (${res.status}); the session key is dropped.`,
          );
          dropKey();
          return undefined;
        }
        if (res.status === 200) {
          const { ticket } = (await res.json()) as { ticket?: unknown };
          if (typeof ticket === "string" && TOKEN.test(ticket)) return ticket;
        }
      } catch {
        // Asked again below.
      }
      if (attempt === 0)
        await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    debug("No reconnect ticket; connecting without one.");
    return undefined;
  };

  // Called before every connect. It must not throw: the socket would stop reconnecting.
  let connectingWithTicket = false;
  const nextUrl = async (): Promise<string> => {
    const url = new URL(`wss://${config.host}/`);
    url.searchParams.set("deploymentKey", config.deploymentKey);
    url.searchParams.set("channelKey", `connect-${config.languageCode}`);
    url.searchParams.set("apiKey", config.apiKey);
    url.searchParams.set("conversationId", config.contactId);
    url.searchParams.set("type", "voice-plus");
    url.searchParams.set("protocol", "2");
    const key = keys.get(scope);
    const ticket = key != null ? await fetchTicket(key) : undefined;
    if (ticket != null) url.searchParams.set("ticket", ticket);
    connectingWithTicket = ticket != null;
    return url.href;
  };

  // A prerendered page or a link preview must not take the key.
  const hidden =
    typeof document !== "undefined" && document.visibilityState === "hidden";
  const socket = new ReconnectingWebSocket(nextUrl, [], {
    startClosed: hidden,
    minReconnectionDelay: 500,
    maxReconnectionDelay: 30000,
  });
  const onVisible = (): void => {
    if (document.visibilityState !== "visible") return;
    document.removeEventListener("visibilitychange", onVisible);
    socket.reconnect();
  };
  if (hidden) document.addEventListener("visibilitychange", onVisible);

  // A fresh connection waits briefly for the key, which the service pushes just after it opens.
  let keyWait: ReturnType<typeof setTimeout> | null = null;
  const stopKeyWait = (): void => {
    if (keyWait != null) clearTimeout(keyWait);
    keyWait = null;
  };
  const ready = (): void => {
    stopKeyWait();
    options.onReady?.();
  };
  socket.onopen = () => {
    stopKeyWait();
    if (connectingWithTicket || keys.has(scope)) {
      ready();
    } else {
      keyWait = setTimeout(ready, KEY_WAIT_MS);
    }
  };
  socket.onclose = stopKeyWait;
  socket.onmessage = (event) => {
    if (typeof event.data !== "string") return;
    let frame: Record<string, unknown> | null;
    try {
      frame = JSON.parse(event.data) as Record<string, unknown> | null;
    } catch {
      return; // Ignore malformed frames.
    }
    if (frame == null) return;
    if (frame.classification === "liveSyncSessionKey") {
      const key = frame.sessionKey;
      if (
        frame.conversationId === config.contactId &&
        typeof key === "string" &&
        TOKEN.test(key)
      ) {
        putKey(key);
        ready();
      }
      return;
    }
    options.onAction(frame);
  };

  const close = (): void => {
    stopKeyWait();
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisible);
    }
    socket.close();
    if (owners.get(scope) === close) owners.delete(scope);
  };
  const previous = owners.get(scope);
  if (previous != null) {
    debug("Another Live Sync socket for this contact took over.");
    previous();
  }
  owners.set(scope, close);

  return {
    get sessionKey() {
      return keys.get(scope);
    },
    close,
    end: () => {
      const replaced = owners.get(scope) !== close;
      close();
      if (!replaced) dropKey();
    },
  };
};
