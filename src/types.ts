/**
 * Hand-curated types for the original posts / flows / analytics methods and
 * for outbound webhooks (which the public spec types loosely).
 *
 * Every other resource is typed from `src/generated.ts`, generated from the
 * OpenAPI spec and exported as the `Api` namespace.
 * The hand-curated types here stay terse and stable so the public SDK surface
 * doesn't churn every time an internal response shape changes.
 */

import type {
  Platform,
  BulkOperationResult,
  BulkPostActionRequest,
  FlowPendingSummary,
  FlowStats as GeneratedFlowStats,
} from './generated'

/**
 * Platform ids: `KnownPlatform | (string & {})`. The public spec lists only
 * public platforms, so new ids arrive as plain strings without a type error.
 */
export type { Platform, KnownPlatform } from './generated'

export type PostStatus =
  | 'draft' | 'scheduled' | 'publishing' | 'published'
  | 'partially_published' | 'failed' | 'pending_approval'

export type FlowStatus = 'draft' | 'published' | 'paused' | 'archived'

export type ScheduleType = 'immediate' | 'scheduled'

export type MediaType = 'image' | 'video' | 'gif'

/** A connected account as `accounts.list()` returns it. Disconnected accounts are not listed. */
export interface ConnectedAccount {
  id: string
  platform: Platform
  platform_user_id: string
  /** The handle on the platform, without the @. */
  username?: string
  name?: string
  display_name?: string
  profile_picture_url?: string
  /** Instagram account type: `PERSONAL`, `BUSINESS` or `CREATOR`. */
  account_type?: string
  /** `connected`, or a state such as `needs_reauth` or `expired` that needs a reconnect in Connected accounts. */
  status: string
  /** Most characters a post on this account may have. */
  text_limit?: number
  /** True when the account must be reconnected before posts to it go out. Its automations keep running. */
  reconnect_to_publish?: boolean
  [key: string]: unknown
}

/** Result of `accounts.list()`. */
export interface ConnectedAccountList {
  data: ConnectedAccount[]
  /** The account to open on when your app has no choice of its own. Null when there is none. */
  selected_account_id?: string | null
}

export interface MediaItem {
  type: MediaType
  url: string
  thumbnail_url?: string
  /** Image description sent to platforms that take alt text (up to 1,000 characters). */
  alt_text?: string
  /** A video's chosen cover image (an https URL), where the platform takes one. */
  cover_url?: string
  /** Or the cover as a frame of the video, in milliseconds. */
  cover_time_ms?: number
}

/** Per-platform changes to a post (`platform_overrides[platform]`). */
export interface PlatformOverride {
  text?: string
  media?: MediaItem[]
  /** The platform's copy no longer follows edits to the shared text. */
  detached?: boolean
  /** A signature id, or `'none'` for no signature on this platform. */
  signature_id?: string
  [key: string]: unknown
}

export interface PlatformTarget {
  platform: Platform
  account_id: string
  platform_post_id?: string
}

export interface Post {
  id: string
  text: string
  status: PostStatus
  platforms: PlatformTarget[]
  media?: MediaItem[]
  scheduled_at?: string
  timezone?: string
  created_at: string
  updated_at: string
  [key: string]: unknown
}

export interface CreatePostInput {
  /** Post body text. Each platform's limit applies when the post is scheduled. */
  text: string
  /** `metadata` carries platform options as flat string keys (e.g. `shorten_links: 'true'`). */
  platforms: Array<{ platform: Platform; account_id: string; metadata?: Record<string, string> }>
  media?: MediaItem[]
  platform_overrides?: Record<string, PlatformOverride>
  schedule_type: ScheduleType
  scheduled_at?: string
  timezone?: string
}

export interface Flow {
  id: string
  name: string
  description?: string
  account_id: string
  platform_user_id: string
  status: FlowStatus
  trigger?: { type: string; [key: string]: unknown }
  created_at: string
  updated_at: string
  [key: string]: unknown
}

/** Return value of `flows.get()`: the flow with its graph. */
export type FlowWithGraph = Flow & {
  nodes: FlowNode[]
  edges: FlowEdge[]
  /** With `version: 'pending'`: the unpublished changes, or null when there are none. */
  pending?: FlowPendingSummary | null
  /** With `version: 'pending'`: where graph edits to this flow go (`pending` for a live flow). */
  target?: 'live' | 'pending'
  /** True for a live flow stored in an older format, which cannot be edited while it is on. */
  legacyFormat?: boolean
}

export interface CreateFlowInput {
  name: string
  description?: string
  account_id: string
  platform_user_id: string
  platform?: Platform
  trigger?: { type: string; [key: string]: unknown }
  /** What the flow should do, in plain language. The steps are built from it in the background; the flow stays a draft. */
  seed_prompt?: string
  /** One key per create intent (8 to 128 characters). A repeat with the same key returns the flow the first call created. */
  idempotency_key?: string
}

interface GenerateFlowBase {
  account_id: string
  platform_user_id: string
  /** Defaults to `instagram`. */
  platform?: Platform
  /** Language the AI writes in, such as `en` or `es`. Defaults to the account owner's language. */
  locale?: string
}

/** Body of `flows.generate()`. */
export type GenerateFlowInput = GenerateFlowBase & (
  | {
      /** What the flow should do, in plain language. */
      prompt: string
      description?: undefined
    }
  | {
      /** @deprecated Use `prompt`. Sent to the API as `prompt`. */
      description: string
      prompt?: undefined
    }
)

/** Result of `flows.generate()`: the flow the AI saved as a draft. Read its steps with `flows.get(id)`. */
export interface GeneratedFlow {
  id: string
  name: string
  /** What the AI said while it built the flow (may be empty). */
  text: string
}

/**
 * A flow step. `id` is the step's database id (the API's `_id`): pass it to
 * `updateNode`, and as `source_id` / `target_id` to `addEdge`. `addNode` puts
 * the id you sent (or the API's `node_<time>` one) in `temp_id`; the API
 * finds steps by `_id` only.
 */
export interface FlowNode {
  id: string
  _id?: string
  type: string
  data: Record<string, unknown>
  position?: { x: number; y: number }
  name?: string
  /** The `id` the step was created with. The node and edge routes do not accept it. */
  temp_id?: string
  [key: string]: unknown
}

/**
 * A connection between two steps. `flows.get()` lists them as stored
 * (`source_id`, `target_id`); `addEdge()` returns the API's create answer
 * (`source`, `target`, with `label` and `condition` in `data`).
 */
export interface FlowEdge {
  id: string
  _id?: string
  source_id?: string
  target_id?: string
  source?: string
  target?: string
  label?: string
  condition?: Record<string, unknown>
  type?: string
  data?: Record<string, unknown>
  [key: string]: unknown
}

/** Body of `flows.addNode()`. */
export interface AddNodeInput {
  /** The step type, such as `message`. */
  type: string
  /** Where the step sits on the canvas. The API requires it. */
  position: { x: number; y: number }
  /** The step's content. A `name` in it wins over `name` below. */
  data?: Record<string, unknown>
  /** Defaults to "<Type> Node". */
  name?: string
  /** Your own id for the step, returned as `temp_id`. The step's `id` is its database id. */
  id?: string
}

/**
 * Body of `flows.addEdge()`. Steps are named by their `id` (the database id
 * `addNode`, `updateNode` and `flows.get` return). A connection always leaves
 * the source step's default output.
 */
export interface AddEdgeInput {
  /** The step the connection leaves from. */
  source_id?: string
  /** The step the connection goes to. */
  target_id?: string
  label?: string
  /** Defaults to `{ type: 'default' }`. */
  condition?: Record<string, unknown>
  /** Your own id for the connection. Defaults to `edge_<time>`. */
  id?: string
  /** @deprecated Use `source_id`. Sent as `source_id`. */
  source?: string
  /** @deprecated Use `target_id`. Sent as `target_id`. */
  target?: string
  /** @deprecated The API does not read it; not sent. */
  source_handle?: string
  /** @deprecated The API does not read it; not sent. */
  target_handle?: string
  /** @deprecated The API does not read it; not sent. */
  type?: string
  /** @deprecated The API does not read it; not sent. Use `label` and `condition`. */
  data?: Record<string, unknown>
}

/** Result of `flows.delete()`: the flow, now in the trash (`status: 'archived'`). */
export interface DeletedFlow {
  success: true
  message: string
  flow: Flow
}

/** Result of `flows.stats()`: triggers, button clicks, people, runs by status and triggers per day. */
export type FlowStats = GeneratedFlowStats

export interface AnalyticsQuery {
  post_id?: string
  start_date?: string
  end_date?: string
  platform?: Platform
}

export interface AnalyticsResponse {
  impressions: number
  reach: number
  engagement: number
  likes: number
  comments: number
  shares: number
  [key: string]: unknown
}

export interface Paginated<T> {
  data: T[]
  pagination: {
    limit: number
    offset: number
    total: number
  }
}

export interface ListPostsQuery {
  status?: PostStatus
  limit?: number
  offset?: number
}

export interface ListFlowsQuery {
  /** Required. The connected account's `platform_user_id` (from `accounts.list()`). */
  platform_user_id: string
}

/**
 * Body of `posts.bulk()`: one action applied to up to 50 existing posts.
 * - `schedule` needs `scheduled_for` (ISO 8601) and takes an optional `timezone`
 * - `delete` deletes the posts
 * - `update_status` needs `status` (`draft` or `scheduled`)
 */
export type BulkPostActionInput = BulkPostActionRequest

/** Result of `posts.bulk()`: how many posts the action applied to. */
export type BulkPostActionResult = BulkOperationResult

// ── Outbound webhooks ───────────────────────────────────────────────

/** Events a webhook can subscribe to. */
export type WebhookEvent =
  | 'post.published'
  | 'post.failed'
  | 'post.review_decision'
  | 'post.plug_fired'
  | 'flow.triggered'
  | 'flow.completed'
  | 'flow.error'
  | 'message.received'
  | 'comment.received'
  | 'account.disconnected'
  | 'whatsapp.template_status'
  | (string & {})

export type WebhookIntegrationType = 'webhook' | 'custom' | 'n8n' | 'make' | 'zapier'

export interface WebhookSubscription {
  id: string
  target_url: string
  events: WebhookEvent[]
  integration_type: WebhookIntegrationType | (string & {})
  active: boolean
  account_ids: string[]
  consecutive_failures: number
  disabled_at: string | null
  disabled_reason: string | null
  last_delivery_at: string | null
  last_status: number | null
  last_error: string | null
  created_at: string
  updated_at: string
}

export interface CreateWebhookInput {
  /** Public HTTPS URL. */
  target_url: string
  events: WebhookEvent[]
  integration_type?: WebhookIntegrationType
  /** Only events about these connected accounts. Empty: every account. */
  account_ids?: string[]
}

export interface UpdateWebhookInput {
  target_url?: string
  events?: WebhookEvent[]
  account_ids?: string[]
  active?: boolean
}

/** The JSON body SociaHive POSTs to a webhook. */
export interface WebhookDelivery<D = Record<string, unknown>> {
  id: string
  event: WebhookEvent
  timestamp: string
  data: D
}
