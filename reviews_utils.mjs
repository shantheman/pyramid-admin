// Store-review helpers for the Reviews tab, ported from Chimera TCG's
// admin/reviews_utils.mjs. Replies come only from the stores: "Replied" means
// replied on the store listing, the only reply other players can see. Apple
// holds a new reply for review (PENDING_PUBLISH); for the filters and count it
// already counts as answered.

export function hasDeveloperReply(row) {
  const text = row?.developer_reply_text;
  return typeof text === 'string' && text.trim().length > 0;
}

// An unrecognized mode returns everything: a filter that silently empties the
// table would read as "no reviews".
export function filterReviewsByReply(rows, mode) {
  const list = Array.isArray(rows) ? rows : [];
  if (mode === 'replied') return list.filter(hasDeveloperReply);
  if (mode === 'unreplied') return list.filter(row => !hasDeveloperReply(row));
  return list;
}

export const repliedCount = rows => (Array.isArray(rows) ? rows : []).filter(hasDeveloperReply).length;

// The pyramid-store-reviews function re-validates everything below.
export const REVIEW_REPLY_LIMITS = Object.freeze({google_play: 350, apple_app_store: 5970});
export const storeLabel = store => store === 'apple_app_store' ? 'App Store' : 'Google Play';
export const replyLength = text => [...String(text ?? '')].length;

export function replyProblem(store, text) {
  const limit = REVIEW_REPLY_LIMITS[store];
  if (!limit) return 'Unknown store';
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (!trimmed) return 'Write a reply first';
  const length = replyLength(trimmed);
  if (length > limit) return `${length}/${limit} characters: too long for ${storeLabel(store)}`;
  if (/[\u2012-\u2015]/.test(trimmed)) return 'Replace the em/en dash with a hyphen, comma or colon';
  return null;
}

export function baseLanguage(code) {
  if (typeof code !== 'string') return null;
  const base = code.trim().toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(base) && base !== 'und' ? base : null;
}

// Common English words that are not everyday words in other languages
// reviews arrive in. Short articles and loanwords such as "game" are left out
// on purpose: a wrong English guess hides the only translate route.
const ENGLISH_MARKERS = new Set([
  'the', 'and', 'this', 'that', 'with', 'for', 'you', 'your', 'very', 'really', 'love', 'great', 'good', 'best',
  'play', 'playing', 'played', 'have', 'are', 'they', 'its', 'it', "it's", "don't", "can't", "i'm", "i've",
  'would', 'could', 'should', 'not', 'just', 'like', 'amazing', 'awesome', 'addicting', 'addictive', 'please',
  'more', 'what', 'when', 'because', 'been', 'from', 'get', 'too', 'much', 'there', 'their', 'will', 'wish',
  'how', 'only', 'even', 'than', 'creatures', 'creature',
]);

// Plainly English: no letters outside A-Z and enough marker words (two, or
// one in four words or fewer). Apple sends no language, so this keeps every
// English App Store review from offering translation.
export function looksEnglish(text) {
  if (typeof text !== 'string') return false;
  if (/(?![A-Za-z])\p{L}/u.test(text)) return false;
  const words = text.toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
  const hits = words.filter(word => ENGLISH_MARKERS.has(word)).length;
  return hits >= 2 || (hits === 1 && words.length <= 4);
}

export const reviewLanguage = row => baseLanguage(row?.review_language_detected) ??
  baseLanguage(row?.reviewer_language) ?? (looksEnglish(row?.review_text) ? 'en' : null);
export const isEnglishReview = row => reviewLanguage(row) === 'en';
export const canOfferTranslation = row => !isEnglishReview(row) && !row?.review_translated_at;

// "pending": Apple holds it, or the dashboard sent it and the store has not
// returned it yet. "published": the store returns it. "none".
export function replyState(row) {
  if (row?.developer_reply_state === 'PENDING_PUBLISH') return 'pending';
  if (hasDeveloperReply(row)) return 'published';
  return row?.developer_reply_sent_at ? 'pending' : 'none';
}

// The store's reply text, with our English source beneath when it differs.
export function replyDisplay(row) {
  if (!hasDeveloperReply(row)) return {text: row?.developer_reply_text_en ?? '', english: null};
  const english = row.developer_reply_text_en;
  return {text: row.developer_reply_text,
    english: typeof english === 'string' && english.trim() && english !== row.developer_reply_text ? english : null};
}
