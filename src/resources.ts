/**
 * Scheduler resources typed from the generated OpenAPI types. Each method is a
 * thin call to one v1 operation; the request and response types come from
 * `generated.ts`, so a spec change shows up as a type change here.
 *
 * Several features roll out behind per-account flags: until a feature reaches
 * your account its endpoints answer 403 with code `feature_disabled`.
 */

import type * as Api from './generated'
import { SociaHiveError } from './errors'
import type { Transport } from './transport'
import type {
  CreateWebhookInput,
  UpdateWebhookInput,
  WebhookSubscription,
} from './types'

export function mediaResource(t: Transport) {
  return {
    /** Your media library, newest first. Page with `cursor` (`next_cursor` of the previous page). */
    list: (q: Api.QueryOf<'GET /media-library'> = {}): Promise<Api.MediaLibraryPage> =>
      t.call('GET /media-library', { query: q }),
    /** Copy a public image or video URL into SociaHive storage. */
    uploadFromUrl: (url: string): Promise<Api.UploadFromUrlResponse> =>
      t.call('POST /uploads/from-url', { body: { url } }),
    /** Step 1 of a direct upload: a presigned URL to PUT the file to. */
    presign: (input: Api.PresignUploadRequest): Promise<Api.PresignUploadResponse> =>
      t.call('POST /uploads/presign', { body: input }),
    /** Step 3 of a direct upload: confirm the file landed. `purpose: 'scheduler'` adds it to the media library. */
    verify: (input: Api.VerifyUploadRequest): Promise<Api.VerifyUploadResponse> =>
      t.call('POST /uploads/verify', { body: input }),
    /**
     * Upload bytes in one call: presign, PUT, verify. The file is added to the
     * media library. Returns the public URL to use in a post.
     */
    upload: async (input: {
      data: Blob | ArrayBuffer | Uint8Array
      filename: string
      mimeType: Api.PresignUploadRequest['mime_type']
    }): Promise<Api.VerifyUploadResponse & { public_url: string; key: string }> => {
      const bytes = input.data instanceof Blob ? new Uint8Array(await input.data.arrayBuffer()) : new Uint8Array(input.data)
      const presigned = await t.call('POST /uploads/presign', {
        body: { filename: input.filename, mime_type: input.mimeType, size_bytes: bytes.byteLength },
      })
      const put = await t.fetchImpl(presigned.upload_url, {
        method: 'PUT',
        headers: { 'Content-Type': input.mimeType, ...(presigned.required_headers ?? {}) },
        body: bytes,
      })
      if (!put.ok) {
        throw new SociaHiveError(`Upload failed with HTTP ${put.status}`, put.status, null, 'upload_failed')
      }
      const verified = await t.call('POST /uploads/verify', {
        body: { key: presigned.key, purpose: 'scheduler', filename: input.filename },
      })
      return { ...verified, key: presigned.key, public_url: verified.public_url ?? presigned.public_url }
    },
    /** Make up to 4 AI images from a description or a caption. They are added to the media library. */
    generateImage: (input: Api.GenerateImageRequest): Promise<Api.GenerateImageResponse> =>
      t.call('POST /media/generate-image', { body: input }),
    /** AI images made this month. Each image costs 5 AI credits. */
    imageAllowance: async (): Promise<Api.AiImageAllowance> =>
      (await t.call('GET /media/generate-image')).allowance,
  }
}

export function signaturesResource(t: Transport) {
  return {
    list: (): Promise<Api.SignatureList> => t.call('GET /signatures'),
    create: (input: Api.CreateSignatureRequest): Promise<Api.Signature> => t.call('POST /signatures', { body: input }),
    update: (id: string, patch: Api.UpdateSignatureRequest): Promise<Api.Signature> =>
      t.call('PATCH /signatures/{id}', { path: { id }, body: patch }),
    delete: (id: string): Promise<{ deleted: true }> => t.call('DELETE /signatures/{id}', { path: { id } }),
  }
}

export function postingSlotsResource(t: Transport) {
  return {
    list: (q: { accountIds?: string[] } = {}): Promise<Api.PostingSlot[]> =>
      t.call('GET /posting-slots', { query: { account_ids: q.accountIds } }),
    create: (input: Api.CreatePostingSlotRequest): Promise<Api.PostingSlot> =>
      t.call('POST /posting-slots', { body: input }),
    update: (id: string, patch: Api.UpdatePostingSlotRequest): Promise<Api.PostingSlot> =>
      t.call('PATCH /posting-slots/{id}', { path: { id }, body: patch }),
    delete: (id: string): Promise<{ deleted: true }> => t.call('DELETE /posting-slots/{id}', { path: { id } }),
    /** Slot instants between two dates. */
    occurrences: (q: { from: string; to: string; timezone?: string; accountIds?: string[] }): Promise<Api.SlotOccurrence[]> =>
      t.call('GET /posting-slots/occurrences', {
        query: { from: q.from, to: q.to, timezone: q.timezone, account_ids: q.accountIds },
      }),
    /**
     * The next free posting slot of these accounts (held for you for 10
     * minutes). Create the post with `scheduled_at` = `at` to keep it.
     */
    findSlot: (q: { accountIds: string[]; after?: string }): Promise<Api.FreeSlot> =>
      t.call('GET /find-slot', { query: { account_ids: q.accountIds, after: q.after } }),
  }
}

export function reviewLinksResource(t: Transport) {
  return {
    /** A post's review links and the client's decisions. URLs are not returned here. */
    list: (postId: string): Promise<Api.ReviewSummary> => t.call('GET /posts/{id}/review-links', { path: { id: postId } }),
    /** Make a link. The response carries the URL once; store it. */
    create: (postId: string, input: { reviewer_name?: string } = {}): Promise<Api.ReviewLink> =>
      t.call('POST /posts/{id}/review-links', { path: { id: postId }, body: input }),
    revoke: (postId: string, linkId: string): Promise<Api.ReviewLink> =>
      t.call('DELETE /posts/{id}/review-links', { path: { id: postId }, query: { link_id: linkId } }),
  }
}

export function plugsResource(t: Transport) {
  return {
    /** Plugs on a post, and the targets that can carry one. */
    list: (postId: string): Promise<Api.PostPlugs> => t.call('GET /posts/{id}/plugs', { path: { id: postId } }),
    /** Arm a plug: fires once when the metric reaches the threshold (repost or comment to a real audience). */
    arm: (postId: string, input: Api.ArmPlugRequest): Promise<Api.Plug> =>
      t.call('POST /posts/{id}/plugs', { path: { id: postId }, body: input }),
    delete: (postId: string, plugId: string): Promise<{ deleted: true }> =>
      t.call('DELETE /posts/{id}/plugs', { path: { id: postId }, query: { plug_id: plugId } }),
  }
}

export function linkClicksResource(t: Transport) {
  return {
    /** Every short link of a post with its total clicks and the last 30 days. */
    get: (postId: string): Promise<Api.LinkClicks> => t.call('GET /posts/{id}/link-clicks', { path: { id: postId } }),
  }
}

export function calendarResource(t: Transport) {
  return {
    /** Posts of one month, grouped by day. */
    month: (q: Api.QueryOf<'GET /calendar'> = {}): Promise<Api.DataOf<'GET /calendar'>> =>
      t.call('GET /calendar', { query: q }),
    /** Copy a post as a new draft (no schedule, no publish results). */
    duplicate: (postId: string): Promise<Api.Post> => t.call('POST /posts/{id}/duplicate', { path: { id: postId } }),
    /** The latest numbers each target of a post reported. */
    stats: (postId: string): Promise<Api.DataOf<'GET /calendar-actions/posts/{id}/stats'>> =>
      t.call('GET /calendar-actions/posts/{id}/stats', { path: { id: postId } }),
  }
}

export function clientInvitesResource(t: Transport) {
  return {
    list: (q: { group_id?: string } = {}): Promise<Api.ClientInvite[]> => t.call('GET /client-invites', { query: q }),
    /** Make an invite for an account group. The response carries the URL once. */
    create: (input: Api.BodyOf<'POST /client-invites'>): Promise<Api.ClientInvite> =>
      t.call('POST /client-invites', { body: input }),
    revoke: (inviteId: string): Promise<Api.ClientInvite> =>
      t.call('DELETE /client-invites', { query: { invite_id: inviteId } }),
  }
}

export function rssFeedsResource(t: Transport) {
  return {
    list: (): Promise<Api.RssFeed[]> => t.call('GET /rss-feeds'),
    create: (input: Api.CreateRssFeedRequest): Promise<Api.RssFeed> => t.call('POST /rss-feeds', { body: input }),
    update: (id: string, patch: Api.UpdateRssFeedRequest): Promise<Api.RssFeed> =>
      t.call('PATCH /rss-feeds/{id}', { path: { id }, body: patch }),
    pause: (id: string, paused = true): Promise<Api.RssFeed> =>
      t.call('POST /rss-feeds/{id}/pause', { path: { id }, body: { paused } }),
  }
}

/**
 * Outbound webhook subscriptions. The public spec types these loosely, so the
 * SDK carries its own types (`WebhookSubscription`).
 */
export function webhooksResource(t: Transport) {
  return {
    list: async (): Promise<WebhookSubscription[]> =>
      (await t.request<{ data: WebhookSubscription[] }>('GET', '/webhooks')).data,
    /** Subscribe an HTTPS URL. The response carries `signing_secret` once. */
    create: async (input: CreateWebhookInput): Promise<WebhookSubscription & { signing_secret: string }> =>
      (await t.request<{ data: WebhookSubscription & { signing_secret: string } }>('POST', '/webhooks', input)).data,
    update: async (id: string, patch: UpdateWebhookInput): Promise<WebhookSubscription> =>
      (await t.request<{ data: WebhookSubscription }>('PATCH', `/webhooks/${encodeURIComponent(id)}`, patch)).data,
    delete: async (id: string): Promise<void> => {
      await t.request('DELETE', `/webhooks/${encodeURIComponent(id)}`)
    },
  }
}

/**
 * Approval steps: posts waiting for you, and the decision on the current step.
 * An approved post goes out at its scheduled time.
 */
export function approvalsResource(t: Transport) {
  return {
    /** Posts waiting for your approval. Page with `cursor` (`next_cursor` of the previous page). */
    list: (q: Api.QueryOf<'GET /approvals'> = {}): Promise<Api.DataOf<'GET /approvals'>> =>
      t.call('GET /approvals', { query: q }),
    /** A post's approval steps and who decided what. */
    get: (postId: string): Promise<Api.ApprovalView> => t.call('GET /approvals/{postId}', { path: { postId } }),
    /**
     * Approve the current step. Send `content_hash` (from `list` or `get`) so a
     * post edited since is refused instead of approved. Returns the whole body:
     * `undo` (a `batch_id`, valid 30 seconds) sits next to `data` when Approve
     * can be undone.
     */
    approve: (
      postId: string,
      input: { comment?: string; content_hash?: string; step_index?: number } = {},
    ): Promise<Api.ResponseOf<'POST /approvals/{postId}/decision'>> =>
      t.raw('POST /approvals/{postId}/decision', { path: { postId }, body: { decision: 'approved', ...input } }),
    /** Send the post back with a note. */
    requestChanges: (
      postId: string,
      input: Api.BodyOf<'POST /approvals/{postId}/request-changes'>,
    ): Promise<Api.ApprovalView> =>
      t.call('POST /approvals/{postId}/request-changes', { path: { postId }, body: input }),
    /** Undo an Approve within 30 seconds, with the `batch_id` from its `undo`. */
    undo: (batchId: string): Promise<Api.DataOf<'POST /approvals/undo'>> =>
      t.call('POST /approvals/undo', { body: { batch_id: batchId } }),
  }
}

/** Comments on a post, for your team or visible to your client. */
export function commentsResource(t: Transport) {
  return {
    /** A post's comment threads. */
    list: (postId: string): Promise<Api.PostCommentThreads> =>
      t.call('GET /comments/{postId}', { path: { postId } }),
    /** Add a comment, or a reply with `parent_id`. `visibility: 'client'` shows it on the client's review page. */
    add: (postId: string, input: Api.BodyOf<'POST /comments/{postId}'>): Promise<Api.PostComment> =>
      t.call('POST /comments/{postId}', { path: { postId }, body: input }),
    /** Mark a thread resolved, by its first comment's id. */
    resolve: (postId: string, commentId: string): Promise<Api.DataOf<'POST /comments/{postId}/{commentId}/resolve'>> =>
      t.call('POST /comments/{postId}/{commentId}/resolve', { path: { postId, commentId } }),
    /** Open threads on posts you own, review or are mentioned in, across your workspaces. */
    inbox: (q: Api.QueryOf<'GET /comments/inbox'> = {}): Promise<Api.DataOf<'GET /comments/inbox'>> =>
      t.call('GET /comments/inbox', { query: q }),
    /** Mark a post's threads, or one thread, seen. */
    markSeen: (postId: string, threadId?: string): Promise<Api.DataOf<'POST /comments/inbox/seen'>> =>
      t.call('POST /comments/inbox/seen', { body: { post_id: postId, thread_id: threadId } }),
  }
}

/** Which notices reach you on which channel, and muted clients. */
export function notificationsResource(t: Transport) {
  return {
    matrix: (): Promise<Api.DataOf<'GET /me/notification-matrix'>> => t.call('GET /me/notification-matrix'),
    /** Change some cells; the rest stay as they are. */
    updateMatrix: (patch: Api.NotificationMatrixPatch): Promise<Api.DataOf<'PATCH /me/notification-matrix'>> =>
      t.call('PATCH /me/notification-matrix', { body: patch }),
    /** No notices about one client (an account group) until `until`, or until unmuted. */
    muteClient: (groupId: string, until?: string): Promise<Api.DataOf<'POST /me/notification-matrix/mutes'>> =>
      t.call('POST /me/notification-matrix/mutes', { body: { group_id: groupId, until } }),
    unmuteClient: (groupId: string): Promise<Api.DataOf<'DELETE /me/notification-matrix/mutes'>> =>
      t.call('DELETE /me/notification-matrix/mutes', { query: { group_id: groupId } }),
  }
}

/** Videos, playlists, comments and captions on a connected YouTube channel, whether or not SociaHive posted them. */
export function youtubeResource(t: Transport) {
  return {
    /** The channel's videos and Shorts, newest first. Pass `next_page_token` back as `page_token` for older ones. */
    videos: (q: Api.QueryOf<'GET /youtube/videos'> = {}): Promise<Api.DataOf<'GET /youtube/videos'>> =>
      t.call('GET /youtube/videos', { query: q }),
    /** Change the fields you send on a video; the rest stay as they are. Up to 30 edits a day. */
    updateVideo: (videoId: string, patch: Api.UpdateYouTubeVideoRequest): Promise<Api.YouTubeVideo> =>
      t.call('PATCH /youtube/videos/{id}', { path: { id: videoId }, body: patch }),
    playlists: (accountId?: string): Promise<Api.DataOf<'GET /youtube/playlists'>> =>
      t.call('GET /youtube/playlists', { query: { account_id: accountId } }),
    /** Add a video to a playlist, by `playlist_id` or `playlist_title`. A title no playlist has creates it. */
    addToPlaylist: (input: Api.AddToYouTubePlaylistRequest): Promise<Api.DataOf<'POST /youtube/playlists/items'>> =>
      t.call('POST /youtube/playlists/items', { body: input }),
    /** Comments on the channel or one video, newest first. `status: 'held'` returns the ones waiting for review. */
    comments: (q: Api.QueryOf<'GET /youtube/comments'> = {}): Promise<Api.DataOf<'GET /youtube/comments'>> =>
      t.call('GET /youtube/comments', { query: q }),
    /** Hold, publish, reject or delete up to 50 comments. A rejected comment cannot be published again. */
    moderateComments: (input: Api.BodyOf<'POST /youtube/comments/moderate'>): Promise<Api.DataOf<'POST /youtube/comments/moderate'>> =>
      t.call('POST /youtube/comments/moderate', { body: input }),
    /** Set a video's captions from an .srt or .vtt link. `replace: true` replaces the ones it has in that language. */
    setCaptions: (videoId: string, input: Api.BodyOf<'POST /youtube/videos/{id}/captions'>): Promise<Api.DataOf<'POST /youtube/videos/{id}/captions'>> =>
      t.call('POST /youtube/videos/{id}/captions', { path: { id: videoId }, body: input }),
  }
}

/** Posts on a connected Facebook Page, whether or not SociaHive published them, and their comments. */
export function facebookResource(t: Transport) {
  return {
    /** The Page's posts, newest first. Pass `next_page_token` back as `page_token` for older ones. */
    posts: (q: Api.QueryOf<'GET /facebook/posts'> = {}): Promise<Api.DataOf<'GET /facebook/posts'>> =>
      t.call('GET /facebook/posts', { query: q }),
    /** Edit a published post. Facebook only allows this for posts made through SociaHive. Up to 50 edits a day. */
    updatePost: (postId: string, patch: Api.UpdateFacebookPostRequest): Promise<Api.DataOf<'PATCH /facebook/posts/{id}'>> =>
      t.call('PATCH /facebook/posts/{id}', { path: { id: postId }, body: patch }),
    /** Delete a post from the Page. This cannot be undone. */
    deletePost: (postId: string, accountId?: string): Promise<Api.DataOf<'DELETE /facebook/posts/{id}'>> =>
      t.call('DELETE /facebook/posts/{id}', { path: { id: postId }, query: { account_id: accountId } }),
    /** Comments and replies on a post, newest first, hidden ones included. */
    comments: (postId: string, q: Api.QueryOf<'GET /facebook/posts/{id}/comments'> = {}): Promise<Api.DataOf<'GET /facebook/posts/{id}/comments'>> =>
      t.call('GET /facebook/posts/{id}/comments', { path: { id: postId }, query: q }),
    /** Hide, unhide or delete up to 25 comments. */
    moderateComments: (input: Api.ModerateFacebookCommentsRequest): Promise<Api.DataOf<'POST /facebook/comments/moderate'>> =>
      t.call('POST /facebook/comments/moderate', { body: input }),
    /** Post a public reply under a comment, as the Page. */
    replyToComment: (commentId: string, input: Api.ReplyToFacebookCommentRequest): Promise<Api.DataOf<'POST /facebook/comments/{id}/reply'>> =>
      t.call('POST /facebook/comments/{id}/reply', { path: { id: commentId }, body: input }),
  }
}
