// Owner-only public store reviews, ported from Chimera TCG's Reviews tab.
// Rows come from pyramid_admin_store_reviews; syncing, translation and public
// replies go through the pyramid-store-reviews function. Review text is
// untrusted, so every value is set with textContent.
import {
  canOfferTranslation, filterReviewsByReply, isEnglishReview, repliedCount, replyDisplay, replyLength,
  replyProblem, replyState, REVIEW_REPLY_LIMITS, reviewLanguage, storeLabel,
} from './reviews_utils.mjs';

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('data-') || key.startsWith('aria-') || key === 'role') node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.filter(child => child != null));
  return node;
}

export function reviewsAdmin(client, functionUrl, signedIn, ready, {selection, onChange} = {}) {
  const root = document.getElementById('view');
  root.replaceChildren(
    el('div', {class: 'metrics-toolbar'},
      el('label', {}, 'Stars ', el('select', {id: 'reviews-rating'},
        el('option', {value: '', text: 'All ratings'}),
        ...[5, 4, 3, 2, 1].map(n => el('option', {value: String(n), text: n === 1 ? '1 star' : `${n} stars`})))),
      el('label', {}, 'Store ', el('select', {id: 'reviews-store'},
        el('option', {value: '', text: 'All stores'}), el('option', {value: 'google_play', text: 'Google Play'}),
        el('option', {value: 'apple_app_store', text: 'Apple App Store'}))),
      el('label', {}, 'Reply ', el('select', {id: 'reviews-replied'},
        el('option', {value: '', text: 'All'}), el('option', {value: 'replied', text: 'Replied'}),
        el('option', {value: 'unreplied', text: 'No reply'}))),
      el('span', {id: 'reviews-count', class: 'reviews-muted'}),
      el('button', {id: 'reviews-refresh', text: 'Refresh'})),
    el('details', {class: 'reviews-help'}, el('summary', {text: 'About reviews and replies'}), el('p', {text: 'Written reviews from both stores. Replies are public and require confirmation. Non-English text can be translated; check the final wording before posting. Google Play does not expose star-only ratings through its Reviews API.'})),
    el('p', {id: 'reviews-sync', class: 'reviews-muted', role: 'status'}),
    el('p', {id: 'reviews-error', class: 'reviews-error', hidden: true}),
    el('div', {class: 'states-scroll'}, el('table', {id: 'reviews-table', class: 'reviews-table'},
      el('thead', {}, el('tr', {}, ...['Date', 'Store', 'Rating', 'Reviewer', 'Review', 'Language', 'Version'].map(text => el('th', {text})))),
      el('tbody', {id: 'reviews-rows'}))),
    el('p', {id: 'reviews-empty', class: 'reviews-muted', hidden: true, text: 'No written reviews match those filters.'}));
  const $ = id => root.querySelector('#' + id);
  const filterFields = {
    'reviews-store':'reviewStore', 'reviews-rating':'reviewRating', 'reviews-replied':'reviewReply',
  };
  for(const [id,key] of Object.entries(filterFields)){
    const value=selection?.[key];
    if(value&&value!=='all')$(id).value=value;
  }
  const changeFilter=(id,update)=>()=>{
    onChange?.({[filterFields[id]]:$(id).value||'all'});
    update();
  };
  let rows = [], generation = 0;
  const current = g => signedIn() && generation === g;
  const dateFormat = new Intl.DateTimeFormat('en-US', {dateStyle: 'medium', timeStyle: 'short'});
  const formatDate = value => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? dateFormat.format(d) : ''; };
  const showError = message => { $('reviews-error').textContent = message ?? ''; $('reviews-error').hidden = !message; };

  async function call(payload) {
    const {data: {session}} = await client.auth.getSession();
    if (!session?.access_token || !signedIn()) throw Error('Signed out. Sign in again.');
    const response = await fetch(functionUrl, {method: 'POST', headers: {authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json'}, body: JSON.stringify(payload)});
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(body.error || `Request failed (${response.status})`);
    return body;
  }

  function syncSummary(result) {
    const part = (label, s) => s?.error ? `${label}: ${s.error}` : s ? `${label}: ${s.fetched} fetched` : null;
    return [part('Google Play', result.google_play), part('App Store', result.apple_app_store)].filter(Boolean).join(' · ');
  }

  function render() {
    const mode = $('reviews-replied').value, shown = filterReviewsByReply(rows, mode);
    const body = $('reviews-rows');
    body.replaceChildren(...shown.map(row => {
      const rating = Math.max(1, Math.min(5, Number(row.star_rating) || 1));
      const copy = el('td', {class: 'review-copy'}, el('div', {class: 'review-text', text: row.review_text}));
      if (row.review_text_en) copy.append(el('div', {class: 'review-translation'}, el('span', {text: 'English'}), row.review_text_en));
      else if (canOfferTranslation(row)) copy.append(el('button', {type: 'button', class: 'review-action', 'data-review-action': 'translate', text: 'Translate to English'}));
      const state = replyState(row);
      if (state !== 'none') {
        const display = replyDisplay(row), when = formatDate(row.developer_reply_at ?? row.developer_reply_sent_at);
        const header = state === 'pending'
          ? `↩ Reply sent${when ? ` · ${when}` : ''} · waiting for ${storeLabel(row.store)} to publish`
          : `↩ Replied${when ? ` · ${when}` : ''}`;
        copy.append(el('div', {class: `review-reply${state === 'pending' ? ' review-reply-pending' : ''}`}, header,
          el('div', {class: 'review-reply-body', text: display.text}),
          display.english ? el('div', {class: 'review-translation'}, el('span', {text: 'In English'}), display.english) : null));
      }
      copy.append(el('button', {type: 'button', class: 'review-action', 'data-review-action': 'compose', text: state === 'none' ? 'Reply' : 'Edit reply'}),
        el('div', {class: 'review-composer', hidden: true}));
      const tr = el('tr', {'data-review-key': `${row.store}|${row.review_id}`},
        el('td', {class: 'review-date', text: formatDate(row.reviewed_at) || '—'}),
        el('td', {}, el('span', {class: `review-store review-store-${row.store}`, text: storeLabel(row.store)})),
        el('td', {}, el('span', {class: 'review-stars', 'aria-label': `${rating} out of 5 stars`, text: '★'.repeat(rating)},
          el('span', {text: '★'.repeat(5 - rating)}))),
        el('td', {class: 'reviewer', text: row.author_name?.trim() || 'Anonymous'}),
        copy,
        el('td', {text: (reviewLanguage(row) ?? '—').toUpperCase()}),
        el('td', {text: row.app_version_name ?? '—'}));
      return tr;
    }));
    const count = shown.length, noun = `written review${count === 1 ? '' : 's'}`;
    $('reviews-count').textContent = mode
      ? `${count} ${noun} (${mode === 'replied' ? 'replied' : 'no reply'})`
      : `${count} ${noun} · ${repliedCount(rows)} replied`;
    $('reviews-empty').hidden = count !== 0;
    $('reviews-table').hidden = count === 0;
  }

  async function read(g) {
    const rating = $('reviews-rating').value;
    const {data, error} = await client.rpc('pyramid_admin_store_reviews',
      {p_star_rating: rating ? Number(rating) : null, p_store: $('reviews-store').value || null, p_limit: 500});
    if (!current(g)) return;
    if (error) throw Error(`Couldn't load store reviews: ${error.message}`);
    rows = Array.isArray(data) ? data : [];
    render();
    ready?.();
  }

  // Refresh pulls both stores first, so a new review shows up at once; the
  // stored reviews still load if a store is unavailable.
  async function load({sync = false} = {}) {
    if (!signedIn()) return;
    const g = ++generation;
    showError(null);
    $('reviews-count').textContent = 'Loading…';
    try {
      if (sync) {
        $('reviews-sync').textContent = 'Checking the stores…';
        try {
          const result = await call({action: 'sync'});
          if (current(g)) $('reviews-sync').textContent = `Checked ${formatDate(result.synced_at)}. ${syncSummary(result)}`;
        } catch (error) { if (current(g)) $('reviews-sync').textContent = `Store check failed: ${error.message}`; }
      }
      await read(g);
    } catch (error) {
      if (current(g)) { showError(error.message); $('reviews-count').textContent = ''; }
    }
  }

  const rowFor = tr => rows.find(row => `${row.store}|${row.review_id}` === tr?.dataset.reviewKey) ?? null;
  const postText = (tr, row) => tr.querySelector(`[data-composer="${isEnglishReview(row) ? 'en' : 'final'}"]`)?.value ?? '';
  function updateComposer(tr) {
    const row = rowFor(tr), box = tr.querySelector('.review-composer');
    if (!row || !box || box.hidden) return;
    const count = box.querySelector('[data-composer="count"]'), limit = REVIEW_REPLY_LIMITS[row.store];
    const length = replyLength(postText(tr, row).trim());
    count.textContent = `${length}/${limit}`;
    count.classList.toggle('review-over-limit', length > limit);
  }
  const composerError = (tr, message) => {
    const node = tr.querySelector('[data-composer="error"]');
    if (node) { node.textContent = message ?? ''; node.hidden = !message; }
  };
  function openComposer(tr, row) {
    const box = tr.querySelector('.review-composer');
    if (!box.hidden) { box.hidden = true; return; }
    const english = isEnglishReview(row), language = reviewLanguage(row);
    box.replaceChildren(
      el('label', {class: 'review-composer-label'}, 'Your reply in English',
        el('textarea', {'data-composer': 'en', rows: 3, value: row.developer_reply_text_en ?? (english ? row.developer_reply_text ?? '' : '')})),
      ...(english ? [] : [
        el('div', {class: 'review-composer-row'}, el('button', {type: 'button', 'data-review-action': 'prepare',
          text: `Translate to ${language ? language.toUpperCase() : "the review's language"}`})),
        el('label', {class: 'review-composer-label'}, 'Text that will be posted ', el('span', {'data-composer': 'lang'}),
          el('textarea', {'data-composer': 'final', rows: 3, placeholder: 'Translate, then check and edit here',
            value: row.developer_reply_text ?? ''}))]),
      el('div', {class: 'review-composer-row'},
        el('span', {class: 'reviews-muted', 'data-composer': 'count'}),
        el('button', {type: 'button', 'data-review-action': 'send', text: `Post to ${storeLabel(row.store)}`}),
        el('button', {type: 'button', 'data-review-action': 'cancel', text: 'Cancel'})),
      el('p', {class: 'reviews-error', 'data-composer': 'error', hidden: true}));
    box.hidden = false;
    updateComposer(tr);
    box.querySelector('[data-composer="en"]').focus();
  }

  async function action(event) {
    const button = event.target.closest('[data-review-action]');
    if (!button) return;
    const tr = button.closest('tr[data-review-key]'), row = rowFor(tr);
    if (!row) return;
    const kind = button.dataset.reviewAction;
    if (kind === 'compose') return openComposer(tr, row);
    if (kind === 'cancel') { tr.querySelector('.review-composer').hidden = true; return; }
    const g = generation;
    const label = button.textContent;
    button.disabled = true;
    try {
      if (kind === 'translate') {
        button.textContent = 'Translating…';
        const result = await call({action: 'translate', store: row.store, review_id: row.review_id});
        if (!current(g)) return;
        Object.assign(row, {review_text_en: result.review_text_en ?? null,
          review_language_detected: result.language ?? row.review_language_detected, review_translated_at: new Date().toISOString()});
        render();
      } else if (kind === 'prepare') {
        composerError(tr, null);
        button.textContent = 'Translating…';
        const result = await call({action: 'prepare', store: row.store, review_id: row.review_id,
          reply_en: tr.querySelector('[data-composer="en"]').value});
        if (!current(g)) return;
        tr.querySelector('[data-composer="final"]').value = result.reply_text ?? '';
        if (result.language) tr.querySelector('[data-composer="lang"]').textContent = `(${result.language.toUpperCase()})`;
        updateComposer(tr);
      } else if (kind === 'send') {
        composerError(tr, null);
        const text = postText(tr, row), problem = replyProblem(row.store, text);
        if (problem) return composerError(tr, problem);
        if (!confirm(`Post this reply publicly on ${storeLabel(row.store)}?\n\n${text.trim()}`)) return;
        button.textContent = 'Posting…';
        const replyEn = tr.querySelector('[data-composer="en"]').value.trim();
        const result = await call({action: 'send', store: row.store, review_id: row.review_id, reply_text: text.trim(), reply_en: replyEn || null});
        if (!current(g)) return;
        Object.assign(row, {developer_reply_text: result.developer_reply_text, developer_reply_at: result.developer_reply_at,
          developer_reply_state: result.developer_reply_state ?? null, developer_reply_text_en: result.developer_reply_text_en,
          developer_reply_sent_at: result.developer_reply_sent_at});
        render();
        if (result.recorded === false) showError('The reply was posted, but saving it here failed. The next store check will show it.');
      }
    } catch (error) {
      if (!current(g)) return;
      if (kind === 'translate') showError(`Couldn't translate that review: ${error.message}`);
      else composerError(tr, error.message);
    } finally {
      if (button.isConnected) { button.disabled = false; button.textContent = label; }
    }
  }

  $('reviews-rows').addEventListener('click', action);
  $('reviews-rows').addEventListener('input', event => { const tr = event.target.closest('tr[data-review-key]'); if (tr) updateComposer(tr); });
  $('reviews-replied').onchange = changeFilter('reviews-replied',render);
  $('reviews-rating').onchange = changeFilter('reviews-rating',load);
  $('reviews-store').onchange = changeFilter('reviews-store',load);
  $('reviews-refresh').onclick = () => load({sync: true});
  return {load, clear() { generation++; rows = []; $('reviews-rows').replaceChildren(); showError(null); $('reviews-sync').textContent = ''; }};
}
