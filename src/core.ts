import { adjust } from "ramda";
import ReconnectingWebSocket from "reconnecting-websocket";
import { v4 as uuid } from "uuid";
import packageJson from "../package.json";

/**
 * Package version
 */
export const version: string = packageJson.version;

// use a custom Console to indicate we really want to log to the console and it's not incidental. `console.log` causes an eslint error
const Console = console;

/**
 * The configuration necessary to create a conversation.
 */
export interface Config {
  /**
   * The URL at which your conversational application is running. Fetch this from the application's API channel tab.
   * Currently, there are a few ways to specify the application URL:
   * - (recommended) leave out `applicationUrl` and specify `protocol`, `host`, `deploymentKey` and `channelKey`.
   * - specify the full `applicationUrl` as well as the `protocol`.
   * - (legacy) specify the `applicationUrl` generated either as an HTTP or websocket URL. Use `experimental.streamHttp` to control streaming.
   */
  applicationUrl?: string;
  /**
   * Specify the protocol (http, websocket or httpWithStreaming)
   */
  protocol?: Protocol;
  /**
   * Hostname of the application deployment, without a leading `https://`.
   */
  host?: string;
  /**
   * Deployment key.
   */
  deploymentKey?: string;
  /**
   * Channel key.
   */
  channelKey?: string;
  /**
   * API key.
   */
  apiKey?: string;
  /**
   * Headers to forward to the NLX API.
   */
  headers?: Record<string, string>;
  /**
   * Set `conversationId` to continue an existing conversation. If not set, a new conversation will be started (and a new conversationId will be generated internally).
   */
  conversationId?: string;
  /**
   * Setting the `userID` allows it to be searchable in application history, as well as usable via `{System.userId}` in the flow.
   */
  userId?: string;
  /**
   * When `responses` is set, initialize the chatHandler with historical messages. This is useful when restoring a previous conversation, that perhaps started on a different page.
   */
  responses?: Response[];
  /**
   * When set, this overrides the default failure message ("We encountered an issue. Please try again soon.").
   */
  failureMessage?: string;
  /**
   * The language code to use for the application. In the browser this can be fetched with `navigator.language`.
   * If you don't have translations, hard-code this to the language code you support.
   */
  languageCode: LanguageCode;
  /**
   * @hidden @internal
   * this should only be used for NLX internal testing.
   */
  environment?: Environment;
  /**
   * Specifies whether the conversation is using bidirectional Voice+ (if so, an additional command socket will be opened).
   */
  bidirectional?: boolean;
  /**
   * Experimental settings
   * @internal
   */
  experimental?: {
    /**
     * Check whether HTTP streaming should be enabled. Defaults to `true`.
     * @deprecated use the protocol setting instead.
     */
    streamHttp?: boolean;
    /**
     * Simulate alternative channel types
     */
    channelType?: string;
    /**
     * Prevent the `languageCode` parameter to be appended to the application URL - used in special deployment environments such as the sandbox chat inside Dialog Studio
     */
    completeApplicationUrl?: boolean;
  };
}

/**
 * A bundle of functions to interact with a conversation, created by {@link createConversation}.
 */
export interface ConversationHandler {
  /**
   * Send user's message
   * @param text - the user's message
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   */
  sendText: (text: string, context?: Context) => void;
  /**
   * Send [slots](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/slots-custom#slot-settings) to the application.
   * @param slots - The slots to populate
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   */
  sendSlots: (slots: SlotsRecordOrArray, context?: Context) => void;
  /**
   * Respond to [a choice](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/nodes#user-choice) from the application.
   * @param choiceId - The `choiceId` is in the {@link ApplicationResponse}'s `.payload.messages[].choices[].choiceId` fields
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   * @param metadata - links the choice to the specific message and node in the conversation.
   */
  sendChoice: (
    choiceId: string,
    context?: Context,
    metadata?: ChoiceRequestMetadata,
  ) => void;
  /**
   * Respond to a [multi-select choice](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/nodes#user-choice) from the application with the choices picked (one or more).
   * The choice ids are sent to the application as one answer (`choiceIds`). An empty list is a valid answer (nothing picked): it is sent as `choiceIds: []`, and the application resolves it.
   * Setting `metadata` ensures that local state's `selectedChoiceIds` on the corresponding {@link ApplicationResponse} is set, and adds the answer to the transcript.
   * @param choiceIds - The `choiceId`s picked, in the order picked, from the {@link ApplicationResponse}'s `.payload.messages[].choices[]` field
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   * @param metadata - links the choices to the specific message and node in the conversation.
   */
  sendChoices: (
    choiceIds: string[],
    context?: Context,
    metadata?: ChoiceRequestMetadata,
  ) => void;

  /**
   * Trigger the welcome flow. This should be done when the user starts interacting with the conversation.
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   */
  sendWelcomeFlow: (context?: Context) => void;

  /**
   * Trigger the welcome [intent](https://docs.studio.nlx.ai/intents/introduction-to-intents). This should be done when the user starts interacting with the conversation.
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the intent.
   * @deprecated use `sendWelcomeFlow` instead
   * @hidden
   */
  sendWelcomeIntent: (context?: Context) => void;

  /**
   * Trigger a specific flow.
   * @param flowId - the flow to trigger. The id is the name under the application's _Flows_.
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   */
  sendFlow: (flowId: string, context?: Context) => void;

  /**
   * Trigger a specific [intent](https://docs.studio.nlx.ai/intents/introduction-to-intents).
   * @param intentId - the intent to trigger. The id is the name under the application's _Intents_.
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the intent.
   * @deprecated use `sendFlow` instead
   * @hidden
   */
  sendIntent: (intentId: string, context?: Context) => void;

  /**
   * Send context without sending a message
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/build-with-nlx/flows/context-variables#what-are-context-variables) for usage later in the flow.
   */
  sendContext: (context: Context) => Promise<void>;

  /**
   * Obtain Voice credentials to run the experience in voice.
   * @internal
   * @returns Voice credentials in promise form
   */
  getVoiceCredentials: (
    context?: Context,
    options?: { autoTriggerWelcomeFlow?: boolean },
  ) => Promise<VoiceCredentials>;

  /**
   * Append messages manually to the transcript. This is an advanced feature that allows routing and aggregation of different chat message
   * sources.
   * @param response - the response with optional timestamps.
   */
  appendMessageToTranscript: (
    response:
      | (Omit<ApplicationResponse, "receivedAt"> & { receivedAt?: Time })
      | (Omit<UserResponse, "receivedAt"> & { receivedAt?: Time })
      | (Omit<FailureMessage, "receivedAt"> & { receivedAt?: Time })
      | (Omit<NoticeResponse, "receivedAt"> & { receivedAt?: Time }),
  ) => void;

  /**
   * Send a combination of choice, slots, and flow in one request.
   * @param request -
   * @param context - [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
   */
  sendStructured: (request: StructuredRequest, context?: Context) => void;

  /**
   * Submit feedback about a response.
   * @param url - The URL comming from the Application response `metadata.feedbackURL` field.
   * @param feedback - Either a numerical rating or a textual comment.
   */
  submitFeedback: (
    url: string,
    feedback: { rating?: number; comment?: string },
  ) => Promise<void>;
  /**
   * Subscribe a callback to the conversation. On subscribe, the subscriber will receive all of the Responses that the conversation has already received.
   * @param subscriber - The callback to subscribe
   * @returns A function to unsubscribe the callback.
   */
  subscribe: (subscriber: Subscriber) => () => void;
  /**
   * Unsubscribe a callback from the conversation.
   * @param subscriber - The callback to unsubscribe
   */
  unsubscribe: (subscriber: Subscriber) => void;
  /**
   * Unsubscribe all callback from the conversation.
   */
  unsubscribeAll: () => void;
  /**
   * Get the current conversation ID if it's set, or undefined if there is no conversation.
   */
  currentConversationId: () => string | undefined;
  /**
   * Get the current language code
   */
  currentLanguageCode: () => LanguageCode;
  /**
   * Set the language code
   */
  setLanguageCode: (languageCode: LanguageCode) => void;
  /**
   * Forces a new conversation. If `clearResponses` is set to true, will also clear historical responses passed to subscribers.
   * Retains all existing subscribers.
   */
  reset: (options?: {
    /**
     * If set to true, will clear historical responses passed to subscribers.
     */
    clearResponses?: boolean;
  }) => void;
  /**
   * Removes all subscribers and, if using websockets, closes the connection.
   */
  destroy: () => void;

  /**
   * Optional {@link RequestOverride} function used to bypass the application request and handle them in a custom fashion
   */
  setRequestOverride: (override: RequestOverride | undefined) => void;
  /**
   * Add a listener to one of the handler's custom events
   */
  addEventListener: (
    event: ConversationHandlerEvent,
    handler: EventHandlers[ConversationHandlerEvent],
  ) => void;
  /**
   * Remove a listener to one of the handler's custom events
   */
  removeEventListener: (
    event: ConversationHandlerEvent,
    handler: EventHandlers[ConversationHandlerEvent],
  ) => void;
  /**
   * Send voicePlus message
   * @internal
   */
  sendVoicePlusContext: (context: VoicePlusContext) => void;
  /**
   * Set interim message. Setting `undefined` clears the current interim message.
   * @param message - interim message.
   */
  setInterimMessage: (message?: string) => void;
}

/**
 * [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
 */
export type Context = Record<string, any>;

/**
 * Values to fill an flow's [attached slots](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/setup#attached-slots).
 *
 * An array of `SlotValue` objects is equivalent to a {@link SlotsRecord}.
 */
export interface SlotValue {
  /**
   * The attached slot's name
   */
  slotId: string;
  /**
   * Usually this will be a discrete value matching the slots's [type](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/setup#custom-vs-built-in-slots).
   * for custom slots, this can optionally be the value's ID.
   */
  value: any;
}

/**
 * The protocol used to communicate with the application
 */
export enum Protocol {
  /**
   * Supported for development purposes only
   */
  Http = "http",
  /**
   * Supported for development purposes only
   */
  HttpWithStreaming = "httpWithStreaming",
  /**
   * Regular encrypted HTTPS, without support for post-escalation message handling, interim messages and other streaming features.
   */
  Https = "https",
  /**
   * Encrypted HTTPS with streaming enabled. This is the default setting and supports interim messages. Does not support post-escalation message handling.
   */
  HttpsWithStreaming = "httpsWithStreaming",
  /**
   * Websocket, with support for post-escalation message handling.
   */
  Websocket = "websocket",
}

/**
 * Response type
 */
export enum ResponseType {
  /**
   * Response from the application
   */
  Application = "bot",
  /**
   * Response from the user
   */
  User = "user",
  /**
   * Generic failure (cannot be attributed to the application)
   */
  Failure = "failure",
  /**
   * Notices for important conversation events like agent joined
   */
  Notice = "notice",
}

/**
 * Values to fill an flow's [attached slots](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/setup#attached-slots).
 *
 * `SlotRecord` Keys are the attached slot's name
 *
 * `SlotRecord` Values are usually a discrete value matching the slots's [type](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/setup#custom-vs-built-in-slots).
 * for custom slots, this can optionally be the value's ID.
 *
 * A `SlotsRecord` is equivalent to an array of {@link SlotValue} objects.
 */
export type SlotsRecord = Record<string, any>;

/**
 * Values to fill an flow's [attached slots](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/setup#attached-slots).
 *
 * Supports either a {@link SlotsRecord} or an array of {@link SlotValue} objects
 */
export type SlotsRecordOrArray = SlotsRecord | SlotValue[];

/**
 * A message from the application
 *
 * See also:
 * - {@link UserResponse}
 * - {@link FailureMessage}
 * - {@link FailureMessage}
 * - {@link Response}
 */
export interface ApplicationResponse {
  /**
   * The application response type
   */
  type: ResponseType.Application;
  /**
   * When the response was received
   */
  receivedAt: Time;
  /**
   * The payload of the response
   */
  payload: ApplicationResponsePayload;
  /**
   * Who sent the response. Defaults to {@link ParticipantRole.Application} when not set.
   */
  participantRole?: ParticipantRole;
  /**
   * Display name of the sender, if known.
   */
  participantName?: string;
}

/**
 * The kind of participant an application response is attributed to.
 */
export enum ParticipantRole {
  /**
   * The application (bot)
   */
  Application = "bot",
  /**
   * A human agent
   */
  Agent = "agent",
}

/**
 * Delivery status of an outbound user message, derived from Amazon Connect
 * message receipts (`sendMessage` acknowledgement, delivered and read receipts).
 * @category Basics
 */
export type MessageStatus =
  "sending" | "sent" | "delivered" | "read" | "failed";

/**
 * The payload of the application response
 */
export interface ApplicationResponsePayload {
  /**
   * If there isn't some interaction by this time, the conversation will expire.
   */
  expirationTimestamp?: number;
  /**
   * The active conversation ID. If not set, a new conversation will be started.
   */
  conversationId?: string;
  /**
   * Any messages from the application.
   */
  messages: ApplicationMessage[];
  /**
   * Global state about the current conversation
   * as well as whether the client should poll for more application responses.
   */
  metadata?: ApplicationResponseMetadata;
  /**
   * If configured, the [node's payload](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/overview/nodes#node-payload).
   */
  payload?: string;
  /**
   * If configured, the node's modalities and their payloads.
   */
  modalities?: ModalityPayloads;
  /**
   * If the node is set to send context, the whole context associated with the conversation.
   */
  context?: Context;
}

/**
 * Payloads for modalities as a key-value pair by modality name
 */
export type ModalityPayloads = Record<string, any>;

/**
 * The payload of the `ToolApproval` modality: the application asks the user to approve or
 * decline an action before it goes ahead. Answer with {@link StructuredRequest.toolApproval}.
 */
export interface ToolApprovalPayload {
  /**
   * Identifies the approval request. Echo it back in the answer.
   */
  approvalId: string;
  /**
   * The tool the application wants to use.
   */
  toolName?: string;
  /**
   * The question to put to the user.
   */
  message?: string;
  /**
   * The `approvalId` of an earlier request this one supersedes, because the user's answer to it
   * was unclear.
   */
  replaces?: string;
  /**
   * The answers on offer. When omitted, a plain approve/deny pair is shown.
   */
  actions?: Array<{
    /** Identifies the action. */
    id: string;
    /** What the button says; also sent as the user's utterance. */
    label: string;
    /** Whether choosing this action approves the tool use. */
    approved: boolean;
  }>;
}

/**
 * The payload of the `ToolApprovalResult` modality: how an approval request was settled.
 */
export interface ToolApprovalResultPayload {
  /**
   * The request this settles.
   */
  approvalId: string;
  /**
   * How it was settled. Unknown values are treated as `"no_decision"`.
   */
  outcome: "approved" | "declined" | "no_decision";
}

/**
 * Global state about the current conversation
 * as well as whether the client should poll for more application responses.
 */
export interface ApplicationResponseMetadata {
  /**
   * The conversation's flow ID (called `intentId` here for legacy reasons).
   */
  intentId?: string;
  /**
   * Whether the current conversation has been marked as incomprehension.
   */
  escalation?: boolean;
  /**
   * Whether the current conversation has been marked frustrated
   */
  frustration?: boolean;
  /**
   * Whether the current conversation has been marked as incomprehension.
   */
  incomprehension?: boolean;
  /**
   * Upload URL's
   */
  uploadUrls: UploadUrl[];
  /**
   * Whether the client should poll for more application responses.
   */
  hasPendingDataRequest?: boolean;
  /**
   * Knowledge base sources
   */
  sources?: KnowledgeBaseResponseSource[];

  /**
   * URL to use for submitting feedback about this response. See `feedbackConfig` for what the expected feedback type is.
   *
   * You can pass this as the first argument to `submitFeedback`.
   */
  feedbackUrl?: string;

  /**
   * If present, the application would like to collect feedback from the user.
   */
  feedbackConfig?: FeedbackConfiguration;
}

/**
 * Response for knowlege base sources
 */
export interface KnowledgeBaseResponseSource {
  /**
   * File name
   */
  fileName?: string;
  /**
   * Page number
   */
  pageNumber?: number;
  /**
   * Content
   */
  content?: string;
  /**
   * Metadata
   */
  metadata?: Record<string, unknown>;
  /**
   * Presigned URL for direct retrieval
   */
  presignedUrl?: string;
}

/**
 * Metadata for the individual application message
 * as well as whether the client should poll for more application responses.
 */
export interface ApplicationMessageMetadata {
  /**
   * The message node's flow ID (called `intentId` here for legacy reasons).
   */
  intentId?: string;
}

/**
 * The kind of an {@link ApplicationMessage}: {@link ApplicationMessageType.Text} for ordinary messages,
 * {@link ApplicationMessageType.Control} for status lines about the conversation itself.
 */
export enum ApplicationMessageType {
  /**
   * An ordinary message from the application
   */
  Text = "text",
  /**
   * A status line about the conversation itself
   */
  Control = "control",
}

/**
 * A message from the application, as well as any choices the user can make.
 */
export interface ApplicationMessage {
  /**
   * A unique identifier for the message.
   */
  messageId?: string;
  /**
   * The node id that this message is associated with.
   * This is must be sent with a choice when the user is changing a previously sent choice.
   */
  nodeId?: string;
  /**
   * The body of the message. Show this to the user.
   */
  text: string;
  /**
   * The kind of message. `"control"` messages are status lines about the conversation itself
   * (for example, a handoff between participants) rather than something the application says
   * to the user. Absent for ordinary messages.
   */
  type?: ApplicationMessageType;
  /**
   * A selection of choices to show to the user. They may choose one of them, or several when the message is `multiSelect`.
   */
  choices: Choice[];
  /**
   * Whether the end user may pick more than one of the choices.
   */
  multiSelect?: boolean;
  /**
   * Metadata
   */
  metadata?: ApplicationMessageMetadata;
  /**
   * After a choice has been made by the user, this will be updated locally to the selected choice id.
   * This field is set locally and does not come from the application.
   */
  selectedChoiceId?: string;
  /**
   * After a multi-select choice has been answered with {@link ConversationHandler.sendChoices}, this
   * will be updated locally to the selected choice ids, in the order picked.
   * This field is set locally and does not come from the application.
   */
  selectedChoiceIds?: string[];
}

/**
 * The upload destination for handling conversing with files
 */
export interface UploadUrl {
  /**
   * The URL of the upload
   */
  url: string;
  /**
   * The ID of the upload
   */
  uploadId: string;
}

/**
 * A choices to show to the user.
 */
export interface Choice {
  /**
   * `choiceId` is used by `sendChoice` to let the user choose this choice.
   */
  choiceId: string;
  /**
   * The text of the choice
   */
  choiceText: string;
  /**
   * An optional, schemaless payload for the choice.
   */
  choicePayload?: any;
}

/**
 * A message from the user
 *
 * See also:
 * - {@link ApplicationResponse}
 * - {@link NoticeResponse}
 * - {@link FailureMessage}
 * - {@link Response}
 *
 */
export interface UserResponse {
  /**
   * The user response type
   */
  type: ResponseType.User;
  /**
   * When the response was received
   */
  receivedAt: Time;
  /**
   * The payload of the response
   */
  payload: UserResponsePayload;
  /**
   * Delivery status of the message. Only user messages carry a status.
   */
  status?: MessageStatus;
  /**
   * Correlates the message with its delivery receipts.
   */
  statusToken?: string;
}

/**
 * The payload of the user response
 */
export type UserResponsePayload =
  | {
      /**
       * Set when `sendText` is called.
       */
      type: "text";
      /**
       * The user's message
       */
      text: string;
      /**
       * [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
       */
      context?: Context;
    }
  | {
      /**
       * Set when `sendChoice` is called.
       */
      type: "choice";
      /**
       * The `choiceId` passed to `sendChoice`
       * Correlates to a `choiceId` in the {@link ApplicationResponse}'s `.payload.messages[].choices[].choiceId` fields
       */
      choiceId: string;
      choiceIds?: never;
      /**
       * [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
       */
      context?: Context;
    }
  | {
      /**
       * Set when `sendChoices` is called.
       */
      type: "choice";
      /**
       * The `choiceIds` passed to `sendChoices`, in the order picked.
       */
      choiceIds: string[];
      choiceId?: never;
      /**
       * [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
       */
      context?: Context;
    }
  | ({
      /**
       * Set when `sendStructured` is called.
       */
      type: "structured";
      /**
       * [Context](https://docs.nlx.ai/platform/nlx-platform-guide/flows-and-building-blocks/advanced/context-variables) for usage later in the flow.
       */
      context?: Context;
    } & StructuredRequest);

// Failure message

/**
 * A failure message is received when the NLX api is unreachable, or sends an unparsable response.
 *
 * See also:
 * - {@link ApplicationResponse}
 * - {@link NoticeResponse}
 * - {@link UserResponse}
 * - {@link Response}
 */
export interface FailureMessage {
  /**
   * The failure response type
   */
  type: ResponseType.Failure;
  /**
   * The payload only includes an error message.
   */
  payload: {
    /**
     * The error message is either the default, or the `failureMessage` set in the {@link Config}.
     */
    text: string;
  };
  /**
   * When the failure occurred.
   */
  receivedAt: Time;
}

/**
 * A message from the user
 *
 * See also:
 * - {@link ApplicationResponse}
 * - {@link FailureMessage}
 * - {@link Response}
 *
 */
export interface NoticeResponse {
  /**
   * The notice response type
   */
  type: ResponseType.Notice;
  /**
   * When the response was received
   */
  receivedAt: Time;
  /**
   * The payload of the response
   */
  payload: {
    /**
     * The error message is either the default, or the `failureMessage` set in the {@link Config}.
     */
    text: string;
  };
}

/**
 * A response from the application or the user.
 */
export type Response =
  ApplicationResponse | UserResponse | NoticeResponse | FailureMessage;

/**
 * The time value in milliseconds since midnight, January 1, 1970 UTC.
 */
export type Time = number;

/**
 * Configuration for feedback collection. You can use this to render an appropriate feedback widget in your application.
 */
export interface FeedbackConfiguration {
  /** Unique identifier for the feedback collection. */
  feedbackId: string;
  /** Human readable name of this feedback collection. */
  feedbackName: string;
  /**
   * Type of feedback being collected.
   * At the moment only binary feedback is supported, but we plan to introduce more types in the future.
   * Hence your code should make sure to check the `type` attribute to make sure the expected feedback type is handled.
   */
  feedbackType: FeedbackType;
  /** Whether comments are enabled for this feedback collection. */
  commentsEnabled: boolean;
  /** Optional question to show to the user when collecting feedback. */
  question?: string;
  /** Labels for individual feedback UI elements as customised by the builder. */
  labels: {
    /** Label for positive feedback */
    positive?: string;
    /** Label for negative feedback */
    negative?: string;
    /** Label for comment */
    comment?: string;
  };
}

/**
 * @inline @hidden
 */
export type FeedbackType = {
  /** A binary feedback type is a thumbs up/down sort of choice. */
  type: "binary";
  /** Configuration specific to binary feedback. */
  config: BinaryFeedbackConfig;
};

/**
 * @inline @hidden
 */
export interface BinaryFeedbackConfig {
  /** Value to send for positive feedback. Default `1`. */
  positiveValue: number;
  /** Value to send for negative feedback. Default `-1`. */
  negativeValue: number;
}

// Config and state

/**
 * @hidden
 */
export type Environment = "production" | "development";

const welcomeIntent = "NLX.Welcome";

const defaultFailureMessage = "We encountered an issue. Please try again soon.";

const normalizeSlots = (
  slotsRecordOrArray: SlotsRecordOrArray,
): SlotValue[] => {
  if (Array.isArray(slotsRecordOrArray)) {
    return slotsRecordOrArray;
  }
  return Object.entries(slotsRecordOrArray).map(([key, value]) => ({
    slotId: key,
    value,
  }));
};

const normalizeStructuredRequest = (
  structured: StructuredRequest,
): NormalizedStructuredRequest => ({
  ...structured,
  intentId: structured.flowId ?? structured.intentId,
  slots:
    structured.slots != null
      ? normalizeSlots(structured.slots)
      : structured.slots,
});

/**
 * The body of `sendStructured`
 * Includes a combination of choice, slots, and flow in one request.
 */
export interface StructuredRequest {
  /**
   * The `choiceId` is in the {@link ApplicationResponse}'s `.payload.messages[].choices[].choiceId` fields
   */
  choiceId?: string;
  /**
   * The answer to a multi-select choice: the `choiceId`s picked, in the order picked.
   */
  choiceIds?: string[];
  /**
   * Required if you want to change a choice that's already been sent.
   * The `nodeId` can be found in the corresponding {@link ApplicationMessage}.
   */
  nodeId?: string;
  /**
   * The intent to trigger. The `intentId` is the name under the application's _Intents_.
   * @deprecated use `flowId` instead.
   */
  intentId?: string;
  /**
   * The flow to trigger. The `flowId` is the name under the application's _Flows_.
   */
  flowId?: string;
  /**
   * The slots to populate
   */
  slots?: SlotsRecordOrArray;
  /**
   * The answer to a `ToolApproval` modality.
   */
  toolApproval?: {
    /** The `approvalId` of the request being answered. */
    approvalId: string;
    /** Whether the tool use is approved. */
    approved: boolean;
  };
  /**
   * Upload ID
   */
  uploadIds?: string[];
  /**
   * Upload utterance
   */
  utterance?: string;
  /**
   * @hidden
   * This is used internally to indicate that the client is polling the application for more data.
   */
  poll?: boolean;
}

/**
 * Normalized structured request with a single way to represent slots
 */
export type NormalizedStructuredRequest = StructuredRequest & {
  /**
   * Only array-form slots are allowed for the purposes of sending to the backend
   */
  slots?: SlotValue[];
};

/**
 * The request data actually sent to the application, slightly different from {@link UserResponsePayload}, which includes some UI-specific information
 */
export interface ApplicationRequest {
  /**
   * The current conversation ID
   */
  conversationId?: string;
  /**
   * The current user ID
   */
  userId?: string;
  /**
   * Request context, if applicable
   */
  context?: Context;
  /**
   * Main request
   */
  request: {
    /**
     * Unstructured request
     */
    unstructured?: {
      /**
       * Request body text
       */
      text: string;
    };
    /**
     * Structured request
     */
    structured?: StructuredRequest & {
      /**
       * Only array-form slots are allowed for the purposes of sending to the backend
       */
      slots?: SlotValue[];
    };
  };
}

/**
 * Credentials to connect to a Voice channel
 */
export interface VoiceCredentials {
  /**
   * Voice Connection URL
   */
  url: string;
  /**
   * Voice room name
   */
  roomName: string;
  /**
   * Voice token
   */
  token: string;
  /**
   * Voice participant name
   */
  participantName: string;
}

/**
 * Helps link the choice to the specific message in the conversation.
 */
export interface ChoiceRequestMetadata {
  /**
   * The index of the {@link Response} associated with this choice.
   * Setting this ensures that local state's `selectedChoiceId` (or `selectedChoiceIds`, for {@link ConversationHandler.sendChoices}) on the corresponding {@link ApplicationResponse} is set.
   * It is not sent to the application.
   */
  responseIndex?: number;
  /**
   * The index of the {@link ApplicationMessage} associated with this choice.
   * Setting this ensures that local state's `selectedChoiceId` (or `selectedChoiceIds`, for {@link ConversationHandler.sendChoices}) on the corresponding {@link ApplicationResponse} is set.
   * It is not sent to the application.
   */
  messageIndex?: number;
  /**
   * Required if you want to change a choice that's already been sent.
   * The `nodeId` can be found in the corresponding {@link ApplicationMessage}.
   */
  nodeId?: string;
  /**
   * Intent ID, used for sending to the NLU to allow it to double-check.
   * @deprecated use `flowId` instead.
   */
  intentId?: string;
  /**
   * Flow ID, used for sending to the NLU to allow it to double-check.
   */
  flowId?: string;
}

/**
 * Language code named for clarity, may restrict it to a finite list
 */
export type LanguageCode = string;

/**
 * Instead of sending a request to the application, handle it in a custom fashion
 * @param applicationRequest - The {@link ApplicationRequest} that is being overridden
 * @param appendResponse - A method to append the {@link ApplicationResponsePayload} to the message history
 */
export type RequestOverride = (
  applicationRequest: ApplicationRequest,
  appendResponse: (res: ApplicationResponsePayload) => void,
) => void;

/**
 * Voice+ context, type to be defined
 */
export type VoicePlusContext = any;

/**
 * Messages sent to the Voice+ socket
 */
export interface VoicePlusMessage {
  /**
   * Voice+ context
   */
  context: VoicePlusContext;
}

/**
 * Handler events
 * @event voicePlusCommand
 */
export type ConversationHandlerEvent = "voicePlusCommand" | "interimMessage";

/**
 * Voice+ command listener
 */
export type VoicePlusCommandListener = (payload: any) => void;

/**
 * Interim message listener
 */
export type InterimMessageListener = (message?: string) => void;

/**
 * Dictionary of handler methods per event
 */
export interface EventHandlers {
  /**
   * Voice+ command event handler
   */
  voicePlusCommand: VoicePlusCommandListener;
  /**
   * Interim message event handler
   */
  interimMessage: InterimMessageListener;
}

interface InternalState {
  responses: Response[];
  languageCode: string;
  conversationId: string;
  userId?: string;
}

const fromInternal = (internalState: InternalState): Response[] =>
  internalState.responses;

const safeJsonParse = (val: string): any => {
  try {
    const json = JSON.parse(val);
    return json;
  } catch (_err) {
    return null;
  }
};

/**
 * The callback function for listening to all responses.
 */
export type Subscriber = (response: Response[], newResponse?: Response) => void;

const getHost = (url: string): string =>
  url.match(
    /(bots\.dev\.studio\.nlx\.ai|bots\.studio\.nlx\.ai|apps\.nlx\.ai|dev\.apps\.nlx\.ai)/g,
  )?.[0] ?? "apps.nlx.ai";

interface Connection {
  protocol: Protocol;
  host: string;
  deploymentKey: string;
  channelKey: string;
  apiKey: string;
}

/**
 * Parse configuration into structured connection information, taking into account `applicationUrl`-based configs.
 * @param config - client configuration.
 * @returns connection - connection information, or `null` if the configuration is invalid.
 */
const parseConnection = (config: Config): Connection | null => {
  const applicationUrl = config.applicationUrl ?? "";
  const apiKey = config.apiKey ?? config.headers?.["nlx-api-key"] ?? "";
  const protocol =
    config.protocol ??
    /**
     * Backwards-compatibility: if a websocket URL was specified, assume it's websocket. Otherwise, look at the legacy experimental streamsetting
     * and only assume non-streaming if it's explicitly set to false.
     */
    (isWebsocketUrl(applicationUrl)
      ? Protocol.Websocket
      : config.experimental?.streamHttp === false
        ? Protocol.Https
        : Protocol.HttpsWithStreaming);
  if (
    config.host != null &&
    config.channelKey != null &&
    config.deploymentKey != null
  ) {
    return {
      protocol,
      apiKey,
      host: config.host,
      channelKey: config.channelKey,
      deploymentKey: config.deploymentKey,
    };
  }
  // `applicationUrl`-based definition: websocket case
  if (isWebsocketUrl(applicationUrl)) {
    const host = getHost(applicationUrl);
    const url = new URL(applicationUrl);
    const params = new URLSearchParams(url.search);
    const channelKey = params.get("channelKey");
    const deploymentKey = params.get("deploymentKey");
    if (channelKey != null && deploymentKey != null) {
      return { protocol, channelKey, deploymentKey, host, apiKey };
    }
    return null;
  }
  // `applicationUrl`-based definition: http case
  const urlObject = new URL(applicationUrl);
  const host = urlObject.host;
  const match = /^\/c\/([^/]+)\/([^/]+)$/.exec(urlObject.pathname);
  const deploymentKey = match?.[1];
  const channelKey = match?.[2];
  if (deploymentKey != null && channelKey != null) {
    return {
      protocol:
        // Correction for the dev case
        urlObject.protocol === "http:"
          ? config.experimental?.streamHttp === false
            ? Protocol.Http
            : Protocol.HttpWithStreaming
          : protocol,
      channelKey,
      deploymentKey,
      host,
      apiKey,
    };
  }
  return null;
};

const toWebsocketUrl = (connection: Connection): string => {
  return `wss://us-east-1-ws.${connection.host}?deploymentKey=${connection.deploymentKey}&channelKey=${connection.channelKey}&apiKey=${connection.apiKey}`;
};

const toHttpUrl = (connection: Connection): string => {
  return `${connection.protocol === Protocol.Http ? "http" : "https"}://${connection.host}/c/${connection.deploymentKey}/${connection.channelKey}`;
};

const isWebsocketUrl = (url: string): boolean => {
  return url.indexOf("wss://") === 0;
};

type Timer = ReturnType<typeof setInterval>;

/**
 * A single message as the application sends it: a `message` chunk when streaming, or an entry of `messages` otherwise.
 */
type RawMessage = Partial<ApplicationMessage> & {
  text: string;
  /** Node payload, if configured. */
  payload?: string;
  /** Modalities attached to this particular message. */
  modalities?: ModalityPayloads;
};

/** Receives a message of the turn. Becomes its own response in the transcript. */
type OnMessage = (message: RawMessage) => void;

/** Receives turn-level data (`conversationId`, `metadata`, `context`, ...), merged into all of the turn's responses. */
type OnTurnData = (data: Record<string, any>) => void;

/**
 * Deliver a reply that arrived whole (non-streamed HTTP, websocket) the way a stream would have:
 * message by message, then the turn-level data. The reply's own modalities and payload go on the last message.
 */
const deliverReply = (
  reply: any,
  onMessage: OnMessage,
  onTurnData: OnTurnData,
): void => {
  const { messages, modalities, payload, ...rest } = reply ?? {};
  const list: RawMessage[] = Array.isArray(messages) ? messages : [];
  list.forEach((message, i) => {
    onMessage(
      i === list.length - 1
        ? {
            ...message,
            modalities: message.modalities ?? modalities,
            payload: message.payload ?? payload,
          }
        : message,
    );
  });
  onTurnData(rest);
};

const fetchUserMessage = async ({
  fullApplicationUrl,
  apiKey,
  headers,
  body,
  stream,
  eventListeners,
  onMessage,
  onTurnData,
}: {
  fullApplicationUrl: string;
  apiKey: string;
  headers: Record<string, string>;
  body: ApplicationRequest;
  stream: boolean;
  eventListeners: ConversationHandlerEventListeners;
  onMessage: OnMessage;
  onTurnData: OnTurnData;
}): Promise<void> => {
  const streamRequest = async (body: ApplicationRequest): Promise<void> => {
    eventListeners.interimMessage.forEach(
      (listener: InterimMessageListener) => {
        listener("Thinking...");
      },
    );
    const response = await fetch(fullApplicationUrl, {
      method: "POST",
      headers: {
        ...headers,
        "nlx-api-key": apiKey,
        "Content-Type": "application/json",
        // Legacy header
        "nlx-sdk-version": packageJson.version,
        "nlx-core-version": packageJson.version,
      },
      body: JSON.stringify({ ...body, stream: true }),
    });

    if (!response.ok || response.body == null)
      throw new Error(`HTTP Error: ${response.status}`);

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      while (true) {
        const openBrace = buffer.indexOf("{");
        if (openBrace === -1) break;

        let foundObject = false;
        for (let i = 0; i < buffer.length; i++) {
          if (buffer[i] === "}") {
            const candidate = buffer.substring(openBrace, i + 1);
            try {
              const json: {
                type: "interim" | "message" | "metadata" | "final_response";
                [k: string]: any;
              } = JSON.parse(candidate);

              if (json.type === "interim") {
                const text = json.text;
                if (typeof text === "string") {
                  eventListeners.interimMessage.forEach(
                    (listener: InterimMessageListener) => {
                      listener(text);
                    },
                  );
                }
              } else if (json.type === "message") {
                // `type` is the event discriminator here, not the message's own `type`.
                const { type: _type, ...message } = json;
                onMessage(message as RawMessage);
              } else if (json.type === "metadata") {
                const { type: _type, conversationId, ...metadata } = json;
                onTurnData({ conversationId, metadata });
              } else if (json.type === "final_response") {
                // Its messages and modalities have already been streamed.
                const {
                  messages: _messages,
                  modalities: _modalities,
                  payload: _payload,
                  ...rest
                } = json.data ?? {};
                onTurnData(rest);
              }

              buffer = buffer.substring(i + 1);
              foundObject = true;
              break;
            } catch (_e) {
              /* keep scanning */
            }
          }
        }
        if (!foundObject) break;
      }
    }
    eventListeners.interimMessage.forEach(
      (listener: InterimMessageListener) => {
        listener(undefined);
      },
    );
  };
  if (stream) {
    await streamRequest(body);
  } else {
    const response = await fetch(fullApplicationUrl, {
      method: "POST",
      headers: {
        ...(headers ?? {}),
        "nlx-api-key": apiKey,
        Accept: "application/json",
        "Content-Type": "application/json",
        // Legacy header
        "nlx-sdk-version": packageJson.version,
        "nlx-core-version": packageJson.version,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok || response.body == null)
      throw new Error(`HTTP Error: ${response.status}`);
    deliverReply(await response.json(), onMessage, onTurnData);
  }
};

type ConversationHandlerEventListeners = Record<
  ConversationHandlerEvent,
  Array<EventHandlers[ConversationHandlerEvent]>
>;

/**
 * Call this to create a conversation handler.
 * @param configuration - The necessary configuration to create the conversation.
 * @returns The {@link ConversationHandler} is a bundle of functions to interact with the conversation.
 * @example
 * ```typescript
 * import { createConversation } from "@nlx/core";
 *
 * const conversation = createConversation({
 *   applicationUrl: "https://apps.nlx.ai/c/cfab3-243ad-232dc",
 *   headers: {
 *     "nlx-api-key": "4393029032-dwsd",
 *   },
 *  userId: "abcd-1234",
 *  languageCode: "en-US",
 * });
 * ```
 */
export function createConversation(configuration: Config): ConversationHandler {
  let socket: ReconnectingWebSocket | undefined;
  let socketMessageQueue: ApplicationRequest[] = [];
  let socketMessageQueueCheckInterval: Timer | null = null;

  let voicePlusSocket: ReconnectingWebSocket | undefined;
  let voicePlusSocketMessageQueue: VoicePlusMessage[] = [];
  let voicePlusSocketMessageQueueCheckInterval: Timer | null = null;

  const connection = parseConnection(configuration);

  const complete = configuration.experimental?.completeApplicationUrl === true;

  const websocketApplicationUrl =
    complete && isWebsocketUrl(configuration.applicationUrl ?? "")
      ? (configuration.applicationUrl ?? "")
      : connection != null
        ? toWebsocketUrl(connection)
        : (configuration.applicationUrl ?? "");
  const httpApplicationUrl =
    complete && !isWebsocketUrl(configuration.applicationUrl ?? "")
      ? (configuration.applicationUrl ?? "")
      : connection != null
        ? toHttpUrl(connection)
        : (configuration.applicationUrl ?? "");

  // Check if the application URL has a language code appended to it
  if (/[-|_][a-z]{2,}[-|_][A-Z]{2,}$/.test(httpApplicationUrl)) {
    Console.warn(
      "Since v1.0.0, the language code is no longer added at the end of the application URL. Please remove the modifier (e.g. '-en-US') from the URL, and specify it in the `languageCode` parameter instead.",
    );
  }

  const protocol =
    connection != null
      ? connection.protocol
      : isWebsocketUrl(configuration.applicationUrl ?? "")
        ? Protocol.Websocket
        : configuration.experimental?.streamHttp === false
          ? Protocol.Https
          : Protocol.HttpsWithStreaming;

  const eventListeners: ConversationHandlerEventListeners = {
    voicePlusCommand: [],
    interimMessage: [],
  };

  const initialConversationId = configuration.conversationId ?? uuid();

  let state: InternalState = {
    responses: configuration.responses ?? [],
    languageCode: configuration.languageCode,
    userId: configuration.userId,
    conversationId: initialConversationId,
  };

  const fullApplicationHttpUrl = (): string =>
    `${httpApplicationUrl}${complete ? "" : `-${state.languageCode}`}`;

  const setState = (
    change: Partial<InternalState>,
    // Optionally send the response that causes the current state change, to be sent to subscribers
    newResponse?: Response,
  ): void => {
    state = {
      ...state,
      ...change,
    };
    subscribers.forEach((subscriber) => {
      subscriber(fromInternal(state), newResponse);
    });
  };

  const failureHandler = (): void => {
    eventListeners.interimMessage.forEach(
      (listener: InterimMessageListener) => {
        listener(undefined);
      },
    );
    const newResponse: Response = {
      type: ResponseType.Failure,
      receivedAt: new Date().getTime(),
      payload: {
        text: configuration.failureMessage ?? defaultFailureMessage,
      },
    };
    setState(
      {
        responses: [...state.responses, newResponse],
      },
      newResponse,
    );
  };

  /**
   * Collects one turn of the application's reply into the transcript.
   *
   * Every message becomes its own {@link ApplicationResponse} the moment it arrives. Turn-level data
   * (conversation id, metadata, context, expiration, ...) is merged into all of the turn's responses
   * whenever it arrives, so the transcript is the same however the reply was delivered.
   */
  const createTurn = (): {
    onMessage: OnMessage;
    onTurnData: OnTurnData;
    finish: () => boolean;
  } => {
    // Positions of this turn's responses in `state.responses` (the transcript is append-only).
    const indices: number[] = [];
    let shared: Partial<ApplicationResponsePayload> = {};
    let sharedMetadata: Partial<ApplicationResponseMetadata> = {};

    const applyShared = (
      payload: ApplicationResponsePayload,
    ): ApplicationResponsePayload => ({
      ...payload,
      ...shared,
      metadata: { uploadUrls: [], ...payload.metadata, ...sharedMetadata },
    });

    return {
      onMessage: (message) => {
        const { payload, modalities, ...applicationMessage } = message;
        const newResponse: Response = {
          type: ResponseType.Application,
          receivedAt: new Date().getTime(),
          payload: applyShared({
            messages: [
              { ...applicationMessage, choices: message.choices ?? [] },
            ],
            ...(typeof payload === "string" && payload !== ""
              ? { payload }
              : {}),
            ...(modalities != null ? { modalities } : {}),
          }),
        };
        indices.push(state.responses.length);
        setState({ responses: [...state.responses, newResponse] }, newResponse);
      },

      onTurnData: ({ metadata, ...rest }) => {
        shared = { ...shared, ...rest };
        sharedMetadata = { ...sharedMetadata, ...metadata };
        setState({
          responses: state.responses.map((response, i) =>
            indices.includes(i) && response.type === ResponseType.Application
              ? { ...response, payload: applyShared(response.payload) }
              : response,
          ),
        });
      },

      /**
       * Settles the turn. Returns `false` if the application sent no messages.
       */
      finish: () => {
        if (indices.length === 0) return false;
        if (sharedMetadata.hasPendingDataRequest === true) {
          appendStructuredUserResponse({ poll: true });
          setTimeout(() => {
            void sendToApplication({
              request: {
                structured: {
                  poll: true,
                },
              },
            });
          }, 1500);
        }
        return true;
      },
    };
  };

  const completeTurn = (turn: { finish: () => boolean }): void => {
    if (!turn.finish()) {
      Console.warn(
        "Invalid message structure, expected object with field 'messages'.",
      );
      failureHandler();
    }
  };

  const messageResponseHandler = (response: any): void => {
    const turn = createTurn();
    deliverReply(response, turn.onMessage, turn.onTurnData);
    completeTurn(turn);
  };

  let requestOverride: RequestOverride | undefined;

  const sendVoicePlusMessage = (message: any): void => {
    if (voicePlusSocket?.readyState === 1) {
      voicePlusSocket.send(JSON.stringify(message));
    } else {
      voicePlusSocketMessageQueue = [...voicePlusSocketMessageQueue, message];
    }
  };

  const setInterimMessage = (message?: string) => {
    eventListeners.interimMessage.forEach(
      (listener: InterimMessageListener) => {
        listener(message);
      },
    );
  };

  const sendToApplication = async (
    body: ApplicationRequest,
  ): Promise<unknown> => {
    if (requestOverride != null) {
      requestOverride(body, (payload) => {
        Console.warn(
          "Using the second argument in `setRequestOverride` is deprecated. Use `conversationHandler.appendMessageToTranscript` instead.",
        );
        const newResponse: Response = {
          type: ResponseType.Application,
          receivedAt: new Date().getTime(),
          payload,
        };
        setState(
          {
            responses: [...state.responses, newResponse],
          },
          newResponse,
        );
      });
      return;
    }
    const bodyWithContext = {
      userId: state.userId,
      conversationId: state.conversationId,
      ...body,
      languageCode: state.languageCode,
      channelType: configuration.experimental?.channelType,
      environment: configuration.environment,
    };
    if (protocol === Protocol.Websocket) {
      if (socket?.readyState === 1) {
        socket.send(JSON.stringify(bodyWithContext));
      } else {
        socketMessageQueue = [...socketMessageQueue, bodyWithContext];
      }
    } else {
      try {
        const turn = createTurn();
        await fetchUserMessage({
          fullApplicationUrl: fullApplicationHttpUrl(),
          apiKey: connection?.apiKey ?? "",
          headers: configuration.headers ?? {},
          stream:
            protocol === Protocol.HttpsWithStreaming ||
            protocol === Protocol.HttpWithStreaming,
          eventListeners,
          body: bodyWithContext,
          onMessage: turn.onMessage,
          onTurnData: turn.onTurnData,
        });
        completeTurn(turn);
      } catch (err) {
        Console.warn(err);
        failureHandler();
      }
    }
  };

  let subscribers: Subscriber[] = [];

  const checkSocketQueue = async (): Promise<void> => {
    if (socket?.readyState === 1 && socketMessageQueue[0] != null) {
      await sendToApplication(socketMessageQueue[0]);
      socketMessageQueue = socketMessageQueue.slice(1);
    }
  };

  const checkVoicePlusSocketQueue = (): void => {
    if (
      voicePlusSocket?.readyState === 1 &&
      voicePlusSocketMessageQueue[0] != null
    ) {
      sendVoicePlusMessage(voicePlusSocketMessageQueue[0]);
      voicePlusSocketMessageQueue = voicePlusSocketMessageQueue.slice(1);
    }
  };

  const setupWebsocket = (): void => {
    // If the socket is already set up, tear it down first
    teardownWebsocket();
    const url = new URL(websocketApplicationUrl);
    if (configuration.experimental?.completeApplicationUrl !== true) {
      url.searchParams.set("languageCode", state.languageCode);
      url.searchParams.set(
        "channelKey",
        `${url.searchParams.get("channelKey") ?? ""}-${state.languageCode}`,
      );
    }
    url.searchParams.set("conversationId", state.conversationId);
    socket = new ReconnectingWebSocket(url.href);
    socketMessageQueueCheckInterval = setInterval(() => {
      void checkSocketQueue();
    }, 500);
    socket.onmessage = function (e) {
      if (typeof e?.data === "string") {
        messageResponseHandler(safeJsonParse(e.data));
      }
    };
  };

  const setupCommandWebsocket = (): void => {
    // If the socket is already set up, tear it down first
    teardownCommandWebsocket();
    if (configuration.bidirectional !== true) {
      return;
    }
    const url = new URL(websocketApplicationUrl);
    if (configuration.experimental?.completeApplicationUrl !== true) {
      url.searchParams.set("languageCode", state.languageCode);
      url.searchParams.set(
        "channelKey",
        `${url.searchParams.get("channelKey") ?? ""}-${state.languageCode}`,
      );
    }
    url.searchParams.set("conversationId", state.conversationId);
    url.searchParams.set("type", "voice-plus");
    if (connection?.apiKey != null) {
      url.searchParams.set("apiKey", connection.apiKey);
    }
    voicePlusSocket = new ReconnectingWebSocket(url.href);
    voicePlusSocketMessageQueueCheckInterval = setInterval(() => {
      checkVoicePlusSocketQueue();
    }, 500);
    voicePlusSocket.onmessage = (e) => {
      if (typeof e?.data === "string") {
        const command = safeJsonParse(e.data);
        if (command != null) {
          eventListeners.voicePlusCommand.forEach(
            (listener: VoicePlusCommandListener) => {
              listener(command);
            },
          );
        }
      }
    };
  };

  const teardownWebsocket = (): void => {
    if (socketMessageQueueCheckInterval != null) {
      clearInterval(socketMessageQueueCheckInterval);
    }
    if (socket != null) {
      socket.onmessage = null;
      socket.close();
      socket = undefined;
    }
  };

  const teardownCommandWebsocket = (): void => {
    if (voicePlusSocketMessageQueueCheckInterval != null) {
      clearInterval(voicePlusSocketMessageQueueCheckInterval);
    }
    if (voicePlusSocket != null) {
      voicePlusSocket.onmessage = null;
      voicePlusSocket.close();
      voicePlusSocket = undefined;
    }
  };

  if (protocol === Protocol.Websocket) {
    setupWebsocket();
  }

  setupCommandWebsocket();

  const appendStructuredUserResponse = (
    structured: StructuredRequest,
    context?: Context,
  ): void => {
    const newResponse: Response = {
      type: ResponseType.User,
      receivedAt: new Date().getTime(),
      payload: {
        type: "structured",
        ...normalizeStructuredRequest(structured),
        context,
      },
    };
    setState(
      {
        responses: [...state.responses, newResponse],
      },
      newResponse,
    );
  };

  const sendFlow = (intentId: string, context?: Context): void => {
    appendStructuredUserResponse({ intentId }, context);
    void sendToApplication({
      context,
      request: {
        structured: {
          intentId,
        },
      },
    });
  };

  const sendText = (text: string, context?: Context): void => {
    const newResponse: Response = {
      type: ResponseType.User,
      receivedAt: new Date().getTime(),
      payload: {
        type: "text",
        text,
        context,
      },
    };
    setState(
      {
        responses: [...state.responses, newResponse],
      },
      newResponse,
    );
    void sendToApplication({
      context,
      request: {
        unstructured: {
          text,
        },
      },
    });
  };

  /**
   * Record the selection locally on the message the metadata points at, if any.
   */
  const withSelection = (
    responses: Response[],
    selection:
      | Pick<ApplicationMessage, "selectedChoiceId">
      | Pick<ApplicationMessage, "selectedChoiceIds">,
    metadata?: ChoiceRequestMetadata,
  ): Response[] => {
    const responseIndex = metadata?.responseIndex ?? -1;
    const messageIndex = metadata?.messageIndex ?? -1;

    if (responseIndex > -1 && messageIndex > -1) {
      return adjust(
        responseIndex,
        (response) =>
          response.type === ResponseType.Application
            ? {
                ...response,
                payload: {
                  ...response.payload,
                  messages: adjust(
                    messageIndex,
                    (message) => ({ ...message, ...selection }),
                    response.payload.messages,
                  ),
                },
              }
            : response,
        responses,
      );
    }
    return responses;
  };

  const sendChoice = (
    choiceId: string,
    context?: Context,
    metadata?: ChoiceRequestMetadata,
  ): void => {
    const choiceResponse: Response = {
      type: ResponseType.User,
      receivedAt: new Date().getTime(),
      payload: {
        type: "choice",
        choiceId,
      },
    };

    setState(
      {
        responses: [
          ...withSelection(
            state.responses,
            { selectedChoiceId: choiceId },
            metadata,
          ),
          choiceResponse,
        ],
      },
      choiceResponse,
    );

    void sendToApplication({
      context,
      request: {
        structured: {
          nodeId: metadata?.nodeId,
          intentId: metadata?.flowId ?? metadata?.intentId,
          choiceId,
        },
      },
    });
  };

  const sendChoices = (
    choiceIds: string[],
    context?: Context,
    metadata?: ChoiceRequestMetadata,
  ): void => {
    const choiceResponse: Response = {
      type: ResponseType.User,
      receivedAt: new Date().getTime(),
      payload: {
        type: "choice",
        choiceIds,
        context,
      },
    };

    setState(
      {
        responses: [
          ...withSelection(
            state.responses,
            { selectedChoiceIds: choiceIds },
            metadata,
          ),
          choiceResponse,
        ],
      },
      choiceResponse,
    );

    void sendToApplication({
      context,
      request: {
        structured: {
          nodeId: metadata?.nodeId,
          intentId: metadata?.flowId ?? metadata?.intentId,
          choiceIds,
        },
      },
    });
  };

  const unsubscribe = (subscriber: Subscriber): void => {
    subscribers = subscribers.filter((fn) => fn !== subscriber);
  };

  const subscribe = (subscriber: Subscriber): (() => void) => {
    subscribers = [...subscribers, subscriber];
    subscriber(fromInternal(state));
    return () => {
      unsubscribe(subscriber);
    };
  };

  return {
    sendText,
    sendContext: async (context: Context) => {
      const res = await fetch(`${fullApplicationHttpUrl()}/context`, {
        method: "POST",
        headers: {
          ...(configuration.headers ?? {}),
          "nlx-api-key": connection?.apiKey ?? "",
          Accept: "application/json",
          "Content-Type": "application/json",
          "nlx-conversation-id": state.conversationId,
          // Legacy header
          "nlx-sdk-version": packageJson.version,
          "nlx-core-version": packageJson.version,
        },
        body: JSON.stringify({
          languageCode: state.languageCode,
          conversationId: state.conversationId,
          userId: state.userId,
          context,
        }),
      });
      if (res.status >= 400) {
        throw new Error(`Responded with ${res.status}`);
      }
    },
    appendMessageToTranscript: (newResponse) => {
      const newResponseWithTimestamp = {
        ...newResponse,
        receivedAt: newResponse.receivedAt ?? new Date().getTime(),
      };
      setState(
        {
          responses: [...state.responses, newResponseWithTimestamp],
        },
        newResponseWithTimestamp,
      );
    },
    setInterimMessage,
    sendStructured: (structured: StructuredRequest, context) => {
      appendStructuredUserResponse(structured, context);
      void sendToApplication({
        context,
        request: {
          structured: normalizeStructuredRequest(structured),
        },
      });
    },
    sendSlots: (slots, context) => {
      appendStructuredUserResponse({ slots }, context);
      void sendToApplication({
        context,
        request: {
          structured: {
            slots: normalizeSlots(slots),
          },
        },
      });
    },
    sendFlow,
    sendIntent: (intentId, context) => {
      Console.warn(
        "Calling `sendIntent` is deprecated and will be removed in a future version of the SDK. Use `sendFlow` instead.",
      );
      sendFlow(intentId, context);
    },
    sendWelcomeFlow: (context) => {
      sendFlow(welcomeIntent, context);
    },
    sendWelcomeIntent: (context) => {
      Console.warn(
        "Calling `sendWelcomeIntent` is deprecated and will be removed in a future version of the SDK. Use `sendWelcomeFlow` instead.",
      );
      sendFlow(welcomeIntent, context);
    },
    sendChoice,
    sendChoices,
    submitFeedback: async (feedbackUrl, feedback): Promise<void> => {
      const res = await fetch(feedbackUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          languageCode: state.languageCode,
          conversationId: state.conversationId,
          userId: state.userId,
          ...feedback,
        }),
      });
      if (res.status >= 400) {
        throw new Error(`Responded with ${res.status}`);
      }
    },
    currentConversationId: () => {
      return state.conversationId;
    },
    setLanguageCode: (languageCode: string) => {
      if (languageCode === state.languageCode) {
        Console.warn(
          "Attempted to set language code to the one already active.",
        );
        return;
      }
      if (connection?.protocol === Protocol.Websocket) {
        setupWebsocket();
      }
      setupCommandWebsocket();
      setState({ languageCode });
    },
    currentLanguageCode: () => {
      return state.languageCode;
    },
    getVoiceCredentials: async (context, options) => {
      const res = await fetch(
        `${httpApplicationUrl}-${state.languageCode}/requestToken`,
        {
          method: "POST",
          headers: {
            ...(configuration.headers ?? {}),
            "nlx-api-key": connection?.apiKey ?? "",
            Accept: "application/json",
            "Content-Type": "application/json",
            "nlx-conversation-id": state.conversationId,
            // Legacy header
            "nlx-sdk-version": packageJson.version,
            "nlx-core-version": packageJson.version,
          },
          body: JSON.stringify({
            languageCode: state.languageCode,
            conversationId: state.conversationId,
            userId: state.userId,
            requestToken: true,
            context,
            autoTriggerWelcomeFlow: options?.autoTriggerWelcomeFlow ?? true,
          }),
        },
      );
      if (res.status >= 400) {
        throw new Error(`Responded with ${res.status}`);
      }
      const data = await res.json();
      if (data?.url == null) {
        throw new Error("Invalid response");
      }
      return data;
    },
    subscribe,
    unsubscribe,
    unsubscribeAll: () => {
      subscribers = [];
    },
    reset: (options) => {
      setState({
        conversationId: uuid(),
        responses: options?.clearResponses === true ? [] : state.responses,
      });
      if (connection?.protocol === Protocol.Websocket) {
        setupWebsocket();
      }
      setupCommandWebsocket();
    },
    destroy: () => {
      subscribers = [];
      if (connection?.protocol === Protocol.Websocket) {
        teardownWebsocket();
      }
      teardownCommandWebsocket();
    },
    setRequestOverride: (val: RequestOverride | undefined) => {
      requestOverride = val;
    },
    addEventListener: (event, listener) => {
      eventListeners[event] = [...eventListeners[event], listener];
    },
    removeEventListener: (event, listener) => {
      eventListeners[event] = eventListeners[event].filter(
        (l) => l !== listener,
      );
    },
    sendVoicePlusContext: (context) => {
      sendVoicePlusMessage({ context });
    },
  };
}

/**
 * Check whether a configuration is valid.
 * @param configuration - Conversation configuration
 * @returns Whether the configuration is valid?
 */
export const isConfigValid = (configuration: Config): boolean => {
  return parseConnection(configuration) != null;
};

/**
 * Get current expiration timestamp from a list of responses. Can be used to determine if a conversation has timed out.
 * @example
 * ```typescript
 * import { useState } from "react";
 * import { getCurrentExpirationTimestamp } from "@amazon-connect-touchpoint/web/core";
 *
 * const [isTimedOut, setIsTimedOut] = useState(false);
 *
 * conversation.subscribe((responses) => {
 *   const expirationTimestamp = getCurrentExpirationTimestamp(responses);
 *   if (expirationTimestamp != null && expirationTimestamp < new Date().getTime()) {
 *     setIsTimedOut(true);
 *   }
 * });
 *
 * return (<div>
 *   {isTimedOut ? (
 *     <p>Your session has timed out. Please start a new conversation.</p>
 *   ) : (
 *     <p>Your session is active.</p>
 *   )}
 * </div>
 * ```
 * @param responses - The current list of user and application responses (first argument in the subscribe callback)
 * @returns An expiration timestamp in Unix Epoch (`new Date().getTime()`), or `null` if this is not known (typically occurs if the application has not responded yet)
 */
export const getCurrentExpirationTimestamp = (
  responses: Response[],
): number | null => {
  let expirationTimestamp: number | null = null;
  responses.forEach((response) => {
    if (
      response.type === ResponseType.Application &&
      response.payload.expirationTimestamp != null
    ) {
      expirationTimestamp = response.payload.expirationTimestamp;
    }
  });
  return expirationTimestamp;
};

/**
 * This package is intentionally designed with a subscription-based API as opposed to a promise-based one where each message corresponds to a single application response, available asynchronously.
 *
 * If you need a promise-based wrapper, you can use the `promisify` helper available in the package:
 * @example
 * ```typescript
 * import { createConversation, promisify } from "@amazon-connect-touchpoint/web/core";
 *
 * const convo = createConversation(config);
 *
 * const sendTextWrapped = promisify(convo.sendText, convo);
 *
 * sendTextWrapped("Hello").then((response) => {
 *   console.log(response);
 * });
 * ```
 * @typeParam Params - the type of the function's params, e.g. for `sendText` it's `text: string, context?: Context`
 * @param fn - the function to wrap (e.g. `convo.sendText`, `convo.sendChoice`, etc.)
 * @param convo - the `ConversationHandler` (from {@link createConversation})
 * @param timeout - the timeout in milliseconds
 * @returns A promise-wrapped version of the function. The function, when called, returns a promise that resolves to the Conversation's next response.
 */
export function promisify<Params>(
  fn: (payload: Params) => void,
  convo: ConversationHandler,
  timeout = 10000,
): (payload: Params) => Promise<Response | null> {
  return async (payload: Params) => {
    return await new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error("The request timed out."));
        convo.unsubscribe(subscription);
      }, timeout);
      const subscription = (
        _responses: Response[],
        newResponse: Response | undefined,
      ): void => {
        if (
          newResponse?.type === ResponseType.Application ||
          newResponse?.type === ResponseType.Failure
        ) {
          clearTimeout(timeoutId);
          convo.unsubscribe(subscription);
          resolve(newResponse);
        }
      };
      convo.subscribe(subscription);
      fn(payload);
    });
  };
}

// Old school Voice+
/**
 *  @inline @hidden
 */
export interface VoicePlusStepConfig {
  /** * the API key generated for the Voice+ script. Note that this value is different from the API key you would pass to {@link createConversation}. You can control the API key on the Voice+ script settings page.  */
  apiKey: string;
  /** The ID of the Voice+ script.  */
  scriptId?: string;

  /** Your workspace ID. */
  workspaceId: string;

  /**
   * The active conversation ID, passed from the active NLX voice application. This is what ties the script exectution to the specific Voice application.
   *
   * _Note: This must be dynamically set by the voice application._ Normally, when the voice application directs the user to the webpage running this code, it will include the conversation ID as a URL parameter which you can extract and pass here.
   * @example
   * ```typescript
   * const conversationId = new URLSearchParams(window.location.search).get("cid");
   * ```
   */
  conversationId: string;

  /**
   * The user's language code, consistent with the language codes defined on the Voice+ script.
   */
  languageCode: string;

  /** Which step to send.  */
  step: StepInfo;

  /** Any context. */
  context: Context;

  /** Set to `true` to help debug issues or errors. Defaults to `false`. */
  debug?: boolean;

  /** Used for library testing @internal @hidden */
  dev?: boolean;
}

/**
 * Step information, either a step ID as a single string or an object
 */
export type StepInfo =
  | string
  | {
      /**
       * Step ID
       */
      stepId: string;
      /**
       * Step trigger description
       */
      stepTriggerDescription?: string;
    };

/**
 * Use this function when using **Voice+ scripts** to advance the conversation to the step specified.
 *
 * This functionality is orthogonal from other usage of the core SDK, as it may be used either using standard SDK communication channels or it can be used to provide a Voice+ script experience with for instance a telephony based channel.
 * @example
 * ```typescript
 *  import { sendVoicePlusStep } from "@amazon-connect-touchpoint/web/core";
 *
 *  await sendVoicePlusStep({
 *    // hard-coded params
 *    apiKey: "REPLACE_WITH_API_KEY",
 *    workspaceId: "REPLACE_WITH_WORKSPACE_ID",
 *    scriptId: "REPLACE_WITH_SCRIPT_ID",
 *    step: "REPLACE_WITH_STEP_ID",
 *    // dynamic params
 *    conversationId: "REPLACE_WITH_CONVERSATION_ID",
 *    languageCode: "en-US",
 * });
 * ```
 * @param configuration - Configuration for sending the step. Many of the values can be found on the deployment modal of the Voice+ script.
 */
export const sendVoicePlusStep = async ({
  apiKey,
  workspaceId,
  conversationId,
  scriptId,
  languageCode,
  step,
  context,
  debug = false,
  dev = false,
}: VoicePlusStepConfig): Promise<void> => {
  if (scriptId == null) {
    throw new Error("Voice+ scriptId is not defined.");
  }
  if (typeof conversationId !== "string" || conversationId.length === 0) {
    throw new Error("Voice+ conversationId is not defined.");
  }
  const [stepId, stepTriggerDescription]: [string, string | undefined] =
    typeof step === "string"
      ? [step, undefined]
      : [step.stepId, step.stepTriggerDescription];
  if (!stepIdRegex.test(stepId)) {
    throw new Error("Invalid stepId. It should be formatted as a UUID.");
  }
  const payload = {
    stepId,
    context,
    conversationId,
    journeyId: scriptId,
    languageCode,
    stepTriggerDescription,
  };

  try {
    await fetch(`https://${dev ? "dev." : ""}mm.nlx.ai/v1/track`, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "x-nlx-id": workspaceId,
        "Content-Type": "application/json",
        "nlx-sdk-version": packageJson.version,
        "nlx-core-version": packageJson.version,
      },
      body: JSON.stringify(payload),
    });
    if (debug) {
      Console.info(`✓ step: ${stepId}`, payload);
    }
  } catch (err: any) {
    if (debug) {
      Console.error(`× step: ${stepId}`, err, payload);
    }
    throw err;
  }
};

const stepIdRegex =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
