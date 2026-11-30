import { API_BASE } from "@/lib/api";
import { fetchJson, readJson, sendRequest, submitRequest, type SubmitMessages } from "@/lib/http";

/**
 * types and fetchers for the backend's /public-square endpoints (see
 * pi/docs/api.md). reads and votes throw an ApiError the page can ignore or
 * fall back from. createPost and createComment throw an ApiError whose message
 * is already fit to show under the form.
 */

const PUBLIC_SQUARE_URL = `${API_BASE}/public-square`;

const UNREACHABLE_MESSAGE = "couldn't reach the server — check your connection and try again";
const FALLBACK_FAILURE_MESSAGE = "something went wrong — try again in a moment";

/**
 * the messages for a submit that can be rate limited.
 *
 * @param {string} rateLimited - what to say on a 429, like "too many posts from your network".
 * @returns {SubmitMessages} the messages.
 */
const submitMessages = (rateLimited: string): SubmitMessages => ({
  unreachable: UNREACHABLE_MESSAGE,
  rateLimited,
  fallback: FALLBACK_FAILURE_MESSAGE,
});

/** how a list of posts or comments is ordered. */
export type PublicSquareSort = "top" | "new";

/** a post, as the backend sends it. */
export interface ApiPost {
  id: number;
  title: string;
  content: string;
  nickname: string | null;
  score: number;
  comment_count: number;
  created_at: string;
}

/** a comment on a post. */
export interface ApiComment {
  id: number;
  post_id: number;
  content: string;
  nickname: string | null;
  score: number;
  created_at: string;
}

/** what a vote leaves behind: the new score, and this voter's current vote (0 once they've taken it back). */
export interface VoteResult {
  score: number;
  your_vote: 1 | -1 | 0;
}

/** a vote's direction. */
export type VoteDirection = 1 | -1;

/** the fields of a new post. blank nickname means anonymous. */
export interface NewPost {
  title: string;
  content: string;
  nickname: string | null;
}

/** the fields of a new comment. blank nickname means anonymous. */
export interface NewComment {
  content: string;
  nickname: string | null;
}

/**
 * lists posts.
 *
 * @param {PublicSquareSort} sort - "top" or "new".
 * @returns {Promise<ApiPost[]>} the posts.
 */
export async function fetchPosts(sort: PublicSquareSort): Promise<ApiPost[]> {
  const data = await fetchJson<{ posts: ApiPost[] }>(`${PUBLIC_SQUARE_URL}/posts?sort=${sort}`, {}, "couldn't load the posts");
  return data.posts;
}

/**
 * gets one post.
 *
 * @param {string} postId - the post's id.
 * @returns {Promise<ApiPost>} the post.
 */
export const fetchPost = (postId: string): Promise<ApiPost> =>
  fetchJson(`${PUBLIC_SQUARE_URL}/posts/${postId}`, {}, `couldn't load post ${postId}`);

/**
 * lists a post's comments.
 *
 * @param {string} postId - the post's id.
 * @param {PublicSquareSort} sort - "top" or "new".
 * @returns {Promise<ApiComment[]>} the comments.
 */
export const fetchComments = (postId: string, sort: PublicSquareSort): Promise<ApiComment[]> =>
  fetchJson(`${PUBLIC_SQUARE_URL}/posts/${postId}/comments?sort=${sort}`, {}, `couldn't load the comments on post ${postId}`);

/**
 * posts json that an anonymous visitor submitted, with errors worded for them.
 *
 * @param {string} path - path under /public-square.
 * @param {unknown} body - what to send.
 * @param {string} rateLimited - what to say on a 429, like "too many posts from your network".
 * @returns {Promise<T>} the created item.
 * @throws {ApiError} with a message fit to show: the rate limit text, the backend's own reason, or a fallback.
 */
async function submitJson<T>(path: string, body: unknown, rateLimited: string): Promise<T> {
  const res = await submitRequest(
    `${PUBLIC_SQUARE_URL}${path}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    submitMessages(rateLimited)
  );
  return res.json();
}

/**
 * creates a post.
 *
 * @param {NewPost} post - the title, content and optional nickname.
 * @returns {Promise<ApiPost>} the stored post.
 * @throws {ApiError} with a message fit to show under the form.
 */
export const createPost = (post: NewPost): Promise<ApiPost> =>
  submitJson("/posts", post, "too many posts from your network — give it a bit and try again");

/**
 * adds a comment to a post.
 *
 * @param {string} postId - the post's id.
 * @param {NewComment} comment - the content and optional nickname.
 * @returns {Promise<ApiComment>} the stored comment.
 * @throws {ApiError} with a message fit to show under the form.
 */
export const createComment = (postId: string, comment: NewComment): Promise<ApiComment> =>
  submitJson(`/posts/${postId}/comments`, comment, "too many comments from your network — give it a bit and try again");

/**
 * votes on a post or a comment. voting the same way again takes the vote back.
 *
 * @param {string} path - "/posts/{id}/vote" or "/comments/{id}/vote", under /public-square.
 * @param {VoteDirection} direction - up or down.
 * @returns {Promise<VoteResult>} the new score and this voter's vote.
 */
async function castVote(path: string, direction: VoteDirection): Promise<VoteResult> {
  const res = await sendRequest(
    `${PUBLIC_SQUARE_URL}${path}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: direction }) },
    UNREACHABLE_MESSAGE
  );
  return readJson<VoteResult>(res, "couldn't cast that vote");
}

/**
 * votes on a post.
 *
 * @param {number | string} postId - the post's id.
 * @param {VoteDirection} direction - up or down.
 * @returns {Promise<VoteResult>} the new score and this voter's vote.
 */
export const votePost = (postId: number | string, direction: VoteDirection): Promise<VoteResult> =>
  castVote(`/posts/${postId}/vote`, direction);

/**
 * votes on a comment.
 *
 * @param {number} commentId - the comment's id.
 * @param {VoteDirection} direction - up or down.
 * @returns {Promise<VoteResult>} the new score and this voter's vote.
 */
export const voteComment = (commentId: number, direction: VoteDirection): Promise<VoteResult> =>
  castVote(`/comments/${commentId}/vote`, direction);
