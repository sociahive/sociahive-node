# Changelog

All notable changes to `@sociahive/sdk` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.8.0] - 2026-12-28

### Added

- `youtube.comments()`, `youtube.moderateComments(input)` and `youtube.setCaptions(videoId, input)` list and moderate the comments on a connected YouTube channel, and set a video's captions from an .srt or .vtt link.
- `facebook.posts()`, `facebook.updatePost()`, `facebook.deletePost()`, `facebook.comments()`, `facebook.moderateComments()` and `facebook.replyToComment()` manage what is already on a connected Facebook Page: list its posts, edit one SociaHive published, delete one, and read, hide, unhide, delete or answer comments.
- Facebook targets take the content type `reel`, and the `metadata` options `fb_cta_type`, `fb_cta_link` (a button on a link post) and `fb_target_countries` (who sees the post).
- YouTube targets take `yt_captions_url` and `yt_captions_language`.

## [0.7.0] - 2026-12-28

### Added

- `youtube.videos()`, `youtube.updateVideo(videoId, patch)`, `youtube.playlists()` and `youtube.addToPlaylist(input)` manage what is already on a connected YouTube channel, including videos that were not posted through SociaHive. `updateVideo` changes the title, description, tags, category, privacy, embedding or license, and only the fields you send. `addToPlaylist` takes a playlist id or a title; a title no playlist has creates it. Up to 30 edits and 50 playlist additions a day.
- Post options for YouTube targets, in the target's `metadata`: `yt_playlist`, `yt_notify_subscribers`, `yt_embeddable` and `yt_license`.

### Changed

- A video's `cover_url` is also sent to Facebook video posts.

## [0.6.0] - 2026-12-27

### Added

- `posts.setYouTubeThumbnail(postId, thumbnailUrl, { accountId })` sets a new custom thumbnail on the YouTube video or Short a post already published. It resolves with `updated`, the channels and videos that were changed. It throws a `SociaHiveError` with code `NOT_PUBLISHED` when the video is not live yet (set the `yt_thumbnail_url` option on the post instead), `VIDEO_PROCESSING` while YouTube is still processing the video, and `THUMBNAIL_NOT_SET` with YouTube's reason when YouTube refuses the image. Up to 20 thumbnail changes a day.

### Changed

- Types regenerated from the API's OpenAPI document: sequence steps list every step type (`message`, `delay`, `action`, `sms`, `email`, `condition`).

## [0.5.0] - 2026-12-12

### Fixed

- `flows.generate()` works. It sent `description`, which the API refuses with HTTP 400, and expected a JSON flow, but the API answers with an event stream. It now sends `prompt`, reads the stream and resolves with the saved flow's `id` and `name`, plus `text` (what the AI said while it built the flow). Read the steps with `flows.get(id)`. It throws a `SociaHiveError` with the stream's `code` when the AI reports an error, and with code `no_flow` when the stream ends without a flow. It waits up to two minutes; pass `{ timeoutMs }` as the second argument to change that. `description` still works as a deprecated name for `prompt`. **Breaking** for TypeScript code that used the result as a full `Flow`.
- `ConnectedAccount` lists the fields `accounts.list()` returns: `username`, `name`, `display_name`, `profile_picture_url`, `account_type`, `status`, `text_limit` and `reconnect_to_publish`. `is_active`, `platform_username` and `created_at` are removed: the API never returned them. Use `status === 'connected'` for `is_active` and `username` for `platform_username`. **Breaking** for TypeScript code that read the removed fields; they were always `undefined`.
- `accounts.list()` is typed with `selected_account_id`, the account to open on when your app has no choice of its own.
- `FlowStats` matches what `flows.stats()` returns: `total_triggers`, `total_button_clicks`, `unique_users`, `status_breakdown` and `daily_timeline`. The old fields `completions`, `abandons`, `errors` and `completion_rate` were never returned.
- `flows.collectedData()` is typed as the page the API returns: `data` is a list of answers, next to `pagination` and `filters`.
- `flows.addNode()`, `flows.updateNode()` and `flows.addEdge()` return the node or edge, as typed. They returned the API's `{ node }` or `{ edge }` answer, so `result.id` was `undefined`. An answer without `node` or `edge` is returned as is. **Breaking** for code that read `.node` or `.edge` from the result.
- `flows.create()`, `flows.update()`, `flows.activate()` and `flows.deactivate()` return the flow, as typed. They returned the API's `{ flow }` or `{ success, flow }` answer, so `result.id` was `undefined`. An answer without `flow` is returned as is; the whole `PATCH` answer, with `warnings`, is `sh.http.raw('PATCH /flows/{id}', ...)`. **Breaking** for code that read `.flow` from the result.
- `flows.delete()` returns the API's answer, `{ success, message, flow }` (`DeletedFlow`), with the flow it moved to trash (status `archived`). It returned nothing.
- `flows.addEdge()` works. It sent `source` and `target`, which the API refuses with HTTP 400; it now sends `source_id` and `target_id`, plus `label`, `condition` and `id` when given. `source` and `target` still work as deprecated names. A connection always leaves the source step's default output.
- `flows.addNode()` and `flows.updateNode()` return the step's database id as `id`, the id `updateNode()` and `addEdge()` take, as `flows.get()` already did. `addNode()` returned the id the step was created with, which no route accepts; that id is now in `temp_id`. **Breaking** for code that kept the created-with id from `addNode()`.

### Added

- `flows.collectedData(id, query)` takes the filters `page`, `limit`, `fieldType`, `searchTerm`, `validationStatus`, `dateFrom` and `dateTo`.
- `flows.generate()` takes `locale`, the language the AI writes in.
- `CreateFlowInput` has `seed_prompt` (the steps are built from it in the background) and `idempotency_key`.
- `FlowStatus` includes `paused`.
- `sh.http.requestText()` returns a body as text, for answers that are not JSON.

### Changed

- `flows.addNode()` takes `AddNodeInput`: `position` is required, as the API requires it, and `data` is optional; `name` and `id` can be sent too. **Breaking** for TypeScript code that left out `position`; the API refused those calls.
- `flows.addEdge()`: `source_handle`, `target_handle`, `type` and `data` are deprecated and no longer sent, because the API never read them. Use `label` and `condition`.
- `FlowEdge` has `source_id`, `target_id`, `label` and `condition` (how `flows.get()` lists connections), and `source` and `target` are optional (they are on what `addEdge()` returns). `sourceHandle` and `targetHandle` are removed: the API never returned them. `FlowNode` has `_id`, `name` and `temp_id`. **Breaking** for TypeScript code that read `edge.source` as a `string`.
- `flows.updateNode()` is documented as what it does: the `data` you send replaces the step's whole `data`, its `name` included.
- The generated `Operations` types follow the API's corrected OpenAPI document, so a few typed paths used through `sh.http` changed. Contact list pages with `page` (not `offset`) and takes `status`, `tag`, `sort_by` and `sort_order`; contact create takes `display_name` (not `first_name` and `last_name`); `/live-chat/{sessionId}/notes` is a `POST` with `action` or `text`. Inbox, broadcast, sequence and live-chat operations are typed. **Breaking** for TypeScript code that used the old shapes, which the API never accepted.

## [0.4.0] - 2026-11-07

### Added

- `approvals` resource: `list` (posts waiting for your approval), `get`, `approve`, `requestChanges` and `undo`. `approve` returns the whole response, because `undo` (a `batch_id`, valid 30 seconds) sits next to `data`. Send `content_hash` from `list` or `get` so a post edited since is refused instead of approved.
- `comments` resource: `list`, `add` (team or client visibility, replies with `parent_id`), `resolve`, `inbox` and `markSeen`.
- `notifications` resource: `matrix`, `updateMatrix`, `muteClient` and `unmuteClient`.
- Generated types for these endpoints (`WaitingApproval`, `ApprovalView`, `PostComment`, `PostCommentThreads`, `CommentsInboxItem`, `NotificationMatrixPatch` and others).

## [0.3.0] - 2026-11-05

### Added

- Unpublished changes of a live flow. Edits to a published or paused flow wait as unpublished changes while people keep getting the live version.
  - `flows.pending(id)` previews what publishing them would change: steps added, removed and changed, and how many people are partway through a removed step.
  - `flows.publishChanges(id, { expectedRev })` publishes them with the same checks as turning a flow on, and returns the flow and an `undo` token.
  - `flows.discardChanges(id, { expectedRev? })` drops them; the live version is unchanged.
  - `flows.get(id, { version: 'pending' })` returns the unpublished version of the graph, with `pending` (its `rev`, or null when there are none) and `target`.
  - `flows.list()` items carry `hasPendingChanges`.
- Generated types: `FlowPendingChanges`, `FlowPendingPublished`, `FlowPendingDiscarded`, `FlowPendingSummary`, and the other fields the API added since 0.2.2 (for example `reconnect_to_publish` on connected accounts and PDF uploads for flow messages).

## [0.2.2] - 2026-10-26

### Changed

- Releases are published from GitHub Actions with npm provenance. No code changes.

## [0.2.1] - 2026-10-25

### Changed

- AI images cost 5 AI credits each instead of counting against a monthly allowance. `media.imageAllowance()` still returns `used` (images made this month); `limit` and `remaining` are `null` (no image limit), or `0` when the plan has no AI images.
- `media.generateImage()` fails with HTTP 402 `credits_exhausted` when there are too few credits (it was 429 `allowance_exhausted`), and with 403 `not_included` when the plan has no AI images. Images that could not be made are refunded.
- RSS feeds with `image: "ai"` use 5 AI credits per image; when credits run out, posts go without an image.

## [0.2.0] - 2026-10-20

### Added

- New resources: `media` (media library, uploads, AI images), `signatures`, `postingSlots` (with `findSlot`), `linkClicks`, `reviewLinks`, `plugs`, `calendar`, `clientInvites`, `rssFeeds` and `webhooks`.
- `posts.delete`, `posts.duplicate` and `analytics.contentInsights`.
- Request and response types generated from the OpenAPI spec (`src/generated.ts`), exported as the `Api` namespace.
- `verifyWebhookSignature` checks the `X-SociaHive-Signature` header of a webhook delivery.
- `SociaHiveError.retryAfter`: seconds from the `Retry-After` header on a 429.
- The transport is public as `sh.http` (`call`, `raw`, `request`).

### Changed

- `Platform` is now `KnownPlatform | (string & {})`, so new platforms type-check.
- The documented platform ids cover every public platform, including Telegram channels, Discord, Slack, Mastodon, Lemmy, Tumblr, Dev.to, Hashnode, WordPress, Listmonk, Dribbble, Twitch and Kick.
- `SociaHiveError.code` prefers the server's `code` field and falls back to `error`.

### Fixed

- `posts.bulk` now matches `POST /posts/bulk`: it takes `{ action, post_ids, ... }` (schedule, delete or update_status on up to 50 existing posts) and returns the counts. It used to send `{ posts: [...] }`, which the API refuses. **Breaking** for anyone calling the old signature; create posts with `posts.create` instead.
- `flows.list` requires `platform_user_id` and no longer accepts `limit` / `offset`, which the API refuses.

## [0.1.0] - 2026-05-20

First release on npm.

### Added

- `SociaHive` client with API key (`X-API-Key`) or OAuth bearer token auth, a configurable base URL, timeout and `fetch`.
- `accounts.list`.
- `posts`: `list`, `get`, `create`, `update`, `schedule`, `publish`, `cancel`, `bulk`.
- `flows`: `list`, `get`, `create`, `update`, `delete`, `activate`, `deactivate`, `addNode`, `updateNode`, `addEdge`, `stats`, `collectedData`, `generate`.
- `analytics`: `get`, `export`.
- `SociaHiveError` with `status`, `isAuthError` and `isRateLimited`.
- CommonJS and ES module builds with type declarations. Node 18 or later.

[0.1.0]: https://www.npmjs.com/package/@sociahive/sdk/v/0.1.0
[0.2.0]: https://www.npmjs.com/package/@sociahive/sdk/v/0.2.0
[0.3.0]: https://www.npmjs.com/package/@sociahive/sdk/v/0.3.0
[0.4.0]: https://www.npmjs.com/package/@sociahive/sdk/v/0.4.0
[0.5.0]: https://www.npmjs.com/package/@sociahive/sdk/v/0.5.0
