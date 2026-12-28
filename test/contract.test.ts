/**
 * Contract test: every resource method sends the request the v1 spec
 * describes, against a mocked server, and returns the unwrapped `data`.
 *
 * The coverage check at the bottom fails when the spec gains a program
 * endpoint no SDK method calls.
 *
 * Run: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { SociaHive, SociaHiveError, type DeletedFlow } from '../src/index'

const ID = '507f1f77bcf86cd799439011'
const ID2 = '507f1f77bcf86cd799439012'

interface Seen {
  method: string
  path: string
  query: Record<string, string>
  body: unknown
  headers: Record<string, string>
}

/** `raw` answers with that text as-is (an event stream) instead of JSON. */
function mockClient(respond: (seen: Seen) => { status?: number; body?: unknown; raw?: string; headers?: Record<string, string> } = () => ({ body: { success: true, data: { ok: true } } })) {
  const calls: Seen[] = []
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    const seen: Seen = {
      method: init?.method ?? 'GET',
      path: url.pathname.replace(/^\/api\/v1/, ''),
      query: Object.fromEntries(url.searchParams.entries()),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body,
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
    }
    calls.push(seen)
    const out = respond(seen)
    const text = out.raw ?? (out.body === undefined ? '' : JSON.stringify(out.body))
    return new Response(text, { status: out.status ?? 200, headers: out.headers })
  }) as typeof fetch
  const sh = new SociaHive({ apiKey: 'sk_test', baseUrl: 'https://api.test/api/v1', fetch: fetchImpl })
  return { sh, calls }
}

/** [spec operation key, call, expected path, expected query?, expected body?] */
type Case = [string, (sh: SociaHive) => Promise<unknown>, string, Record<string, string>?, unknown?]

const CASES: Case[] = [
  ['GET /connected-accounts', (sh) => sh.accounts.list('instagram'), '/connected-accounts', { platform: 'instagram' }],
  ['GET /posts', (sh) => sh.posts.list({ status: 'scheduled' }), '/posts', { status: 'scheduled' }],
  ['POST /posts', (sh) => sh.posts.create({ text: 'hi', platforms: [{ platform: 'x-new', account_id: ID }], schedule_type: 'immediate' }), '/posts', {}, { platforms: [{ platform: 'x-new', account_id: ID }], schedule_type: 'immediate', content: { text: 'hi' } }],
  ['GET /posts/{id}', (sh) => sh.posts.get(ID), `/posts/${ID}`],
  ['PUT /posts/{id}', (sh) => sh.posts.update(ID, { text: 'new' }), `/posts/${ID}`, {}, { content: { text: 'new' } }],
  ['DELETE /posts/{id}', (sh) => sh.posts.delete(ID), `/posts/${ID}`],
  ['POST /posts/{id}/schedule', (sh) => sh.posts.schedule(ID, '2026-11-01T09:00:00Z'), `/posts/${ID}/schedule`, {}, { scheduled_at: '2026-11-01T09:00:00Z', timezone: 'UTC' }],
  ['POST /posts/{id}/publish', (sh) => sh.posts.publish(ID), `/posts/${ID}/publish`],
  ['POST /posts/{id}/cancel', (sh) => sh.posts.cancel(ID), `/posts/${ID}/cancel`],
  ['POST /posts/{id}/youtube-thumbnail', (sh) => sh.posts.setYouTubeThumbnail(ID, 'https://cdn.example.com/cover.jpg'), `/posts/${ID}/youtube-thumbnail`, {}, { thumbnail_url: 'https://cdn.example.com/cover.jpg' }],
  ['GET /youtube/videos', (sh) => sh.youtube.videos({ limit: 5 }), '/youtube/videos', { limit: '5' }],
  ['PATCH /youtube/videos/{id}', (sh) => sh.youtube.updateVideo('dQw4w9WgXcQ', { title: 'New title' }), '/youtube/videos/dQw4w9WgXcQ', {}, { title: 'New title' }],
  ['GET /youtube/playlists', (sh) => sh.youtube.playlists(ID), '/youtube/playlists', { account_id: ID }],
  ['POST /youtube/playlists/items', (sh) => sh.youtube.addToPlaylist({ video_id: 'dQw4w9WgXcQ', playlist_title: 'Tutorials' }), '/youtube/playlists/items', {}, { video_id: 'dQw4w9WgXcQ', playlist_title: 'Tutorials' }],
  ['GET /youtube/comments', (sh) => sh.youtube.comments({ status: 'held' }), '/youtube/comments', { status: 'held' }],
  ['POST /youtube/comments/moderate', (sh) => sh.youtube.moderateComments({ comment_ids: ['c1'], action: 'reject' }), '/youtube/comments/moderate', {}, { comment_ids: ['c1'], action: 'reject' }],
  ['POST /youtube/videos/{id}/captions', (sh) => sh.youtube.setCaptions('dQw4w9WgXcQ', { captions_url: 'https://a.co/t.srt', language: 'en' }), '/youtube/videos/dQw4w9WgXcQ/captions', {}, { captions_url: 'https://a.co/t.srt', language: 'en' }],
  ['GET /facebook/posts', (sh) => sh.facebook.posts({ limit: 5 }), '/facebook/posts', { limit: '5' }],
  ['PATCH /facebook/posts/{id}', (sh) => sh.facebook.updatePost('1_2', { text: 'New' }), '/facebook/posts/1_2', {}, { text: 'New' }],
  ['DELETE /facebook/posts/{id}', (sh) => sh.facebook.deletePost('1_2', ID), '/facebook/posts/1_2', { account_id: ID }],
  ['GET /facebook/posts/{id}/comments', (sh) => sh.facebook.comments('1_2', { limit: 5 }), '/facebook/posts/1_2/comments', { limit: '5' }],
  ['POST /facebook/comments/moderate', (sh) => sh.facebook.moderateComments({ comment_ids: ['2_3'], action: 'hide' }), '/facebook/comments/moderate', {}, { comment_ids: ['2_3'], action: 'hide' }],
  ['POST /facebook/comments/{id}/reply', (sh) => sh.facebook.replyToComment('2_3', { text: 'Thanks' }), '/facebook/comments/2_3/reply', {}, { text: 'Thanks' }],
  ['POST /posts/bulk', (sh) => sh.posts.bulk({ action: 'schedule', post_ids: [ID, ID2], scheduled_for: '2026-11-01T09:00:00Z' }), '/posts/bulk', {}, { action: 'schedule', post_ids: [ID, ID2], scheduled_for: '2026-11-01T09:00:00Z' }],
  ['POST /posts/{id}/duplicate', (sh) => sh.calendar.duplicate(ID), `/posts/${ID}/duplicate`],
  ['GET /calendar', (sh) => sh.calendar.month({ year: 2026, month: 11 }), '/calendar', { year: '2026', month: '11' }],
  ['GET /calendar-actions/posts/{id}/stats', (sh) => sh.calendar.stats(ID), `/calendar-actions/posts/${ID}/stats`],
  ['GET /analytics', (sh) => sh.analytics.get({ platform: 'instagram' }), '/analytics', { platform: 'instagram' }],
  ['GET /analytics/export', (sh) => sh.analytics.export({ type: 'posts' }), '/analytics/export', { type: 'posts' }],
  ['GET /analytics/content-insights', (sh) => sh.analytics.contentInsights({ weeks: 4 }), '/analytics/content-insights', { weeks: '4' }],
  ['GET /media-library', (sh) => sh.media.list({ kind: 'image', limit: 5 }), '/media-library', { kind: 'image', limit: '5' }],
  ['POST /uploads/from-url', (sh) => sh.media.uploadFromUrl('https://x.test/a.png'), '/uploads/from-url', {}, { url: 'https://x.test/a.png' }],
  ['POST /uploads/presign', (sh) => sh.media.presign({ filename: 'a.png', mime_type: 'image/png', size_bytes: 3 }), '/uploads/presign', {}, { filename: 'a.png', mime_type: 'image/png', size_bytes: 3 }],
  ['POST /uploads/verify', (sh) => sh.media.verify({ key: 'k', purpose: 'scheduler' }), '/uploads/verify', {}, { key: 'k', purpose: 'scheduler' }],
  ['POST /media/generate-image', (sh) => sh.media.generateImage({ prompt: 'a cat', aspect: 'square' }), '/media/generate-image', {}, { prompt: 'a cat', aspect: 'square' }],
  ['GET /media/generate-image', (sh) => sh.media.imageAllowance(), '/media/generate-image'],
  ['GET /signatures', (sh) => sh.signatures.list(), '/signatures'],
  ['POST /signatures', (sh) => sh.signatures.create({ name: 'Sign', text: '-- us' }), '/signatures', {}, { name: 'Sign', text: '-- us' }],
  ['PATCH /signatures/{id}', (sh) => sh.signatures.update(ID, { is_default: true }), `/signatures/${ID}`, {}, { is_default: true }],
  ['DELETE /signatures/{id}', (sh) => sh.signatures.delete(ID), `/signatures/${ID}`],
  ['GET /posting-slots', (sh) => sh.postingSlots.list({ accountIds: [ID, ID2] }), '/posting-slots', { account_ids: `${ID},${ID2}` }],
  ['POST /posting-slots', (sh) => sh.postingSlots.create({ account_ids: [ID], weekday: 1, time: '09:00', timezone: 'UTC' }), '/posting-slots', {}, { account_ids: [ID], weekday: 1, time: '09:00', timezone: 'UTC' }],
  ['PATCH /posting-slots/{id}', (sh) => sh.postingSlots.update(ID, { weekday: 2 }), `/posting-slots/${ID}`, {}, { weekday: 2 }],
  ['DELETE /posting-slots/{id}', (sh) => sh.postingSlots.delete(ID), `/posting-slots/${ID}`],
  ['GET /posting-slots/occurrences', (sh) => sh.postingSlots.occurrences({ from: '2026-11-01', to: '2026-11-07' }), '/posting-slots/occurrences', { from: '2026-11-01', to: '2026-11-07' }],
  ['GET /find-slot', (sh) => sh.postingSlots.findSlot({ accountIds: [ID], after: '2026-11-01T00:00:00Z' }), '/find-slot', { account_ids: ID, after: '2026-11-01T00:00:00Z' }],
  ['GET /posts/{id}/link-clicks', (sh) => sh.linkClicks.get(ID), `/posts/${ID}/link-clicks`],
  ['GET /posts/{id}/review-links', (sh) => sh.reviewLinks.list(ID), `/posts/${ID}/review-links`],
  ['POST /posts/{id}/review-links', (sh) => sh.reviewLinks.create(ID, { reviewer_name: 'Ana' }), `/posts/${ID}/review-links`, {}, { reviewer_name: 'Ana' }],
  ['DELETE /posts/{id}/review-links', (sh) => sh.reviewLinks.revoke(ID, ID2), `/posts/${ID}/review-links`, { link_id: ID2 }],
  ['GET /posts/{id}/plugs', (sh) => sh.plugs.list(ID), `/posts/${ID}/plugs`],
  ['POST /posts/{id}/plugs', (sh) => sh.plugs.arm(ID, { account_id: ID2, trigger: { metric: 'likes', threshold: 100 }, action: { kind: 'repost' } }), `/posts/${ID}/plugs`, {}, { account_id: ID2, trigger: { metric: 'likes', threshold: 100 }, action: { kind: 'repost' } }],
  ['DELETE /posts/{id}/plugs', (sh) => sh.plugs.delete(ID, ID2), `/posts/${ID}/plugs`, { plug_id: ID2 }],
  ['GET /client-invites', (sh) => sh.clientInvites.list({ group_id: ID }), '/client-invites', { group_id: ID }],
  ['POST /client-invites', (sh) => sh.clientInvites.create({ group_id: ID, max_accounts: 2 }), '/client-invites', {}, { group_id: ID, max_accounts: 2 }],
  ['DELETE /client-invites', (sh) => sh.clientInvites.revoke(ID2), '/client-invites', { invite_id: ID2 }],
  ['GET /rss-feeds', (sh) => sh.rssFeeds.list(), '/rss-feeds'],
  ['POST /rss-feeds', (sh) => sh.rssFeeds.create({ url: 'https://blog.test/feed', mode: 'ai_draft' }), '/rss-feeds', {}, { url: 'https://blog.test/feed', mode: 'ai_draft' }],
  ['PATCH /rss-feeds/{id}', (sh) => sh.rssFeeds.update(ID, { daily_cap: 2 }), `/rss-feeds/${ID}`, {}, { daily_cap: 2 }],
  ['POST /rss-feeds/{id}/pause', (sh) => sh.rssFeeds.pause(ID, false), `/rss-feeds/${ID}/pause`, {}, { paused: false }],
  ['GET /flows/{id}/pending', (sh) => sh.flows.pending(ID), `/flows/${ID}/pending`],
  ['POST /flows/{id}/pending/publish', (sh) => sh.flows.publishChanges(ID, { expectedRev: 'f1:3' }), `/flows/${ID}/pending/publish`, {}, { expectedRev: 'f1:3' }],
  ['POST /flows/{id}/pending/discard', (sh) => sh.flows.discardChanges(ID, { expectedRev: 'f1:3' }), `/flows/${ID}/pending/discard`, {}, { expectedRev: 'f1:3' }],
  ['GET /webhooks', (sh) => sh.webhooks.list(), '/webhooks'],
  ['POST /webhooks', (sh) => sh.webhooks.create({ target_url: 'https://n8n.test/hook', events: ['post.published'], integration_type: 'n8n' }), '/webhooks', {}, { target_url: 'https://n8n.test/hook', events: ['post.published'], integration_type: 'n8n' }],
  ['PATCH /webhooks/{id}', (sh) => sh.webhooks.update(ID, { active: false }), `/webhooks/${ID}`, {}, { active: false }],
  ['DELETE /webhooks/{id}', (sh) => sh.webhooks.delete(ID), `/webhooks/${ID}`],
  ['GET /approvals', (sh) => sh.approvals.list({ scope: 'assigned', limit: 20 }), '/approvals', { scope: 'assigned', limit: '20' }],
  ['GET /approvals/{postId}', (sh) => sh.approvals.get(ID), `/approvals/${ID}`],
  ['POST /approvals/{postId}/decision', (sh) => sh.approvals.approve(ID, { content_hash: 'h1' }), `/approvals/${ID}/decision`, {}, { decision: 'approved', content_hash: 'h1' }],
  ['POST /approvals/{postId}/request-changes', (sh) => sh.approvals.requestChanges(ID, { comment: 'Shorter caption' }), `/approvals/${ID}/request-changes`, {}, { comment: 'Shorter caption' }],
  ['POST /approvals/undo', (sh) => sh.approvals.undo(ID2), '/approvals/undo', {}, { batch_id: ID2 }],
  ['GET /comments/{postId}', (sh) => sh.comments.list(ID), `/comments/${ID}`],
  ['POST /comments/{postId}', (sh) => sh.comments.add(ID, { body: 'Looks good', visibility: 'client' }), `/comments/${ID}`, {}, { body: 'Looks good', visibility: 'client' }],
  ['POST /comments/{postId}/{commentId}/resolve', (sh) => sh.comments.resolve(ID, ID2), `/comments/${ID}/${ID2}/resolve`],
  ['GET /comments/inbox', (sh) => sh.comments.inbox({ limit: 10 }), '/comments/inbox', { limit: '10' }],
  ['POST /comments/inbox/seen', (sh) => sh.comments.markSeen(ID), '/comments/inbox/seen', {}, { post_id: ID }],
  ['GET /me/notification-matrix', (sh) => sh.notifications.matrix(), '/me/notification-matrix'],
  ['PATCH /me/notification-matrix', (sh) => sh.notifications.updateMatrix({ badge_scope: 'assigned' }), '/me/notification-matrix', {}, { badge_scope: 'assigned' }],
  ['POST /me/notification-matrix/mutes', (sh) => sh.notifications.muteClient(ID), '/me/notification-matrix/mutes', {}, { group_id: ID }],
  ['DELETE /me/notification-matrix/mutes', (sh) => sh.notifications.unmuteClient(ID), '/me/notification-matrix/mutes', { group_id: ID }],
]

describe('contract: each resource method sends the spec request', () => {
  for (const [key, invoke, path, query, body] of CASES) {
    it(key, async () => {
      const { sh, calls } = mockClient((seen) =>
        seen.path === '/uploads/presign'
          ? { body: { key: 'k', upload_url: 'https://r2.test/put', public_url: 'https://cdn.test/k', expires_at: 'x' } }
          : { body: { success: true, data: { ok: true } } },
      )
      await invoke(sh)
      assert.equal(calls.length, 1)
      const [method] = key.split(' ')
      assert.equal(calls[0]!.method, method)
      assert.equal(calls[0]!.path, path)
      assert.deepEqual(calls[0]!.query, query ?? {})
      if (body !== undefined) assert.deepEqual(calls[0]!.body, body)
      assert.equal(calls[0]!.headers['X-API-Key'], 'sk_test')
    })
  }
})

describe('flows', () => {
  it('flows.list sends only platform_user_id and normalizes `flows` to `data`', async () => {
    const { sh, calls } = mockClient(() => ({ body: { flows: [{ _id: ID, name: 'Price DM' }] } }))
    const out = await sh.flows.list({ platform_user_id: '17841400000000000' })
    assert.equal(calls[0]!.path, '/flows')
    assert.deepEqual(calls[0]!.query, { platform_user_id: '17841400000000000' })
    assert.equal(out.data[0]!.id, ID)
  })

  it('flows.stats returns the stats body as the API sends it', async () => {
    const stats = {
      total_triggers: 12,
      total_button_clicks: 3,
      unique_users: 9,
      status_breakdown: { active: 1, completed: 8, error: 0, abandoned: 2, waiting: 1 },
      daily_timeline: [{ date: '2027-01-04', triggers: 12 }],
    }
    const { sh } = mockClient(() => ({ body: stats }))
    const out = await sh.flows.stats(ID)
    assert.equal(out.status_breakdown.completed, 8)
    assert.deepEqual(out, stats)
  })

  it('flows.collectedData sends the filters and returns the whole page', async () => {
    const page = {
      success: true,
      data: [{ _id: ID2, fieldType: 'email', fieldValue: 'ana@example.com', validationStatus: 'valid' }],
      pagination: { page: 2, limit: 20, total: 21, pages: 2 },
      filters: { fieldType: 'email' },
    }
    const { sh, calls } = mockClient(() => ({ body: page }))
    const out = await sh.flows.collectedData(ID, { page: 2, limit: 20, fieldType: 'email', validationStatus: 'valid' })
    assert.equal(calls[0]!.path, `/flows/${ID}/collected-data`)
    assert.deepEqual(calls[0]!.query, { page: '2', limit: '20', fieldType: 'email', validationStatus: 'valid' })
    assert.equal(out.pagination.pages, 2)
    assert.equal(out.data.length, 1)
  })

  // The node and edge routes answer `{ node }` / `{ edge }` and find steps by
  // their database id (`_id`). POST /flows/{id}/edges reads `source_id` and
  // `target_id`; POST /flows/{id}/nodes requires `position`.
  it('flows.addNode sends type and position and returns the step with its database id as `id`', async () => {
    const node = { _id: ID2, id: 'node_1', type: 'message', position: { x: 0, y: 0 }, data: { name: 'Message Node', text: 'Hi' } }
    const { sh, calls } = mockClient(() => ({ body: { node } }))
    const out = await sh.flows.addNode(ID, { type: 'message', data: { text: 'Hi' }, position: { x: 0, y: 0 } })
    assert.equal(calls[0]!.method, 'POST')
    assert.equal(calls[0]!.path, `/flows/${ID}/nodes`)
    assert.deepEqual(calls[0]!.body, { type: 'message', data: { text: 'Hi' }, position: { x: 0, y: 0 } })
    assert.deepEqual(out, { ...node, id: ID2, temp_id: 'node_1' })
    assert.equal('node' in out, false)
  })

  it('flows.addNode sends name and id when given, and data is optional', async () => {
    const { sh, calls } = mockClient(() => ({ body: { node: { _id: ID2, id: 'welcome', type: 'message', position: { x: 1, y: 2 }, data: { name: 'Welcome' } } } }))
    const out = await sh.flows.addNode(ID, { type: 'message', position: { x: 1, y: 2 }, name: 'Welcome', id: 'welcome' })
    assert.deepEqual(calls[0]!.body, { type: 'message', position: { x: 1, y: 2 }, name: 'Welcome', id: 'welcome' })
    assert.equal(out.id, ID2)
    assert.equal(out.temp_id, 'welcome')
  })

  it('flows.addNode accepts a bare step without the `node` wrapper', async () => {
    const node = { _id: ID2, id: 'node_1', type: 'message', data: { text: 'Hi' } }
    const { sh } = mockClient(() => ({ body: node }))
    assert.deepEqual(await sh.flows.addNode(ID, { type: 'message', position: { x: 0, y: 0 } }), { ...node, id: ID2, temp_id: 'node_1' })
  })

  it('flows.updateNode sends { data } to the step id and returns the stored step with `id` = `_id`', async () => {
    const node = { _id: ID2, temp_id: 'node_1', type: 'message', data: { text: 'Bye' } }
    const { sh, calls } = mockClient(() => ({ body: { node, updatedAt: '2026-12-11T10:00:00.000Z' } }))
    const out = await sh.flows.updateNode(ID, ID2, { text: 'Bye' })
    assert.equal(calls[0]!.method, 'PUT')
    assert.equal(calls[0]!.path, `/flows/${ID}/nodes/${ID2}`)
    assert.deepEqual(calls[0]!.body, { data: { text: 'Bye' } })
    assert.deepEqual(out, { ...node, id: ID2 })
  })

  it('flows.updateNode returns `_id` as `id` when the stored step has another `id`', async () => {
    const { sh } = mockClient(() => ({ body: { node: { _id: ID2, id: 'node_1', type: 'message', data: {} } } }))
    const out = await sh.flows.updateNode(ID, ID2, {})
    assert.equal(out.id, ID2)
    assert.equal(out.temp_id, 'node_1')
  })

  it('flows.addEdge sends source_id and target_id and returns the edge, not the { edge } answer', async () => {
    const edge = { _id: 'edge_1', id: 'edge_1', source: ID, target: ID2, type: 'custom', data: { label: 'Yes', condition: { type: 'default' } } }
    const { sh, calls } = mockClient(() => ({ body: { edge } }))
    const out = await sh.flows.addEdge(ID, { source_id: ID, target_id: ID2, label: 'Yes' })
    assert.equal(calls[0]!.method, 'POST')
    assert.equal(calls[0]!.path, `/flows/${ID}/edges`)
    assert.deepEqual(calls[0]!.body, { source_id: ID, target_id: ID2, label: 'Yes' })
    assert.deepEqual(out, edge)
    assert.equal('edge' in out, false)
  })

  it('flows.addEdge sends condition and id when given', async () => {
    const { sh, calls } = mockClient(() => ({ body: { edge: { _id: 'e1', id: 'e1' } } }))
    await sh.flows.addEdge(ID, { source_id: ID, target_id: ID2, condition: { type: 'default' }, id: 'e1' })
    assert.deepEqual(calls[0]!.body, { source_id: ID, target_id: ID2, condition: { type: 'default' }, id: 'e1' })
  })

  it('flows.addEdge maps the deprecated source and target, and drops fields the API does not read', async () => {
    const edge = { _id: ID2, source: 'a', target: 'b', type: 'custom', data: { label: '' } }
    const { sh, calls } = mockClient(() => ({ body: { edge } }))
    const out = await sh.flows.addEdge(ID, { source: 'a', target: 'b', source_handle: 'btn_1', target_handle: 'in', type: 'custom', data: { x: 1 } })
    assert.deepEqual(calls[0]!.body, { source_id: 'a', target_id: 'b' })
    assert.equal(out.id, ID2)
    assert.equal(out.source, 'a')
  })

  it('flows.create returns the flow, not the { flow } answer', async () => {
    const { sh, calls } = mockClient(() => ({ body: { flow: { _id: ID, name: 'Price DM', status: 'draft' } } }))
    const out = await sh.flows.create({ name: 'Price DM', account_id: ID2, platform_user_id: '1784' })
    assert.equal(calls[0]!.method, 'POST')
    assert.equal(calls[0]!.path, '/flows')
    assert.equal(out.id, ID)
    assert.equal(out.name, 'Price DM')
  })

  it('flows.update, activate and deactivate return the flow, not the { success, flow } answer', async () => {
    const { sh, calls } = mockClient((seen) => ({
      body: { success: true, flow: { _id: ID, name: 'Price DM', status: (seen.body as { status?: string }).status ?? 'draft' } },
    }))
    const updated = await sh.flows.update(ID, { name: 'Price DM' })
    const on = await sh.flows.activate(ID)
    const off = await sh.flows.deactivate(ID)
    assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), Array(3).fill(`PATCH /flows/${ID}`))
    assert.deepEqual([updated.id, updated.name], [ID, 'Price DM'])
    assert.deepEqual([on.id, on.status], [ID, 'published'])
    assert.deepEqual([off.id, off.status], [ID, 'draft'])
  })

  it('flows.update returns an answer without `flow` as is', async () => {
    const flow = { id: ID, name: 'Price DM', status: 'draft' }
    const { sh } = mockClient(() => ({ body: flow }))
    assert.deepEqual(await sh.flows.update(ID, { name: 'Price DM' }), flow)
  })

  it('flows.delete returns the answer with the trashed flow', async () => {
    const { sh, calls } = mockClient(() => ({
      body: { success: true, message: 'Flow moved to trash', flow: { _id: ID, name: 'Price DM', status: 'archived' } },
    }))
    const out: DeletedFlow = await sh.flows.delete(ID)
    assert.equal(calls[0]!.method, 'DELETE')
    assert.equal(calls[0]!.path, `/flows/${ID}`)
    assert.equal(out.success, true)
    assert.equal(out.message, 'Flow moved to trash')
    assert.equal(out.flow.id, ID)
    assert.equal(out.flow.status, 'archived')
  })
})

/** One server-sent event per object, the way POST /flows/generate writes them. */
function sse(...events: Array<Record<string, unknown>>): string {
  return events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('')
}

describe('flows.generate', () => {
  const input = { prompt: 'Reply to "price" comments with the price list', account_id: ID, platform_user_id: '17841400000000000' }

  it('sends prompt and returns the saved flow from the stream', async () => {
    const { sh, calls } = mockClient(() => ({
      raw: sse(
        { type: 'progress', message: 'Reading your request' },
        { type: 'text', content: 'Here is a flow ' },
        { type: 'text', content: 'for price questions.' },
        { type: 'progress', message: 'Building your flow' },
        { type: 'flow', id: ID2, name: 'Price replies' },
        { type: 'done' },
      ),
      headers: { 'Content-Type': 'text/event-stream' },
    }))
    const out = await sh.flows.generate({ ...input, locale: 'en' })
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.method, 'POST')
    assert.equal(calls[0]!.path, '/flows/generate')
    assert.deepEqual(calls[0]!.body, { ...input, locale: 'en' })
    assert.deepEqual(out, { id: ID2, name: 'Price replies', text: 'Here is a flow for price questions.' })
  })

  it('sends the deprecated `description` as `prompt`', async () => {
    const { sh, calls } = mockClient(() => ({ raw: sse({ type: 'flow', id: ID2, name: 'Price replies' }, { type: 'done' }) }))
    const out = await sh.flows.generate({ description: 'Reply to price comments', account_id: ID, platform_user_id: '1784' })
    assert.deepEqual(calls[0]!.body, { prompt: 'Reply to price comments', account_id: ID, platform_user_id: '1784' })
    assert.equal(out.id, ID2)
  })

  it('reads events split by CRLF and data spread over several lines', async () => {
    const raw = 'data: {"type":"progress","message":"x"}\r\n\r\n: keep-alive\r\n\r\ndata: {"type":"flow",\r\ndata: "id":"' + ID2 + '","name":"Price replies"}\r\n\r\ndata: {"type":"done"}'
    const { sh } = mockClient(() => ({ raw }))
    assert.equal((await sh.flows.generate(input)).id, ID2)
  })

  it('throws the error event as a SociaHiveError', async () => {
    const { sh } = mockClient(() => ({
      raw: sse(
        { type: 'progress', message: 'Reading your request' },
        { type: 'error', message: 'AI credit limit reached. Upgrade your plan or add more credits.', code: 'CREDITS_EXHAUSTED' },
        { type: 'done' },
      ),
    }))
    await assert.rejects(sh.flows.generate(input), (err: unknown) => {
      assert.ok(err instanceof SociaHiveError)
      assert.equal(err.code, 'CREDITS_EXHAUSTED')
      assert.equal(err.message, 'AI credit limit reached. Upgrade your plan or add more credits.')
      assert.equal(err.status, 200)
      return true
    })
  })

  it('returns the flow when it was saved, even after an error event', async () => {
    const { sh } = mockClient(() => ({
      raw: sse({ type: 'error', message: 'Retrying', code: 'RETRY' }, { type: 'flow', id: ID2, name: 'Price replies' }, { type: 'done' }),
    }))
    assert.equal((await sh.flows.generate(input)).id, ID2)
  })

  it('throws no_flow with the AI text when the stream ends without a flow', async () => {
    const { sh } = mockClient(() => ({
      raw: sse({ type: 'text', content: 'Which post should this run on?' }, { type: 'done' }),
    }))
    await assert.rejects(sh.flows.generate(input), (err: unknown) => {
      assert.ok(err instanceof SociaHiveError)
      assert.equal(err.code, 'no_flow')
      assert.match(err.message, /Which post should this run on\?/)
      return true
    })
  })

  it('throws no_flow on an empty stream', async () => {
    const { sh } = mockClient(() => ({ raw: '' }))
    await assert.rejects(sh.flows.generate(input), (err: unknown) => err instanceof SociaHiveError && err.code === 'no_flow')
  })

  it('maps a non-2xx answer to SociaHiveError', async () => {
    const { sh } = mockClient(() => ({ status: 403, body: { error: 'feature_disabled' } }))
    await assert.rejects(sh.flows.generate(input), (err: unknown) => {
      assert.ok(err instanceof SociaHiveError)
      assert.equal(err.status, 403)
      assert.equal(err.code, 'feature_disabled')
      return true
    })
  })

  it('refuses a call without a prompt before sending', async () => {
    const { sh, calls } = mockClient()
    await assert.rejects(sh.flows.generate({ prompt: '  ', account_id: ID, platform_user_id: '1784' }), /prompt/)
    assert.equal(calls.length, 0)
  })
})

describe('accounts', () => {
  it('accounts.list returns the accounts and selected_account_id', async () => {
    const body = {
      data: [{ id: ID, platform: 'instagram', platform_user_id: '1784', username: 'shop', status: 'connected', reconnect_to_publish: true }],
      selected_account_id: ID,
    }
    const { sh } = mockClient(() => ({ body }))
    const out = await sh.accounts.list()
    assert.equal(out.selected_account_id, ID)
    assert.equal(out.data[0]!.username, 'shop')
    assert.equal(out.data[0]!.status, 'connected')
  })
})

describe('flows: unpublished changes', () => {
  const author = { kind: 'api', surface: 'api', userId: 'u1' }

  it('flows.list marks flows that have unpublished changes', async () => {
    const { sh } = mockClient(() => ({
      body: { flows: [{ _id: ID, status: 'published', pending_meta: { rev: 3 } }, { _id: ID2, status: 'published' }] },
    }))
    const out = await sh.flows.list({ platform_user_id: '17841400000000000' })
    assert.deepEqual(out.data.map((f) => f.hasPendingChanges), [true, false])
  })

  it('flows.get sends version=pending and returns the pending summary', async () => {
    const pending = { rev: 'f1:3', base_v: 2, updatedAt: '2026-11-05T10:00:00.000Z', by: author, liveChanged: false }
    const { sh, calls } = mockClient(() => ({
      body: { flow: { _id: ID, status: 'published' }, nodes: [{ _id: 'n1', type: 'message' }], edges: [], pending, target: 'pending' },
    }))
    const out = await sh.flows.get(ID, { version: 'pending' })
    assert.equal(calls[0]!.method, 'GET')
    assert.equal(calls[0]!.path, `/flows/${ID}`)
    assert.deepEqual(calls[0]!.query, { version: 'pending' })
    assert.equal(out.id, ID)
    assert.equal(out.nodes[0]!.id, 'n1')
    assert.deepEqual(out.pending, pending)
    assert.equal(out.target, 'pending')
  })

  it('flows.get without a version sends no query and adds no pending fields', async () => {
    const { sh, calls } = mockClient(() => ({ body: { flow: { _id: ID }, nodes: [], edges: [] } }))
    const out = await sh.flows.get(ID)
    assert.deepEqual(calls[0]!.query, {})
    assert.equal('pending' in out, false)
    assert.equal('target' in out, false)
  })

  it('flows.get keeps a null pending (no unpublished changes)', async () => {
    const { sh } = mockClient(() => ({ body: { flow: { _id: ID }, nodes: [], edges: [], pending: null, target: 'pending' } }))
    assert.equal((await sh.flows.get(ID, { version: 'pending' })).pending, null)
  })

  it('flows.pending returns the preview', async () => {
    const preview = {
      rev: 'f1:3', token: 'f1:3', baseV: 2, liveChanged: false,
      added: [{ id: 'n2', name: 'Send link', type: 'message' }], removed: [], changed: [],
      edgesChanged: true, triggerChanged: false, midFlowInRemovedSteps: 0,
      createdBy: author, createdAt: '2026-11-05T09:00:00.000Z', updatedAt: '2026-11-05T10:00:00.000Z',
    }
    const { sh } = mockClient(() => ({ body: preview }))
    assert.deepEqual(await sh.flows.pending(ID), preview)
  })

  it('flows.publishChanges returns the flow (with id) and the undo token', async () => {
    const { sh } = mockClient(() => ({ body: { flow: { _id: ID, status: 'published' }, undo: { token: 'u1', expiresAtMs: 1793000000000 } } }))
    const out = await sh.flows.publishChanges(ID, { expectedRev: 'f1:3' })
    assert.equal(out.flow.id, ID)
    assert.deepEqual(out.undo, { token: 'u1', expiresAtMs: 1793000000000 })
  })

  it('flows.publishChanges refuses a missing expectedRev before sending', async () => {
    const { sh, calls } = mockClient()
    await assert.rejects(sh.flows.publishChanges(ID, { expectedRev: '' }), /expectedRev/)
    assert.equal(calls.length, 0)
  })

  it('flows.publishChanges surfaces a failed check with its code', async () => {
    const { sh } = mockClient(() => ({ status: 409, body: { error: 'The unpublished changes changed', code: 'pending_changed' } }))
    await assert.rejects(sh.flows.publishChanges(ID, { expectedRev: 'f1:2' }), (err: unknown) =>
      err instanceof SociaHiveError && err.status === 409 && err.code === 'pending_changed')
  })

  it('flows.discardChanges without expectedRev sends an empty body', async () => {
    const { sh, calls } = mockClient(() => ({ body: { discarded: true, revisionId: ID2 } }))
    const out = await sh.flows.discardChanges(ID)
    assert.equal(calls[0]!.method, 'POST')
    assert.equal(calls[0]!.path, `/flows/${ID}/pending/discard`)
    assert.deepEqual(calls[0]!.body, {})
    assert.deepEqual(out, { discarded: true, revisionId: ID2 })
  })
})

describe('posts.bulk', () => {
  it('refuses an empty list or more than 50 ids before sending', async () => {
    const { sh, calls } = mockClient()
    await assert.rejects(sh.posts.bulk({ action: 'delete', post_ids: [] }), /1 to 50/)
    await assert.rejects(sh.posts.bulk({ action: 'delete', post_ids: Array.from({ length: 51 }, () => ID) }), /1 to 50/)
    assert.equal(calls.length, 0)
  })

  it('returns the counts', async () => {
    const result = { total: 2, succeeded: 2, failed: 0, errors: [] }
    const { sh } = mockClient(() => ({ body: { data: result } }))
    assert.deepEqual(await sh.posts.bulk({ action: 'delete', post_ids: [ID, ID2] }), result)
  })
})

describe('responses', () => {
  it('unwraps { success, data } envelopes, arrays included', async () => {
    const { sh } = mockClient(() => ({ body: { success: true, data: [{ id: ID }] } }))
    assert.deepEqual(await sh.postingSlots.list(), [{ id: ID }])
  })

  it('returns bodies without an envelope as-is (media library page)', async () => {
    const page = { items: [{ id: ID }], next_cursor: null }
    const { sh } = mockClient(() => ({ body: page }))
    assert.deepEqual(await sh.media.list(), page)
  })

  it('returns the next free slot', async () => {
    const slot = { at: '2026-11-02T09:00:00.000Z', slot_id: ID, timezone: 'UTC', reserved_until: 'x' }
    const { sh } = mockClient(() => ({ body: { success: true, data: slot } }))
    assert.deepEqual(await sh.postingSlots.findSlot({ accountIds: [ID] }), slot)
  })

  it('maps errors to SociaHiveError with the server code', async () => {
    const { sh } = mockClient(() => ({ status: 404, body: { error: 'No posting slots', code: 'no_slots' } }))
    await assert.rejects(sh.postingSlots.findSlot({ accountIds: [ID] }), (err: unknown) => {
      assert.ok(err instanceof SociaHiveError)
      assert.equal(err.status, 404)
      assert.equal(err.code, 'no_slots')
      assert.equal(err.message, 'No posting slots')
      return true
    })
  })

  it('reads Retry-After on a 429', async () => {
    const { sh } = mockClient(() => ({ status: 429, body: { error: 'rate_limited' }, headers: { 'Retry-After': '12' } }))
    await assert.rejects(sh.signatures.list(), (err: unknown) => {
      assert.ok(err instanceof SociaHiveError)
      assert.equal(err.isRateLimited, true)
      assert.equal(err.retryAfter, 12)
      return true
    })
  })

  it('leaves retryAfter undefined without the header', async () => {
    const { sh } = mockClient(() => ({ status: 429, body: { error: 'rate_limited' } }))
    await assert.rejects(sh.signatures.list(), (err: unknown) => err instanceof SociaHiveError && err.retryAfter === undefined)
  })

  it('keeps `error` as the code when the server sends no `code`', async () => {
    const { sh } = mockClient(() => ({ status: 403, body: { error: 'feature_disabled' } }))
    await assert.rejects(sh.signatures.list(), (err: unknown) => err instanceof SociaHiveError && err.code === 'feature_disabled')
  })

  it('upload() presigns, PUTs the bytes, then verifies into the media library', async () => {
    const { sh, calls } = mockClient((seen) => {
      if (seen.path === '/uploads/presign') {
        return { body: { key: 'uploads/u/1.png', upload_url: 'https://r2.test/put', required_headers: { 'x-amz-acl': 'private' }, public_url: 'https://cdn.test/1.png', expires_at: 'x' } }
      }
      if (seen.path === '/put') return { body: undefined }
      return { body: { verified: true, size_bytes: 3, asset_id: ID } }
    })
    const out = await sh.media.upload({ data: new Uint8Array([1, 2, 3]), filename: '1.png', mimeType: 'image/png' })
    assert.deepEqual(calls.map((c) => `${c.method} ${c.path}`), ['POST /uploads/presign', 'PUT /put', 'POST /uploads/verify'])
    assert.equal(calls[1]!.headers['x-amz-acl'], 'private')
    assert.equal(calls[1]!.headers['X-API-Key'], undefined, 'the API key never goes to the storage URL')
    assert.deepEqual(calls[2]!.body, { key: 'uploads/u/1.png', purpose: 'scheduler', filename: '1.png' })
    assert.equal(out.public_url, 'https://cdn.test/1.png')
    assert.equal(out.asset_id, ID)
  })

  it('upload() fails when the storage PUT fails', async () => {
    const { sh } = mockClient((seen) =>
      seen.path === '/uploads/presign'
        ? { body: { key: 'k', upload_url: 'https://r2.test/put', public_url: 'p', expires_at: 'x' } }
        : { status: 403, body: { error: 'denied' } },
    )
    await assert.rejects(
      sh.media.upload({ data: new Uint8Array([1]), filename: 'a.png', mimeType: 'image/png' }),
      (err: unknown) => err instanceof SociaHiveError && err.code === 'upload_failed',
    )
  })
})

describe('coverage', () => {
  it('every program operation in the spec has an SDK method', () => {
    const generated = readFileSync(join(__dirname, '../src/generated.ts'), 'utf8')
    const keys = Array.from(generated.matchAll(/^ {2}"((?:GET|POST|PUT|PATCH|DELETE) \/[^"]*)": \{/gm), (m) => m[1]!)
    const program = /^(GET|POST|PUT|PATCH|DELETE) \/(media-library|media\/|uploads\/|signatures|posting-slots|find-slot|client-invites|rss-feeds|calendar|webhooks|approvals|comments|me\/notification-matrix|connected-accounts$|analytics|posts(\/bulk|\/\{id\}(\/(schedule|publish|cancel|duplicate|link-clicks|review-links|plugs))?)?$|flows\/\{id\}\/pending)/
    const covered = new Set(CASES.map(([key]) => key))
    const missing = keys.filter((k) => program.test(k) && !covered.has(k))
    assert.deepEqual(missing, [])
    assert.ok(keys.length > 50, 'generated.ts lists the operations')
  })
})
