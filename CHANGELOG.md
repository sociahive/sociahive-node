# Changelog

All notable changes to `@sociahive/sdk` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
