## Basics

### ConnectConfig

Amazon Connect Chat connection details. Passed to Touchpoint as
[TouchpointConfiguration.config](#config); Touchpoint builds the conversation
from it — there is no separate adapter to wire up.

#### Extends

- [`DetailsRequestParams`](#detailsrequestparams)

#### Properties

##### instanceId?

```ts
instanceId?: string;
```

Connect instance ID

###### Inherited from

[`DetailsRequestParams`](#detailsrequestparams).[`instanceId`](#instanceid)

##### contactFlowId?

```ts
contactFlowId?: string;
```

Contact flow ID to use

###### Inherited from

[`DetailsRequestParams`](#detailsrequestparams).[`contactFlowId`](#contactflowid)

##### participantDisplayName?

```ts
participantDisplayName?: string;
```

Customer display name

###### Inherited from

[`DetailsRequestParams`](#detailsrequestparams).[`participantDisplayName`](#participantdisplayname)

##### contactAttributes?

```ts
contactAttributes?: Record<string, string>;
```

Contact attributes passed to the contact flow

###### Inherited from

[`DetailsRequestParams`](#detailsrequestparams).[`contactAttributes`](#contactattributes)

##### supportedMessagingContentTypes?

```ts
supportedMessagingContentTypes?: string[];
```

Content types the chat participant supports receiving.
Defaults to text/plain, text/markdown, application/json, and interactive messages.

###### Inherited from

[`DetailsRequestParams`](#detailsrequestparams).[`supportedMessagingContentTypes`](#supportedmessagingcontenttypes)

##### chatEndpoint?

```ts
chatEndpoint?: string;
```

URL of your StartChatContact endpoint (e.g. an API Gateway route) that
mints a participant token. Required for chat unless `details` is supplied.

##### details?

```ts
details?:
  | ChatDetails
  | (() => Promise<ChatDetails>);
```

Pre-obtained chat details, as an alternative to `chatEndpoint`. May be a
value or a function returning a promise.

##### voiceEndpoint?

```ts
voiceEndpoint?: string;
```

URL of your StartWebRTCContact endpoint (e.g. an API Gateway route) that starts an
in-app/web voice call and returns its Chime connection data. Required for the `voice`
and `voiceMini` inputs unless `voiceDetails` is supplied.

##### voiceDetails?

```ts
voiceDetails?: WebRtcConnectionData | (() => Promise<WebRtcConnectionData>);
```

Pre-obtained WebRTC connection data (from StartWebRTCContact), as an alternative
to `voiceEndpoint`. May be a value or a function returning a promise.

##### screenShare?

```ts
screenShare?: boolean;
```

Let an Amazon Connect agent see the customer's screen during a `voice` or
`voiceMini` call. The agent starts the share from their workspace; the customer
is then asked to confirm and pick what to share. Requires `voiceEndpoint`, whose
StartWebRTCContact proxy must allow `ScreenShare: "SEND"` (sent as
`AllowedCapabilities`, and as `screenShare: true`). Has no effect with the
`text` input.

##### attachmentsEnabled?

```ts
attachmentsEnabled?: boolean;
```

Whether file attachments are allowed. Attachments are disabled unless this is `true`.

##### region?

```ts
region?: string;
```

AWS region (e.g. "us-east-1"). Defaults to "us-west-2".

##### instanceUrl?

```ts
instanceUrl?: string;
```

Your Amazon Connect instance URL (e.g. `https://your-instance.my.connect.aws`).
Required to render step-by-step Guides / Views: Touchpoint loads the Connect view
renderer from `{instanceUrl}/connectwidget/static/views/renderer/latest/index.js`.

##### authenticationRedirectUri?

```ts
authenticationRedirectUri?: string;
```

Redirect URI for chat authentication (the "Authenticate Customer" flow
block). Passed to GetAuthenticationUrl as the URL the hosted identity-provider
login returns to after sign-in; must be registered as an allowed callback on
your identity provider. Defaults to the current page origin.

##### authenticationEndpoint?

```ts
authenticationEndpoint?: string;
```

Backend endpoint that completes chat authentication. After the customer
signs in and is redirected back with `code`/`state`, Touchpoint POSTs
`{ code, state, instanceId, error }` here; the endpoint must call
`connect:UpdateParticipantAuthentication` (an admin API that can't be called
from the browser). Required to complete authentication.

##### customChatClient?

```ts
customChatClient?: ChatClient;
```

Advanced: a custom chat client (an instance of a class extending [ChatClient](#chatclient-1))
that replaces the bundled AWS transport, so participant tokens need not reach the
browser. When provided, `details.participantToken` is optional.

##### liveSyncAgent?

```ts
liveSyncAgent?: ConnectLiveSyncAgentConfig;
```

Let an Amazon Connect agent use Live Sync for agents on this page during a `text` chat. The agent
turns it on from their workspace; the customer is then asked to share. Pass the
Live Sync for agents SDK your page loads as `liveSyncAgent.sdk`; Touchpoint does not bundle it.
Your StartChatContact proxy must request
`AllowedCapabilities: { Customer: { LiveSyncAgent: "SEND" } }`.

##### globalConfig?

```ts
globalConfig?: Record<string, unknown>;
```

Additional global config passed to `connect.ChatSession.setGlobalConfig()`.
See the amazon-connect-chatjs documentation for available options.

---

### create()

```ts
function create(props): Promise<TouchpointInstance>;
```

Creates a new Touchpoint UI instance and appends it to the document body

#### Parameters

##### props

[`TouchpointConfiguration`](#touchpointconfiguration)

Configuration props for Touchpoint

#### Returns

`Promise`\<[`TouchpointInstance`](#touchpointinstance)\>

A promise that resolves to a TouchpointInstance

---

### TouchpointConfiguration

Main Touchpoint creation properties object

#### Theming

##### userMessageBubbleStyle?

```ts
userMessageBubbleStyle?: CustomStyle;
```

Inline style overrides for the user message bubble. Only applied when
[TouchpointConfiguration.userMessageBubble](#usermessagebubble) is enabled.

Only the properties of [CustomStyle](#customstyle) — which include the text
`color` — are supported; anything else, and any value
containing `url()`, `image-set()`, `element()`, comments or extra
declarations, is dropped with a console warning, as the configuration can
come from the `configuration` attribute of the `<connect-touchpoint>`
element and is therefore treated as untrusted input.

###### Example

```typescript
const userMessageBubbleStyle: CustomStyle = {
  backgroundColor: "#e8f0fe",
  color: "#102a43",
  borderRadius: "20px",
};
```

##### agentMessageBubbleStyle?

```ts
agentMessageBubbleStyle?: CustomStyle;
```

Inline style overrides for the agent message bubble. Only applied when
[TouchpointConfiguration.agentMessageBubble](#agentmessagebubble) is enabled.

Only the properties of [CustomStyle](#customstyle) — which include the text
`color` — are supported; anything else, and any value
containing `url()`, `image-set()`, `element()`, comments or extra
declarations, is dropped with a console warning, as the configuration can
come from the `configuration` attribute of the `<connect-touchpoint>`
element and is therefore treated as untrusted input.

###### Example

```typescript
const agentMessageBubbleStyle: CustomStyle = {
  backgroundColor: "#f3f3f3",
  color: "#102a43",
  borderRadius: "20px",
};
```

##### containerStyle?

```ts
containerStyle?: CustomStyle;
```

Inline style overrides for the full conversation container — the expanded
chat or full-screen voice experience — e.g. to place or size the panel
differently than any of the `windowSize` presets. Applied on top of the
styles the preset sets, so only specify what you want to change.

Not available for the launch icon or the `voiceMini` widget: both are
compact floating elements positioned on their own terms, and neither is the
conversation container this is meant for.

Only the properties of [CustomStyle](#customstyle) — the geometry and surface of
the container itself — are supported. Anything else, and any value
containing `url()`, `image-set()`, `element()`, comments or extra
declarations, is dropped with a console warning: the configuration can come
from the `configuration` attribute of the `<connect-touchpoint>` element
and is therefore treated as untrusted input. Use [Theme](#theme-1) to restyle
the content inside the container.

###### Example

```typescript
const containerStyle: CustomStyle = {
  // Dock the floating panel to the bottom left instead of the right.
  left: "1rem",
  right: "auto",
  width: "min(420px, calc(100vw - 2rem))",
};
```

##### icons?

```ts
icons?: Partial<Record<
  | "Action"
  | "Add"
  | "ArrowDown"
  | "ArrowForward"
  | "ArrowLeft"
  | "ArrowRight"
  | "ArrowUp"
  | "Assistant"
  | "Attachment"
  | "Bot"
  | "Camera"
  | "Card"
  | "Check"
  | "CheckDouble"
  | "Close"
  | "Copy"
  | "Date"
  | "Delete"
  | "Download"
  | "Edit"
  | "Error"
  | "Escalate"
  | "FillForms"
  | "FullScreen"
  | "Guide"
  | "Help"
  | "InfoFilled"
  | "Location"
  | "LogIn"
  | "LogOut"
  | "Mic"
  | "MicOff"
  | "Minimize"
  | "More"
  | "Navigation"
  | "OpenInNew"
  | "Play"
  | "Preview"
  | "Redo"
  | "Refresh"
  | "Reorder"
  | "Resize"
  | "Restart"
  | "Search"
  | "Send"
  | "Settings"
  | "Share"
  | "SignUp"
  | "SmallTalk"
  | "Stop"
  | "ThumbDown"
  | "ThumbUp"
  | "Time"
  | "Touchpoint"
  | "Translate"
  | "Undo"
  | "User"
  | "Videocam"
  | "Volume"
  | "VolumeOff"
  | "Warning"
| "ScreenShare", Icon>>;
```

Replaces built-in icons. Keys are the names of the icons exported as
`Icons` (e.g. `Close`, `Send`); values are React components that accept
IconProps \| \`size\` and \`className\`. Icons left out keep their
default. Use [createIcon](#createicon) to build one from SVG content.

###### Example

```typescript
const icons: IconOverrides = {
  Send: ({ size, className }) => <MyIcon width={size} className={className} />,
  Close: createIcon(<path d="M5 5L19 19M19 5L5 19" stroke="currentColor" strokeWidth={2} />),
};
```

#### Other

##### config

```ts
config: ConnectConfig;
```

Amazon Connect Chat connection details. Touchpoint builds the conversation
from these — there is no separate adapter to wire up.

##### languageCode?

```ts
languageCode?: string;
```

BCP-47 language code used for built-in UI copy. Defaults to `en-US`.

##### showParticipantInfo?

```ts
showParticipantInfo?: boolean;
```

When `true`, each message shows the participant's avatar and name
(You / the assistant name / Agent). Defaults to `false` (bare transcript).

##### assistantName?

```ts
assistantName?: string;
```

Display name for the automated assistant, shown when `showParticipantInfo`
is enabled. Defaults to `AI`.

##### assistantIcon?

```ts
assistantIcon?: string;
```

URL of an image used as the assistant's avatar when `showParticipantInfo` is
enabled. Defaults to a generic assistant icon.

##### avatarShape?

```ts
avatarShape?: "round" | "square";
```

Shape of participant avatars when `showParticipantInfo` is enabled: fully
round, or a lightly-rounded square. Defaults to `round`.

##### escalationPhrase?

```ts
escalationPhrase?: string;
```

Message sent when the user picks "Talk to the agent" from the settings menu.
Amazon Connect has no client-side escalation API, so this text is sent to the
contact flow, which decides how to route to a human. Defaults to
`"I'd like to talk to an agent"`.

##### windowSize?

```ts
windowSize?: "half" | "full" | "floating" | "side-by-side";
```

Presentation layout for the expanded experience, defaults to `half`.

- `half`: overlay with the panel on the right and the rest of the page dimmed.
- `full`: overlay covering the whole viewport.
- `floating`: a detached, rounded panel hovering over the page without dimming
  it, so the site stays visible and interactive.
- `side-by-side`: a panel docked to the right edge for the full height; on
  wider viewports the page is narrowed by the panel's width so both can be
  used at once.

Applies to chat and full-screen voice; `voiceMini` is always a compact
floating widget.

##### colorMode?

```ts
colorMode?: "light" | "dark" | "light dark";
```

Optional color mode for the chat window, defaults to `dark`. Setting `light dark` enables automatic switching based on system settings.

##### brandIcon?

```ts
brandIcon?:
  | string
  | ComponentClass<{
  square: boolean;
}, any>
  | FunctionComponent<{
  square: boolean;
}>;
```

URL of icon used to display the brand in the chat header

##### animate?

```ts
animate?: boolean;
```

Include border animation. Currently only supported in Voice Mini.

##### backgroundDepthLayer?

```ts
backgroundDepthLayer?: boolean;
```

Controls whether the background should include a depth layer, a collection of various suble gradient and grain effects that add depth
and visual flourish to your application. Omitting the depth layer results in a flatter, cleaner look. Defaults to true.

##### launchIcon?

```ts
launchIcon?:
  | string
  | boolean
  |
  | ComponentClass<{
  className?: string;
  onClick?: () => void;
  conversationHandler: ConnectConversationHandler;
}, any>
  | FunctionComponent<{
  className?: string;
  onClick?: () => void;
  conversationHandler: ConnectConversationHandler;
}>;
```

URL of icon used on the launch icon in the bottom right when the experience is collapsed.

When set to `false`, no launch button is shown at all. When not set or set to `true`, the default launch icon is rendered.

##### userMessageBubble?

```ts
userMessageBubble?: boolean;
```

Specifies whether the user message has bubbles or not

##### agentMessageBubble?

```ts
agentMessageBubble?: boolean;
```

Specifies whether the agent message has bubbles or not

##### userMessageTimestamp?

```ts
userMessageTimestamp?: boolean;
```

Shows a timestamp below each user message, next to the delivery status
(Sending, Sent, etc.), aligned to the right. Messages from today show only
the hour and minute; older ones also show the date. Formatted using the
browser locale. Defaults to `false`.

##### agentMessageTimestamp?

```ts
agentMessageTimestamp?: boolean;
```

Shows a timestamp below each agent message, whether from the automated
assistant or an escalated human agent, aligned to the right. Messages from
today show only the hour and minute; older ones also show the date.
Formatted using the browser locale. Defaults to `false`.

##### chatMode?

```ts
chatMode?: boolean;
```

Enables chat mode, a classic chat experience with inline loaders and the chat history visible at all times.

##### welcomeScreen?

```ts
welcomeScreen?: boolean;
```

Whether the immersive welcome screen is shown for a text conversation: the
opening assistant message (and any choices) centered vertically, and the
connecting/thinking state centered where the message will appear, until the
customer sends or selects something. Defaults to `true`. Set to `false` to
render the conversation as a top-anchored transcript from the first message.
Has no effect once modalities/guides are present or the conversation has
progressed.

##### ~~welcomeScreenLogo?~~

```ts
welcomeScreenLogo?: boolean;
```

Whether to show the brand logo ([TouchpointConfiguration.brandIcon](#brandicon)) at
the top of the welcome screen. Defaults to `true`; has no effect when no
`brandIcon` is set or the welcome screen is disabled.

###### Deprecated

Use `hiddenElements: [HiddenElement.WelcomeLogo]` instead.

##### hiddenElements?

```ts
hiddenElements?: HiddenElement[];
```

Built-in UI elements to omit, identified by [HiddenElement](#hiddenelement). Unknown
values are ignored.

###### Example

```ts
const hiddenElements: HiddenElement[] = [HiddenElement.HeaderRestart];
```

##### addedElements?

```ts
addedElements?: HeaderClose[];
```

Optional UI elements to add, identified by [AddedElement](#addedelement). Unknown
values are ignored.

###### Example

```ts
const addedElements: AddedElement[] = [AddedElement.HeaderClose];
```

##### theme?

```ts
theme?: Partial<Theme>;
```

Optional theme object to override default theme values

##### headerStyle?

```ts
headerStyle?: CustomStyle;
```

Custom style for the header - only available in floating mode

##### modalityComponents?

```ts
modalityComponents?: Record<string, CustomModalityComponent<unknown>>;
```

Optional [custom modality components](#custommodalitycomponent) to render in Touchpoint

##### initializeConversation?

```ts
initializeConversation?: (handler, context?) => void;
```

Custom conversation init method. Defaults to sending the welcome flow.

###### Parameters

###### handler

`ConnectConversationHandler`

the conversation handler.

###### context?

`Context`

the context object

###### Returns

`void`

##### onContactEnded?

```ts
onContactEnded?: (event) => void;
```

Called when the underlying Amazon Connect contact ends — the voice call is
disconnected (including after an escalated agent resolves and hangs up) or
the chat contact is closed.

The event is cancelable. For voice inputs the default action collapses the
widget back to the launcher; call `event.preventDefault()` to keep it open
and handle the end yourself. Chat has no default action — the ended
transcript stays visible — so use this hook to collapse, navigate, or log as
needed (e.g. `touchpoint.expanded = false`).

###### Parameters

###### event

`Event`

a cancelable event; call `preventDefault()` to skip the default action.

###### Returns

`void`

##### input?

```ts
input?: "text" | "voice" | "voiceMini" | "external";
```

Controls the ways in which the user can communicate with the application. Defaults to `"text"`

##### showVoiceTranscript?

```ts
showVoiceTranscript?: boolean;
```

Sets whether the transcript is shown in `voice` and `voiceMini` inputs.

##### initialContext?

```ts
initialContext?: Context;
```

Context sent with the initial request.

##### initialResponses?

```ts
initialResponses?: Response[];
```

Transcript to restore when Touchpoint is created, e.g. after a page reload.
The responses are shown ahead of the new conversation; Amazon Connect cannot
resume a closed contact, so a fresh contact is still started and its messages
are appended below. Read once at creation — later changes are ignored.

Subscribe to the conversation handler to capture the up-to-date transcript,
store it wherever you like (e.g. `sessionStorage`), and pass it back here.
Each response carries a `receivedAt` timestamp, so you can drop stale entries
before restoring. Clear your stored copy when the conversation ends, e.g. from
[TouchpointConfiguration.onContactEnded](#oncontactended).

###### Example

```typescript
const initialResponses: Response[] = JSON.parse(
  sessionStorage.getItem("transcript") ?? "[]",
);
```

##### liveSync?

```ts
liveSync?: LiveSyncConfig;
```

Enables liveSync mode of Live Sync. Will automatically set the liveSync flag in the config.

##### copy?

```ts
copy?: Partial<Copy>;
```

Copy

---

### HiddenElement

Identifier of a built-in UI element that can be omitted through
[TouchpointConfiguration.hiddenElements](#hiddenelements).

#### Enumeration Members

##### HeaderRestart

```ts
HeaderRestart: "header.restart";
```

The restart conversation button in the header.

##### HeaderSettings

```ts
HeaderSettings: "header.settings";
```

The settings button in the header.

##### WelcomeScreenLogo

```ts
WelcomeScreenLogo: "welcomescreen.logo";
```

The brand logo on the welcome screen.

---

### AddedElement

Identifier of an optional UI element that can be added through
[TouchpointConfiguration.addedElements](#addedelements).

#### Enumeration Members

##### HeaderClose

```ts
HeaderClose: "header.close";
```

A button in the header, right of the minimize button, that collapses the
widget. Ignored in fullscreen voice mode, where the header already shows a
close button.

---

### TouchpointVisualConfiguration

```ts
type TouchpointVisualConfiguration = Partial<
  Pick<
    TouchpointConfiguration,
    | "showParticipantInfo"
    | "assistantName"
    | "assistantIcon"
    | "avatarShape"
    | "windowSize"
    | "colorMode"
    | "brandIcon"
    | "animate"
    | "backgroundDepthLayer"
    | "launchIcon"
    | "userMessageBubble"
    | "agentMessageBubble"
    | "userMessageTimestamp"
    | "agentMessageTimestamp"
    | "userMessageBubbleStyle"
    | "agentMessageBubbleStyle"
    | "chatMode"
    | "welcomeScreen"
    | "welcomeScreenLogo"
    | "hiddenElements"
    | "addedElements"
    | "theme"
    | "containerStyle"
    | "headerStyle"
    | "showVoiceTranscript"
    | "copy"
    | "icons"
  >
>;
```

The subset of [TouchpointConfiguration](#touchpointconfiguration) that can be changed after
Touchpoint is created via [TouchpointInstance.update](#update): purely visual and
copy settings. Anything that affects the conversation itself (`config`,
`input`, `languageCode`, `liveSync`, `initializeConversation`,
`initialContext`, `initialResponses`, `modalityComponents`, `escalationPhrase`,
`onContactEnded`) is deliberately excluded.

---

### TouchpointInstance

Instance of a Touchpoint UI component

#### Properties

##### update

```ts
update: (changes) => void;
```

Updates visual and copy settings of a running Touchpoint without touching the
conversation: it is not re-initialized, reset or reconnected. Provided
properties replace their previous values (nested objects such as `theme` are
replaced, not merged); omitted properties keep their current value. Properties
outside [TouchpointVisualConfiguration](#touchpointvisualconfiguration) are ignored.

###### Parameters

###### changes

[`TouchpointVisualConfiguration`](#touchpointvisualconfiguration)

the visual settings to change

###### Returns

`void`

##### expanded

```ts
expanded: boolean;
```

Controls whether the Touchpoint UI is expanded or collapsed

##### conversationHandler

```ts
conversationHandler: ConnectConversationHandler;
```

The conversation handler instance for interacting with the application

##### teardown

```ts
teardown: () => void;
```

Method to remove the Touchpoint UI from the DOM

###### Returns

`void`

##### setCustomLiveSyncActions

```ts
setCustomLiveSyncActions: (actions) => void;
```

Sets currently available custom liveSync actions.
This allows you to define custom actions that can be used in the voice bot.
The actions will be available in the voice bot and can be used to trigger actions.

Example:

```javascript
client.setCustomLiveSyncActions([
  {
    action: "Meal",
    description: "add a meal to your flight",
    schema: {
      enum: ["standard", "vegetarian", "vegan", "gluten-free"],
    },
    handler: (value) => {
      console.log("Meal option:", value);
    },
  },
]);
```

This will allow the voice bot to use the action `Meal` with the value `standard`, `vegetarian`, `vegan`, or `gluten-free`.

When using more complex arguments, a library such as [Zod](https://zod.dev) can be useful:

```javascript
import * as z from "zod/v4";

const schema = z.object({
  name: z.string().describe("The customer's name, such as John Doe"),
  email: z.string().email().describe("The customer's email address"),
});

client.setCustomLiveSyncActions([
  {
    action: "Meal",
    description: "add a meal to your flight",
    schema: z.toJSONSchema(schema, { io: "input" }),
    handler: (value) => {
      const result = z.safeParse(schema, value);
      if (result.success) {
        // result.data is now type safe and TypeScript can reason about it
        console.log("Meal option:", result.data);
      } else {
        console.error("Failed to parse Meal option:", result.error);
      }
    },
  },
]);
```

###### Parameters

###### actions

[`LiveSyncCustomAction`](#livesynccustomaction)[]

A list containing the custom actions to set.

###### Returns

`void`

##### sendContext

```ts
sendContext: (context) => Promise<void>;
```

Sends Live Sync context to the assistant: the custom actions it may invoke, scope tags
for the current application state, and/or the fields it can fill. Call this explicitly
whenever the page's actions, scope, or fields change. Action handlers are registered
locally for dispatch; their definitions (plus scopes and fields) are sent to the agent.

Example:

```javascript
await touchpoint.sendContext({
  scopes: ["checkout"],
  actions: [
    {
      action: "apply_coupon",
      description: "Apply a coupon code",
      schema: { type: "object", properties: { code: { type: "string" } } },
      handler: ({ code }) => applyCoupon(code),
    },
  ],
});
```

###### Parameters

###### context

`LiveSyncContextInput`

The actions, scopes, and/or fields to send.

###### Returns

`Promise`\<`void`\>

##### sendStep

```ts
sendStep: (params) => Promise<void>;
```

Notifies the Live Sync application that the user reached a defined script step — for
example completed a form section or navigated to a page — so a Live Sync script can
advance. Script steps carry their own credentials (workspace, script, key); optionally
pass context (e.g. field values) for the step.

Example:

```javascript
await touchpoint.sendStep({
  stepId: "2f9d…-step-id",
  scriptId: "…",
  apiKey: "…",
  context: { selectedSeat: "4A" },
});
```

###### Parameters

###### params

[`SendStepParams`](#sendstepparams)

The step id, script credentials, and optional context.

###### Returns

`Promise`\<`void`\>

## Theming

### Theme

The full theme expressed as CSS custom properties.
This means that for instance colors can be made to switch automatically based on the system color mode by using the `light-dark()` CSS function.
Note also that not all colors need to be provided manually. For instance if only `primary` is provided, the rest of the primary colors will be computed automatically based on it.
Therefore, for a fully custom but minimal theme, you only need to provide `accent`, `primary`, `secondary`, `background`, `overlay`, and potentially the warning and error colors.

#### Example

```typescript
const theme: Partial<Theme> = {
  primary: "light-dark(rgb(0, 2, 9), rgb(255, 255, 255))",
  secondary: "light-dark(rgb(255, 255, 255), rgb(0, 2, 9))",
  accent: "light-dark(rgb(28, 99, 218), rgb(174, 202, 255))",
  background: "light-dark(rgba(220, 220, 220, 0.9), rgba(0, 2, 9, 0.9))",
};
```

#### Properties

##### fontFamily

```ts
fontFamily: string;
```

Font family

##### primary

```ts
primary: string;
```

Primary color

##### primary60

```ts
primary60: string;
```

Primary color with 60% opacity

##### primary40

```ts
primary40: string;
```

Primary color with 40% opacity

##### primary20

```ts
primary20: string;
```

Primary color with 20% opacity

##### primary10

```ts
primary10: string;
```

Primary color with 10% opacity

##### primary5

```ts
primary5: string;
```

Primary color with 5% opacity

##### primary1

```ts
primary1: string;
```

Primary color with 1% opacity

##### secondary

```ts
secondary: string;
```

Secondary color

##### secondary60

```ts
secondary60: string;
```

Secondary color with 60% opacity

##### secondary40

```ts
secondary40: string;
```

Secondary color with 40% opacity

##### secondary20

```ts
secondary20: string;
```

Secondary color with 20% opacity

##### secondary10

```ts
secondary10: string;
```

Secondary color with 10% opacity

##### secondary5

```ts
secondary5: string;
```

Secondary color with 5% opacity

##### secondary1

```ts
secondary1: string;
```

Secondary color with 1% opacity

##### accent

```ts
accent: string;
```

Accent color used for prominent buttons (e.g. the send button), the loader
animation, and selected card outlines. Defaults to black/white so that
setting a brand accent produces a clearly visible change.

##### accent50

```ts
accent50: string;
```

Accent color with 50% opacity

##### accent20

```ts
accent20: string;
```

Accent color with 20% opacity

##### background

```ts
background: string;
```

The background color of the main Touchpoint interface

##### overlay

```ts
overlay: string;
```

The color of the overlay covering the visible portion of the website when the Touchpoint interface does not cover the full screen

##### warningPrimary

```ts
warningPrimary: string;
```

Primary warning color

##### warningSecondary

```ts
warningSecondary: string;
```

Secondary warning color

##### errorPrimary

```ts
errorPrimary: string;
```

Primary error color

##### errorSecondary

```ts
errorSecondary: string;
```

Secondary error color

##### successPrimary

```ts
successPrimary: string;
```

Primary success color

##### successSecondary

```ts
successSecondary: string;
```

Secondary success color

##### focus

```ts
focus: string;
```

Focus outline color

##### innerBorderRadius

```ts
innerBorderRadius: string;
```

Inner border radius: used for most buttons

##### outerBorderRadius

```ts
outerBorderRadius: string;
```

Outer border radius: generally used for elements that contain buttons that have inner border radius. Also used by the launch button.

##### zIndexTouchpoint

```ts
zIndexTouchpoint: string;
```

z-index of the main conversation area

##### zIndexLaunchButton

```ts
zIndexLaunchButton: string;
```

z-index of the launch button

---

### CustomStyle

```ts
type CustomStyle = Pick<CSSProperties, (typeof allowedProperties)[number]>;
```

Style overrides applied to a caller-styleable surface: the full conversation
container — the expanded chat or full-screen voice experience, not the launch
icon or the `voiceMini` widget — and the user/agent message bubbles.

Only the properties in this type are supported; see
`TouchpointConfiguration.containerStyle` and
`TouchpointConfiguration.userMessageBubbleStyle`.

---

### IconName

```ts
type IconName = keyof typeof defaultIcons;
```

Name of a built-in icon, e.g. `"Close"`.

---

### IconOverrides

```ts
type IconOverrides = Partial<Record<IconName, Icon>>;
```

Replacement icons keyed by the name of the built-in icon they replace. Any
icon left out keeps its default.

## Modality components

### Ripple

```ts
const Ripple: FC<{
  className?: string;
  style?: CSSProperties;
}>;
```

A ripple effect composed of expanding circles, optionally with a border
tracing the container. The circles are masked so they only ever paint outside
the container (see `.touchpoint-ripple`), keeping its contents legible.

Colored with the theme accent, but only when the consumer set one: the
default accent is black/white (see `defaultTheme`), which would render the
ripple as a grey smudge, so an unset accent falls back to Touchpoint blue.

---

### BannerType

```ts
type BannerType = "error" | "warning" | "success";
```

The kinds of banner available.

- `error`: Something went wrong.
- `warning`: Something needs attention.
- `success`: Something went well.

---

### Banner

```ts
const Banner: FC<{
  type: BannerType;
  children: ReactNode;
  Icon?: FC<IconProps>;
  className?: string;
}>;
```

A pill-shaped message announcing an error, warning or success

#### Example

```tsx
import { Banner, React } from "@amazon-connect-touchpoint/web";

const MyBanner = () => (
  <Banner type="warning">Your session is about to expire.</Banner>
);
```

---

### Carousel

```ts
const Carousel: FC<{
  className?: string;
  children?: ReactNode;
}>;
```

Renders a carousel of cards.

#### Example

```tsx
import {
  Carousel,
  CustomCard,
  CustomCardImageRow,
  React,
} from "@amazon-connect-touchpoint/web";

const MyCarousel = ({ data }) => (
  <Carousel>
    {data.map((item) => (
      <CustomCard key={item.id}>
        <CustomCardImageRow src={item.image} alt={item.description} />
      </CustomCard>
    ))}
  </Carousel>
);
```

---

### CustomCard

```ts
const CustomCard: FC<{
  className?: string;
  children: ReactNode;
  selected?: boolean;
  onClick?: () => void;
  href?: string;
  newTab?: boolean;
}>;
```

A customizable card component that can function as a button or link.

#### Example

```tsx
import {
  CustomCard,
  CustomCardImageRow,
  CustomCardRow,
  React,
} from "@amazon-connect-touchpoint/web";

const MyCard = ({ data }) => (
  <CustomCard selected={data.active} onClick={() => alert("Card clicked!")}>
    <CustomCardImageRow
      src="https://example.com/image.jpg"
      alt="Example Image"
    />
    <CustomCardRow
      left={<div>Left Content</div>}
      right={<div>Right Content</div>}
      icon={MyIcon}
    />
  </CustomCard>
);
```

---

### CustomCardImageRow

```ts
const CustomCardImageRow: FC<{
  src: string;
  alt?: string;
}>;
```

A row within a CustomCard that displays an image.

---

### CustomCardRow

```ts
const CustomCardRow: FC<{
  left: ReactNode;
  right: ReactNode;
  icon?: Icon;
  className?: string;
}>;
```

A row within a CustomCard that displays left and right content, with an optional centered icon.

#### Example

```tsx
import {
  CustomCardRow,
  Icons,
  BaseText,
  React,
} from "@amazon-connect-touchpoint/web";

const MyCardRow = () => (
  <CustomCardRow
    left={<BaseText>Left Content</BaseText>}
    right={<BaseText>Right Content</BaseText>}
    icon={Icons.ArrowRight}
  />
);
```

---

### DateInput

```ts
const DateInput: FC<{
  onSubmit?: (date) => void;
  className?: string;
}>;
```

A date input

#### Example

```tsx
import { DateInput, React } from "@amazon-connect-touchpoint/web";

const MyDateInput = ({ conversationHandler }) => (
  <DateInput
    onSubmit={(date) => conversationHandler.sendContext({ myDate: date })}
  />
);
```

---

### IconButtonType

```ts
type IconButtonType = "main" | "ghost" | "subtle" | "coverup" | "error";
```

Represents the different types of icon buttons available in the application.

- `main`: The primary icon button.
- `ghost`: A transparent or less prominent icon button.
- `subtle`: An icon button that indicates an active state.
- `coverup`: An icon button used to cover up or mask something.

---

### IconButton

```ts
const IconButton: FC<{
  onClick?: MouseEventHandler<HTMLButtonElement>;
  label: string;
  className?: string;
  type: IconButtonType;
  Icon: FC<IconProps>;
}>;
```

A button showing only an icon (textual label is provided for accessibility)

#### Example

```tsx
import { IconButton, Icons, React } from "@amazon-connect-touchpoint/web";

const MyIconButton = () => (
  <IconButton
    label="Send message"
    onClick={() => alert("Icon button clicked!")}
    type="main"
    Icon={Icons.ArrowForward}
  />
);
```

---

### TextButton

```ts
const TextButton: FC<{
  onClick?: () => void;
  label: string;
  className?: string;
  type?: "main" | "error" | "ghost" | "subtle" | "grouped";
  Icon: FC<IconProps>;
}>;
```

A button with a visible textual label

#### Example

```tsx
import {
  TextButton,
  ArrowForward,
  React,
} from "@amazon-connect-touchpoint/web";

const MyTextButton = ({ onClickHandler }) => (
  <TextButton onClick={onClickHandler} label="Continue" />
);
```

---

### BaseText

```ts
const BaseText: FC<{
  children: ReactNode;
  faded?: boolean;
  className?: string;
}>;
```

Standard text component with base typography styles applied.

#### Example

```tsx
import { BaseText, React } from "@amazon-connect-touchpoint/web";

const MyText = () => <BaseText faded>This is some standard text.</BaseText>;
```

---

### SmallText

```ts
const SmallText: FC<{
  children: ReactNode;
  className?: string;
}>;
```

Small text component with smaller typography styles applied.

---

### html

```ts
const html: (strings, ...values) => unknown;
```

A tagged literal for creating reactive elements for custom modalities.
It already knows about all Touchpoint UI components, so you can use them directly without the need to import them.
Also very useful when using Touchpoint directly from CDN or in projects without a build step.

#### Parameters

##### strings

`TemplateStringsArray`

##### values

...`any`[]

#### Returns

`unknown`

#### Example

```ts
import { html, Icons } from "@amazon-connect-touchpoint/web";

const MyCustomModality = ({ data, conversationHandler }) =>
  html`<div style="display: flex; gap: 8px;">
    <IconButton
      label="Cancel"
      Icon=${Icons.Close}
      type="ghost"
      onClick=${() => {
     cancel();
   }}
    />
    <TextButton
      label="Submit"
      Icon=${Icons.ArrowForward}
      type="main"
      onClick=${() => conversationHandler.sendText("Button clicked!")}
    />
  </div>`;
```

---

### CustomModalityComponent

```ts
type CustomModalityComponent<Data> = ComponentType<{
  data: Data;
  conversationHandler: ConnectConversationHandler;
  className?: string;
  renderedAsOverlay?: boolean;
}>;
```

Custom Modalities allow rendering of rich user interfaces directly inside a conversation.
A custom modality component is a React component. It will receive the modality data as a
`data` prop, along with the conversation handler instance to interact with the conversation as
`conversationHandler` prop.

#### Type Parameters

##### Data

`Data`

The type of the modality being rendered by this component.

## Icons

### createIcon()

```ts
function createIcon(children, svgProps?): Icon;
```

Creates an Icon from SVG content. The result honors the `size` and
`className` props like the built-in icons, is hidden from assistive
technology, and defaults to a 24x24 `viewBox` filled with `currentColor`.

#### Parameters

##### children

[`ReactNode`](@amazon-connect-touchpoint/namespaces/React/README.md#reactnode)

the SVG content, e.g. `<path d="..." />`

##### svgProps?

[`SVGProps`](@amazon-connect-touchpoint/namespaces/React/README.md#svgprops)\<`SVGSVGElement`\>

overrides for the `<svg>` element, e.g. a different `viewBox` or stroke-based styling

#### Returns

`Icon`

an icon component

#### Example

```tsx
import { createIcon } from "@amazon-connect-touchpoint/web";

const Close = createIcon(
  <path d="M5 5L19 19M19 5L5 19" stroke="currentColor" strokeWidth={2} />,
);

touchpoint.update({ icons: { Close } });
```

## Live Sync

### PageState

Internal state that the automatic context maintains.

#### Properties

##### formElements

```ts
formElements: Record<string, Element>;
```

Mapping from form element IDs to their DOM elements

##### links

```ts
links: Record<string, string>;
```

Mapping from link element names to their URLs

##### customActions

```ts
customActions: Map<string, (arg) => void>;
```

Mapping from custom actions to their handlers

---

### LiveSyncContext

LiveSync context information that is sent to the LLM.

#### Properties

##### uri?

```ts
uri?: string;
```

Identifier for which page you are currently on. This can be used to filter the relevant KB pages.

##### fields?

```ts
fields?: InteractiveElementInfo[];
```

The active form fields, provided by the app (deterministically or via its own page
inspection). Used in conjunction with the Live Sync node's "input" action type.

##### scopes?

```ts
scopes?: string[];
```

Scope tags describing the current application scope/state, so the agent knows which of
its Live Sync-node tools and actions are available at this point in the journey (e.g.
narrowing 20 tools / 12 actions down to the few relevant here).

##### destinations?

```ts
destinations?: string[];
```

Human readable location names that can be navigated to.

##### actions?

```ts
actions?: object[];
```

Custom actions that can be performed.

###### action

```ts
action: string;
```

The name of the action, used to invoke it.

###### description?

```ts
description?: string;
```

A short description of the action

###### schema?

```ts
schema?: any;
```

A schema for validating the action's input. Should follow the JSON Schema specification.

---

### LiveSyncConnection

Connection details for the Live Sync action socket. Providing these enables
Live Sync: Touchpoint opens the socket and lets the assistant drive the page.

#### Properties

##### deploymentKey

```ts
deploymentKey: string;
```

Deployment key for the Live Sync socket.

##### apiKey

```ts
apiKey: string;
```

API key for the Live Sync socket.

##### contactId?

```ts
contactId?: string;
```

Amazon Connect contact ID; sent as `conversationId` on the wire. Optional — when
omitted, Live Sync uses the contact ID from the active chat/voice session (from
StartChatContact / StartWebRTCContact), enabling Live Sync collocated with the page.

Set it explicitly to synchronize a separate contact — most commonly an inbound
**phone call** — to the webpage Touchpoint is installed on, so the caller's voice
conversation can drive this page (pass the phone call's contact ID here).

---

### SendStepParams

Parameters for [TouchpointInstance.sendStep](#sendstep). Script steps authenticate separately
from the deployment-key context channel (the Voice+ Track API), so each call carries its
own workspace, script, and key — they are not part of the Live Sync config.

#### Properties

##### stepId

```ts
stepId: string;
```

The Live Sync script step identifier.

##### scriptId

```ts
scriptId: string;
```

Script / journey ID (sent as `journeyId` in the body).

##### apiKey

```ts
apiKey: string;
```

Script-specific Live Sync API key (sent as the `nlx-api-key` header).

##### context?

```ts
context?: Record<string, unknown>;
```

Optional context data to attach to the step.

---

### LiveSyncWebMcp

Opt-in, experimental WebMCP support: hand the tools the page already declares through the
[WebMCP](https://developer.chrome.com/docs/ai/webmcp) API to the assistant as Live Sync
custom actions, instead of declaring them a second time.

WebMCP is itself an origin trial, not a shipped web standard, and this adapter is expected to
change with it — hence the `experimental` prefix on the option. Treat its shape as unstable:
it may change or be withdrawn in a minor release.

#### Properties

##### experimentalWebMcp?

```ts
experimentalWebMcp?: boolean | WebMcpAdapterOptions;
```

Expose the page's WebMCP tools — imperative (`document.modelContext.registerTool`)
and declarative (`toolname` on a `<form>`) alike — to the assistant as custom
actions, kept in step with the registry as tools come and go. Pass an object to
choose which tools cross over, rename them, or observe what they return.

Adapted tools are merged with the actions the page declares through
[TouchpointInstance.sendContext](#sendcontext), which win on a name clash. Tool output is
not sent to the assistant — Live Sync actions have no return channel — so use
[WebMcpAdapterOptions.onToolResult](#ontoolresult) to decide what it learns next.

Off by default, so turning it on is where the page decides that tools it registers
for a browser agent are also available to the assistant. Use
[WebMcpAdapterOptions.filter](#filter) to choose which ones.

Named for what it is. WebMCP ships behind an origin trial and its API is still moving, so
this option is not covered by the SDK's compatibility promise and may change or disappear
in a minor release. Pin the SDK version if you depend on it.

###### Default Value

```ts
false;
```

---

### LiveSyncConfig

```ts
type LiveSyncConfig = LiveSyncConnection &
  LiveSyncWebMcp &
  (
    | {
        automaticContext?: true;
        navigation?: (action, destination, destinations) => void;
        input?: (fields, pageFields) => void;
        custom?: (action, payload) => void;
        customizeAutomaticContext?: (arg) => object;
      }
    | {
        automaticContext: false;
        navigation?: (action, destination?) => void;
        input?: (fields) => void;
        custom?: (action, payload) => void;
      }
  );
```

Configuration for Live Sync: the connection details, plus how the assistant
may drive the page (navigation, form filling, custom actions).

---

### LiveSyncCustomAction

During a Live Sync liveSync conversation, you can indicate to the application the availability of
custom actions that the user can invoke.

#### Properties

##### action

```ts
action: string;
```

The name of the action, used to invoke it. Should be unique and descriptive in the context of the LLM.

##### description?

```ts
description?: string;
```

A short description of the action, used to help the LLM understand its purpose.

If omitted, then the action will not be sent to the application and must be triggered
from the application side.

##### schema?

```ts
schema?: any;
```

A JSON Schema that defines the structure of the action's input.

Use descriptive names and `description` fields to give the underlying LLM plenty of context for
it to generate reasonable parameters. Note that the LLM output will be validated (and transformed)
with this schema, so you are guaranteed type safe inputs to your handler.

Should follow the JSONSchema specification.

##### input?

```ts
input?: any;
```

Any additional input data that the LLM should have.

##### handler

```ts
handler: (value) => void;
```

A handler that will be called with an argument matching the schema when the action is invoked.

###### Parameters

###### value

`any`

###### Returns

`void`

---

### InteractiveElementInfo

Accessibility information with ID

#### Indexable

```ts
[key: string]: any
```

#### Properties

##### id

```ts
id: string;
```

Form element ID (assigned by the analysis logic, not necessarily equal to the DOM ID)

---

### PageForms

Page forms with elements

#### Properties

##### context

```ts
context: InteractiveElementInfo[];
```

Page context

##### formElements

```ts
formElements: Record<string, Element>;
```

Form element references

---

### analyzePageForms()

```ts
function analyzePageForms(): PageForms;
```

Analyze page forms

#### Returns

[`PageForms`](#pageforms)

Context and state about all the form elements detected on the page using accessibility APIs.

---

### WebMcpToolAnnotations

Hints a WebMCP tool carries about what calling it does. All are optional and default
to `false`.

#### Properties

##### readOnlyHint?

```ts
readOnlyHint?: boolean;
```

The tool only reads state and has no side effects.

##### consequentialHint?

```ts
consequentialHint?: boolean;
```

Calling the tool is significant or hard to reverse, so it warrants confirmation.

##### untrustedContentHint?

```ts
untrustedContentHint?: boolean;
```

The tool returns content the page does not control, such as user-generated text.

##### debugging?

```ts
debugging?: boolean;
```

The tool exists for developer tooling, so general-purpose agents are expected to
skip it. [adaptWebMcpTools](#adaptwebmcptools) skips these by default.

---

### WebMcpToolDescriptor

A WebMCP tool as the browser reports it. Only the fields the adapter reads are
described here; the browser may include more.

#### Properties

##### name

```ts
name: string;
```

Tool name, unique within the page. Becomes the Live Sync action name.

##### description?

```ts
description?: string;
```

What the tool does and when to call it. Live Sync only advertises actions that have
a description, so a tool without one is registered for dispatch but not offered to
the assistant.

##### inputSchema?

```ts
inputSchema?: any;
```

JSON Schema for the tool's input. Becomes the Live Sync action schema.

##### outputSchema?

```ts
outputSchema?: any;
```

JSON Schema for the tool's output, when the page declares one.

##### annotations?

```ts
annotations?: WebMcpToolAnnotations;
```

Hints about the effect of calling the tool.

##### origin?

```ts
origin?: string;
```

Origin that registered the tool.

##### source?

```ts
source?: string;
```

Which WebMCP API the tool came from.

---

### WebMcpModelContext

The part of the WebMCP registry the adapter uses — `document.modelContext` in Chrome.
Declared structurally so the adapter compiles without WebMCP type definitions, and so
a polyfill or a test double can be passed in through
[WebMcpAdapterOptions.modelContext](#modelcontext).

#### Properties

##### getTools

```ts
getTools: () =>
  | WebMcpToolDescriptor[]
| Promise<WebMcpToolDescriptor[]>;
```

Lists the tools currently registered on the page.

###### Returns

\| [`WebMcpToolDescriptor`](#webmcptooldescriptor)[]
\| `Promise`\<[`WebMcpToolDescriptor`](#webmcptooldescriptor)[]\>

##### executeTool

```ts
executeTool: (tool, input?) => unknown;
```

Runs one of the tools [WebMcpModelContext.getTools](#gettools) returned, passing the
input the assistant produced. The result is awaited, so returning a promise and
returning a value both work.

###### Parameters

###### tool

[`WebMcpToolDescriptor`](#webmcptooldescriptor)

###### input?

`unknown`

###### Returns

`unknown`

##### addEventListener

```ts
addEventListener: (type, listener) => void;
```

Subscribes to registry events; the adapter listens for `toolchange`.

###### Parameters

###### type

`string`

###### listener

() => `void`

###### Returns

`void`

##### removeEventListener

```ts
removeEventListener: (type, listener) => void;
```

Removes a listener added with [WebMcpModelContext.addEventListener](#addeventlistener).

###### Parameters

###### type

`string`

###### listener

() => `void`

###### Returns

`void`

---

### WebMcpToolResult

The outcome of an adapted WebMCP tool call. Live Sync actions have no return channel,
so the result is reported here rather than sent to the assistant — see
[WebMcpAdapterOptions.onToolResult](#ontoolresult).

#### Properties

##### action

```ts
action: string;
```

The Live Sync action name the assistant invoked.

##### tool

```ts
tool: WebMcpToolDescriptor;
```

The WebMCP tool that ran.

##### input

```ts
input: unknown;
```

The input the assistant produced, after Live Sync validated it against the schema.

##### output?

```ts
output?: unknown;
```

What the tool returned, when it succeeded. `executeTool` resolves with the JSON
serialization of the return value, so this is normally a string to be parsed.

##### error?

```ts
error?: unknown;
```

Why the tool failed, when it did.

---

### WebMcpAdapterOptions

Options for exposing WebMCP tools to Live Sync as custom actions.

#### Properties

##### filter?

```ts
filter?: (tool) => boolean;
```

Chooses which tools to expose to the assistant. Defaults to every tool that is not
annotated `debugging`.

Select by name, e.g. `(tool) => ["search_flights", "list_flights"].includes(tool.name)`
for an allowlist or `(tool) => tool.name !== "book_flight"` to name the exceptions,
or by annotation, e.g. `(tool) => tool.annotations?.readOnlyHint === true` to adapt
read-only tools only.

###### Parameters

###### tool

[`WebMcpToolDescriptor`](#webmcptooldescriptor)

###### Returns

`boolean`

##### actionName?

```ts
actionName?: (tool) => string;
```

Maps a tool to the Live Sync action name the assistant uses. Defaults to the tool's
own name. Useful to namespace adapted tools, e.g. `` (tool) => `webmcp_${tool.name}` ``.
Tools that map to a name already taken are skipped.

###### Parameters

###### tool

[`WebMcpToolDescriptor`](#webmcptooldescriptor)

###### Returns

`string`

##### onToolResult?

```ts
onToolResult?: (result) => void;
```

Called after each adapted tool call with what the tool returned or threw. Live Sync
actions return nothing to the assistant, so use this to decide what it should learn
next — typically pushing a fresh `scopes` / `fields` context, or rendering the
result on the page.

###### Parameters

###### result

[`WebMcpToolResult`](#webmcptoolresult)

###### Returns

`void`

##### modelContext?

```ts
modelContext?: WebMcpModelContext | null;
```

The WebMCP registry to read. Defaults to `document.modelContext`, falling back to
`navigator.modelContext`. When neither exists the adapter does nothing.

##### retryDelays?

```ts
retryDelays?: number[];
```

Delays, in milliseconds, between attempts to advertise the adapted tools. A context
push fails until Amazon Connect has handed the contact to the application, so the
adapter retries. Defaults to `[1000, 2000, 4000]`; pass `[]` to disable retries.

---

### adaptWebMcpTools()

```ts
function adaptWebMcpTools(onActions, options?): () => void;
```

Exposes the page's WebMCP tools to Live Sync as custom actions, keeping them in step
with the registry: the adapter reads the tools once, re-reads them on every
`toolchange`, and calls `onActions` whenever the resulting action list changes.

Experimental, and named so in the configuration: WebMCP is behind an origin trial and its API
is still moving, so this adapter is outside the SDK's compatibility promise and may change or
be withdrawn in a minor release.

Usually there is no need to call this directly — set `liveSync.experimentalWebMcp` in the
Touchpoint configuration and Touchpoint wires it up, merging adapted tools with any
actions the page declares itself. Call it directly to drive `sendContext` yourself.

#### Parameters

##### onActions

(`actions`) => `void` \| `Promise`\<`void`\>

Called with the full list of adapted actions, handlers included.
May return a promise; if it rejects, the adapter retries per
[WebMcpAdapterOptions.retryDelays](#retrydelays).

##### options?

[`WebMcpAdapterOptions`](#webmcpadapteroptions) = `{}`

How to select, name and report on the adapted tools.

#### Returns

A teardown function that stops listening and cancels pending retries.

() => `void`

#### Example

```javascript
import { adaptWebMcpTools } from "@amazon-connect-touchpoint/web";

const stop = adaptWebMcpTools(
  (actions) => touchpoint.sendContext({ actions }),
  {
    filter: (tool) => tool.annotations?.consequentialHint !== true,
    onToolResult: ({ action, output }) => {
      console.log(`${action} returned`, output);
    },
  },
);
```

## Other

### ChatClient

```ts
type ChatClient = InstanceType<typeof connect.ChatSession.ChatClient>;
```

Instance type of [ChatClient](#chatclient-1).

---

### ChatClient

```ts
const ChatClient: typeof ChatClient = connect.ChatSession.ChatClient;
```

Base class for custom chat clients, re-exported from amazon-connect-chatjs
(`connect.ChatSession.ChatClient`). Extend it and pass an instance as `customChatClient`
to route Participant Service calls through your own backend.
See https://github.com/amazon-connect/amazon-connect-chatjs#connectchatsessionchatclient

---

### ChatDetails

Chat details

#### Properties

##### contactId

```ts
contactId: string;
```

The contact ID

##### participantId

```ts
participantId: string;
```

The participant ID

##### participantToken?

```ts
participantToken?: string;
```

The participant token used for authentication. Optional when a
`customChatClient` is provided.

---

### DetailsRequestParams

Parameters to pass when calling the `startChatEndpoint`.

#### Extended by

- [`ConnectConfig`](#connectconfig)

#### Properties

##### instanceId?

```ts
instanceId?: string;
```

Connect instance ID

##### contactFlowId?

```ts
contactFlowId?: string;
```

Contact flow ID to use

##### participantDisplayName?

```ts
participantDisplayName?: string;
```

Customer display name

##### contactAttributes?

```ts
contactAttributes?: Record<string, string>;
```

Contact attributes passed to the contact flow

##### supportedMessagingContentTypes?

```ts
supportedMessagingContentTypes?: string[];
```

Content types the chat participant supports receiving.
Defaults to text/plain, text/markdown, application/json, and interactive messages.

---

### Response

```ts
type Response =
  ApplicationResponse | UserResponse | NoticeResponse | FailureMessage;
```

A response from the application or the user.

---

### Copy

Copy configuration

#### Properties

##### escalationAttemptNotice

```ts
escalationAttemptNotice: string;
```

Escalation attempt notice

##### escalationNotice

```ts
escalationNotice: string;
```

Escalation notice

##### restartConversationButtonLabel

```ts
restartConversationButtonLabel: string;
```

Restart conversation button label

##### startNewConversationButtonLabel

```ts
startNewConversationButtonLabel: string;
```

Label for the button shown after the conversation has ended, which starts a new one.

##### downloadTranscriptButtonLabel

```ts
downloadTranscriptButtonLabel: string;
```

Settings menu: download transcript button label.

##### endConversationButtonLabel

```ts
endConversationButtonLabel: string;
```

Settings menu: end conversation button label.

##### endConversationConfirm

```ts
endConversationConfirm: object;
```

Confirmation dialog shown before ending the conversation.

###### title

```ts
title: string;
```

Dialog title.

###### body

```ts
body: string;
```

Dialog body.

###### confirm

```ts
confirm: string;
```

Confirm (end) button label.

###### cancel

```ts
cancel: string;
```

Cancel button label.

##### escalationButtonLabel

```ts
escalationButtonLabel: string;
```

Restart conversation button label

##### sendMessageButtonLabel

```ts
sendMessageButtonLabel: string;
```

Send message button label

##### authentication?

```ts
authentication?: object;
```

Copy for the Amazon Connect chat authentication card (Authenticate Customer
flow block). Optional — an English default is used when omitted.

###### heading

```ts
heading: string;
```

Heading shown above the authentication card.

###### authenticate

```ts
authenticate: string;
```

Label for the button that opens the identity provider's login.

###### continueWithoutSigningIn

```ts
continueWithoutSigningIn: string;
```

Label for the secondary action that skips sign-in (cancels authentication).

###### lockedInputHint

```ts
lockedInputHint: string;
```

Overlay hint shown on the disabled input while authentication is pending.

###### status

```ts
status: Record<AuthenticationStatus, string>;
```

Status line text, keyed by AuthenticationStatus.

##### liveSyncAgent?

```ts
liveSyncAgent?: object;
```

Copy for Live Sync for agents on a chat (`config.liveSyncAgent`): the agent sees this page, not the
whole screen. Optional — an English default is used when omitted.

###### request

```ts
request: string;
```

Prompt shown once the agent asks to view the page.

###### share

```ts
share: string;
```

Button that starts sharing.

###### starting

```ts
starting: string;
```

Shown while sharing starts.

###### sharing

```ts
sharing: string;
```

Shown while the agent can see the page.

###### stop

```ts
stop: string;
```

Button that stops sharing.

###### failed

```ts
failed: string;
```

Shown when sharing failed to start.

##### toolApproval?

```ts
toolApproval?: object;
```

Copy for the tool approval card (`ToolApproval` modality). Optional — an English
default is used when omitted.

###### needed

```ts
needed: string;
```

Label above an open approval request.

###### approve

```ts
approve: string;
```

Default label of the approving action, when the request offers none of its own.

###### deny

```ts
deny: string;
```

Default label of the declining action, when the request offers none of its own.

###### outcomes

```ts
outcomes: Record<
  "approved" | "declined" | "no_decision" | "asked_again",
  {
    title: string;
    status: string;
  }
>;
```

Title and status of a settled request, by outcome.

##### participants

```ts
participants: object;
```

Participant display names shown when `showParticipantInfo` is enabled.

###### you

```ts
you: string;
```

The end user.

###### bot

```ts
bot: string;
```

The automated assistant.

###### agent

```ts
agent: string;
```

A human agent.

##### messageStatus

```ts
messageStatus: object;
```

Labels for per-message delivery status (MessageStatus).

###### sending

```ts
sending: string;
```

Message is being sent.

###### sent

```ts
sent: string;
```

Message was accepted by Amazon Connect.

###### delivered

```ts
delivered: string;
```

Message was delivered to the recipient.

###### read

```ts
read: string;
```

Message was read by the recipient.

###### failed

```ts
failed: string;
```

Message failed to send.

##### guide

```ts
guide: object;
```

Labels for Amazon Connect Views / step-by-step Guides.

###### label

```ts
label: string;
```

Small label shown above the guide title on the card.

###### defaultTitle

```ts
defaultTitle: string;
```

Fallback title while the view is loading or if it has no name.

###### defaultSubtitle

```ts
defaultSubtitle: string;
```

Fallback subtitle.

###### loading

```ts
loading: string;
```

Shown while the view definition is being resolved.

###### error

```ts
error: string;
```

Shown if the view could not be loaded.

###### placeholder

```ts
placeholder: string;
```

Placeholder body shown in the guide modal (form renderer pending).

###### close

```ts
close: string;
```

Accessible label for closing the guide.

###### status

```ts
status: object;
```

Guide progress states shown as a badge.

###### status.notStarted

```ts
notStarted: string;
```

The guide has not been opened yet.

###### status.inProgress

```ts
inProgress: string;
```

The guide has been opened but not completed.

###### status.complete

```ts
complete: string;
```

The guide has been completed.

##### announcements

```ts
announcements: object;
```

Text spoken by the screen reader live region as the conversation progresses.
Never shown on screen.

###### thinking

```ts
thinking: string;
```

Spoken after the user sends a message, while the reply is pending.

###### received

```ts
received: string;
```

Spoken when a reply arrives that has no text of its own.

###### choice

```ts
choice: string;
```

Spoken after a reply offering exactly one choice. `{count}` is substituted.

###### choices

```ts
choices: string;
```

Spoken after a reply offering several choices. `{count}` is substituted.

## Utilities

### version

```ts
const version: string = packageJson.version;
```

Package version
