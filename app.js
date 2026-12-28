// Each game and the profile column that holds its player ID. A new game also needs adding in the database (see games.sql).
const GAME_IDS = { 'eFootball': 'efootball_id', 'PUBG Mobile': 'pubg_id', 'EA SPORTS FC Mobile': 'fc_id',
  'Mobile Legends': 'mlbb_id', 'Free Fire': 'freefire_id', 'Call of Duty: Mobile': 'codm_id' };
// Each game has its own colour, so posts and tournaments can be told apart at a glance.
const GAME_COLORS = { 'eFootball': '#1b63d1', 'PUBG Mobile': '#9a6400', 'EA SPORTS FC Mobile': '#0d7a46',
  'Mobile Legends': '#6d44c9', 'Free Fire': '#c4431c', 'Call of Duty: Mobile': '#50606f' };
const gameColor = g => `style="--game:${GAME_COLORS[g] || 'var(--acc)'}"`;
const gameTag = g => `<span class="tag" ${gameColor(g)}>${esc(g)}</span>`;
const GAMES = Object.keys(GAME_IDS), ID_COLUMNS = Object.values(GAME_IDS).join(',');
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let call = null;  // the call in progress; calls.js does the rest
// calls.js is a separate file, which may still be loading.
const lookForCalls = async () => window.checkCalls?.();
let db, user, me, tab = 'find', game = 'All', postGame = GAMES[0], chat = null, channel, turn = 0, cup = null;

let recovering = location.hash.includes('type=recovery');
let unread = 0, newReels = 0;
let status = {};  // whether this player is an admin or suspended
let onlyFollowed = false;  // Find shows posts from followed players only
let viewing = null, seek = '', trail = [], searches = 0;  // player search and profiles
const badge = n => n ? `<span class="count">${n > 9 ? '9+' : n}</span>` : '';

// Throws on any database error so one handler can show it.
async function run(query) { const { data, error } = await query; if (error) throw error; return data; }
function errorText(message) {
  const missing = /^Add your (.+) ID under Me first$/.exec(message);
  if (missing) return t('Add your {game} ID under Me first', { game: missing[1] });
  if (/row-level security policy for table "messages"/.test(message)) return t('You cannot send messages in this chat.');
  return t(/Failed to fetch/.test(message) ? 'Failed to fetch' : message);
}
// The storage limits in limits.sql refuse an upload with a technical message, so it is reworded.
async function upload(bucket, path, body, options, full) {
  const { error } = await db.storage.from(bucket).upload(path, body, options);
  if (error) throw /row-level security/i.test(error.message) ? new Error(full) : error;
}
const oops = e => alert(errorText(e.message || 'Something went wrong. Check your connection.'));
// Opens the list of languages. Each is written in its own words, so it can be found by someone who cannot read the current one.
const langButton = () => `<button type="button" class="ghost" data-a="lang">🌍 ${LANGS[lang].name} ▾</button>`;
let shownBar = '';
const screen = (title, body, { bar = '', nav = true, action = '' } = {}) => {
  $('#top').innerHTML = `${chat || (cup && tab === 'events') || tab === 'search' || tab === 'player' || tab === 'board' || tab === 'settings' ? `<button class="ghost" data-a="back" aria-label="${t('Back')}">‹</button>` : ''}${chat && !chat.group ? face(chat.other, chat.photo, chat.name.slice(1), 42) : ''}<h1${chat && !chat.group ? ` role="button" tabindex="0" data-a="chatprofile" data-v="${esc(chat.other)}"` : ''}>${esc(title)}${chat ? '<small id="sub"></small>' : ''}</h1>${action}${nav && !chat ? `<button class="ghost bell" data-a="tab" data-v="alerts" aria-label="${t('Notifications')}">🔔${badge(unread)}</button>` : ''}`;
  $('#main').innerHTML = body;
  // Left alone when unchanged, so a new message does not interrupt typing or recording.
  if (bar !== shownBar) $('#bar').innerHTML = shownBar = bar;
  if (note && !note.preview && note.chat !== chat?.id) dropNote();
  $('#nav').innerHTML = nav ? [['find','🎮','Find'],['reels','🎬','Reels'],['events','🏆','Events'],['chats','💬','Chats'],['me','👤','Me']].map(([k,l,n]) => `<button data-a="tab" data-v="${k}" class="${tab===k || (tab === 'settings' && k === 'me') ? 'on' : ''}"><i>${l}</i>${t(n)}${k === 'reels' ? badge(newReels) : ''}</button>`).join('') : '';
  paintOnline();
};

// Installing. Android and computer browsers offer a one-tap prompt; elsewhere the steps are shown.
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
window.addEventListener('appinstalled', () => { installPrompt = null; hideInstall(); $('.install')?.remove(); });
const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const installButton = () => installed() ? '' : `<button type="button" class="ghost" data-a="install">📲 ${t('Install app')}</button>`;
// The card on Find can be put away. The button stays under Me.
function hideInstall() { try { localStorage.setItem('installLater', '1'); } catch {} }
function installCard() {
  try { if (localStorage.getItem('installLater')) return ''; } catch {}
  return installed() ? '' : `<div class="card install"><b>${t('Add GamersSpot to your home screen')}</b><p class="mut">${t('Open it like any other app.')}</p>${installButton()}<button type="button" class="link" data-a="notnow">${t('Not now')}</button></div>`;
}

// Password box with a button that shows or hides what is typed.
const EYE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>';
const passwordField = (placeholder, autocomplete) => `<div class="pass"><input name="password" type="password" placeholder="${t(placeholder)}" minlength="8" autocomplete="${autocomplete}" autocapitalize="none" spellcheck="false" required>
  <button type="button" data-a="eye" aria-label="${t('Show password')}" aria-pressed="false">${EYE}</button></div>`;

// False only for accounts that have never had a password, only Google.
const hasPassword = () => !user.app_metadata?.providers || user.app_metadata.providers.includes('email');

function authScreen() {
  screen('GamersSpot', `<div class="lobby"><h2>${t('Find players, form squads and chat.')}</h2><div class="tags">${GAMES.map(gameTag).join('')}</div></div>
    <form class="card auth" data-f="auth">
    <input name="email" type="email" placeholder="${t('Email')}" autocomplete="email" required>
    ${passwordField('Password (8 characters or more)', 'current-password')}
    <button class="btn" value="in">${t('Sign in')}</button><button class="ghost" value="up">${t('Create account')}</button><button type="button" class="ghost" data-a="google">${t('Continue with Google')}</button><button type="button" class="link" data-a="forgot">${t('Forgot password?')}</button>
    <label class="mut"><input type="checkbox" name="agree" style="width:auto" required> ${t('I am 18 or older and I accept the')} <a href="privacy.html">${t('privacy policy and rules')}</a>.</label>${installButton()}${langButton()}</form>`, { nav: false });
}
function profileFields(p = {}) {
  return `<input name="username" placeholder="${t('Username (a-z, 0-9, _)')}" pattern="[a-z0-9_]{3,20}" value="${esc(p.username)}" required>
    <textarea name="bio" maxlength="160" placeholder="${t('Bio')}">${esc(p.bio)}</textarea>
    <p class="mut">${t('Add an ID for each game you play.')}</p>
    ${GAMES.map(g => `<input name="${GAME_IDS[g]}" maxlength="40" placeholder="${t('{game} ID', { game: g })}" value="${esc(p[GAME_IDS[g]])}">`).join('')}
    <p class="mut">${t('Signed-in players can see your profile and game IDs.')}</p>`;
}

async function show() {
  const mine = ++turn;
  if (!user) return authScreen();
  if (recovering) {
    if (!$('[data-f=newpass]')) screen(t('New password'), `<form class="card" data-f="newpass"><p>${t('Choose a new password.')}</p>
      ${passwordField('New password (8 characters or more)', 'new-password')}
      <button class="btn">${t('Save password')}</button></form>`, { nav: false });
    return;
  }
  if (!me) return screen(t('Create your profile'), `<form class="card" data-f="profile">${profileFields()}<button class="btn">${t('Start')}</button>${langButton()}</form>`, { nav: false });
  if (status.banned) return screen(t('Account suspended'), `<div class="card"><p>${t('Your account has been suspended for breaking the community rules.')}</p>
    <p class="mut">${t('If you think this is a mistake, use the contact address in the privacy policy.')}</p>
    <a href="privacy.html">${t('Privacy policy and rules')}</a>${langButton()}<button class="ghost" data-a="signout">${t('Sign out')}</button></div>`, { nav: false });
  if (chat) return showChat(mine);
  if (tab === 'find') {
    let query = db.from('posts').select(`id,game,body,author,created_at,edited_at,profiles(username,avatar_path,${ID_COLUMNS})`);
    if (game !== 'All') query = query.eq('game', game);
    if (onlyFollowed) query = query.in('author', (await run(db.from('follows').select('followed').eq('follower', user.id))).map(f => f.followed));
    const posts = await run(query.order('created_at', { ascending: false }).limit(50));
    await loadStories();
    // If this part cannot load, the rest of the page still does.
    const { data: ready } = await db.rpc('ready_players');
    if (mine !== turn) return;
    // A live update redraws the screen, so keep what is being typed and where the reader is.
    const box = $('#main textarea[name=body]');
    const draft = box?.value || '', typing = !!box && document.activeElement === box;
    const start = box?.selectionStart, end = box?.selectionEnd, scroll = box ? $('#main').scrollTop : 0;
    const options = (list, selected) => list.map(g => `<option value="${g}" ${g === selected ? 'selected' : ''}>${g === 'All' ? t('All games') : g}</option>`).join('');
    screen('GamersSpot', storyRow() + installCard() + readyCard(ready) + `<div class="tools"><button class="ghost" data-a="search">🔍 ${t('Search players by username')}</button><select id="game" aria-label="${t('Show posts for')}">${options(['All', ...GAMES], game)}</select><select id="who" aria-label="${t('Whose posts')}"><option value="all">${t('Posts from everyone')}</option><option value="followed" ${onlyFollowed ? 'selected' : ''}>${t('Posts from players I follow')}</option></select></div>
      <form class="card" data-f="post"><select id="postgame" aria-label="${t('Game for your post')}">${options(GAMES, postGame)}</select><textarea name="body" maxlength="500" placeholder="${t('Looking for a teammate or rival?')}" required></textarea><button class="btn">${t('Post')}</button></form>` +
      (posts.map(p => `<article class="card played" ${gameColor(p.game)}><div class="who">${avatar(p.profiles.avatar_path, p.profiles.username, 40)}<span class="grow">${nameLink(p.author, p.profiles.username)}</span>${gameTag(p.game)}</div><p class="wrap">${esc(p.body)}</p>
        <p class="mut">${new Date(p.created_at).toLocaleString(locale())} · ${p.edited_at ? t('edited') + ' · ' : ''}${t('Game ID')}: ${esc(gameId(p.profiles, p.game) || t('not added'))}</p>
        <div class="row">${p.author === user.id
          ? `<button class="ghost" data-a="editpost" data-v="${p.id}">${t('Edit')}</button><button class="ghost" data-a="delpost" data-v="${p.id}">${t('Delete')}</button>`
          : `<button class="btn" data-a="invite" data-v="${p.author}" data-g="${esc(p.game)}">${t('Invite to play')}</button><button class="ghost" data-a="dm" data-v="${p.author}">${t('Message')}</button><button class="ghost" data-a="player" data-v="${p.author}" data-n="${esc(p.profiles.username)}">${t('Report or block')}</button>`}</div></article>`).join('')
        || `<p class="card mut">${t(onlyFollowed ? 'No posts from players you follow. Open a profile and tap Follow.' : 'No posts yet. Be the first.')}</p>`));
    const fresh = $('#main textarea[name=body]');
    fresh.value = draft;
    if (typing) { fresh.focus(); fresh.setSelectionRange(start, end); }
    $('#main').scrollTop = scroll;
  } else if (tab === 'search') {
    showSearch();
  } else if (tab === 'player') {
    await showPlayer(mine);
  } else if (tab === 'board') {
    await showBoard(mine);
  } else if (tab === 'reels') {
    await showReels(mine);
  } else if (tab === 'events') {
    await (cup ? showCup(mine) : showEvents(mine));
  } else if (tab === 'alerts') {
    await showAlerts(mine);
  } else if (tab === 'mod') {
    await showModeration(mine);
  } else if (tab === 'chats') {
    const chats = await run(db.from('chats').select('id,name,is_group,created_at,chat_members(user_id,profiles(username,avatar_path)),messages(body,created_at)')
      .order('created_at', { referencedTable: 'messages', ascending: false }).limit(1, { referencedTable: 'messages' }));
    const cleared = new Set((await run(db.from('chat_clears').select('chat_id'))).map(c => c.chat_id));
    if (mine !== turn) return;
    const latest = c => c.messages[0]?.created_at || c.created_at;
    const pinned = pins();
    chats.sort((a, b) => pinned.includes(b.id) - pinned.includes(a.id) || latest(b).localeCompare(latest(a)));
    screen(t('Chats'), `<form class="card" data-f="squad"><b>${t('New squad')}</b><input name="name" maxlength="40" placeholder="${t('Squad name')}" required>
      <input name="players" placeholder="${t('Usernames, separated by commas')}" autocapitalize="none" required><button class="btn">${t('Create squad')}</button></form>` +
      (chats.filter(c => c.messages.length || !cleared.has(c.id)).map(c => `<button class="item" data-a="open" data-v="${c.id}" data-g="${c.is_group}" data-n="${esc(title(c))}" data-o="${other(c)}" data-photo="${esc(photoOf(c))}">${c.is_group ? '' : face(other(c), photoOf(c), title(c).slice(1), 44)}<b>${pinned.includes(c.id) ? '📌 ' : ''}${esc(title(c))}</b>${c.is_group ? '' : dot(other(c))}<p class="mut">${esc(chatPreview(c.messages[0]?.body))}</p></button>`).join('')
        || `<p class="card mut">${t('No chats yet. Message someone from Find.')}</p>`));
  } else if (tab === 'settings') {
    await showSettings(mine);
  } else {
    screen(t('My profile'), `<div class="card mine">${me.avatar_path
      ? `<button type="button" class="bigphoto" data-a="viewphoto" data-v="${esc(me.avatar_path)}" aria-label="${t('See photo')}">${avatar(me.avatar_path, me.username, 112)}</button>`
      : avatar('', me.username, 112)}<label class="ghost pickphoto">📷 ${t(me.avatar_path ? 'Change photo' : 'Add photo')}<input id="avatarpick" type="file" accept="image/*" hidden></label>${me.avatar_path ? `<button type="button" class="link" data-a="nophoto">${t('Remove photo')}</button>` : ''}<button type="button" class="ghost" data-a="settings">⚙️ ${t('Settings')}</button></div><form class="card" data-f="profile">${profileFields(me)}<button class="btn">${t('Save')}</button></form>` +
      `<div class="card"><button class="btn" data-a="shareapp">📨 ${t('Invite friends')}</button><button class="ghost" data-a="profile" data-v="${user.id}">${t('View my profile')}</button><button class="ghost" data-a="shareprofile" data-v="${esc(me.username)}">${t('Share my profile')}</button><button class="ghost" data-a="feedback">💬 ${t('Send feedback')}</button></div>` +
      (status.admin ? `<div class="card"><button class="btn" data-a="tab" data-v="mod">${t('Moderation')}</button></div>` : ''));
  }
}
// One row of choices. The chosen one is marked.
const choices = (key, label, list) => `<b>${t(label)}</b><div class="choices" role="group" aria-label="${t(label)}">${Object.entries(list).map(([value, name]) =>
  `<button type="button" class="ghost" data-a="look" data-k="${key}" data-v="${value}" aria-pressed="${prefs[key] === value}">${key === 'colour' ? '<i></i>' : ''}${t(Array.isArray(name) ? name[0] : name)}</button>`).join('')}</div>`;

async function showSettings(mine) {
  const blocked = await run(db.from('blocks').select('blocked'));
  const names = blocked.length ? await run(db.from('profiles').select('id,username').in('id', blocked.map(b => b.blocked))) : [];
  const phone = await pushCard();
  if (mine !== turn) return;
  screen(t('Settings'), `<div class="card">${choices('size', 'Text size', SIZES)}${choices('font', 'Font', FONTS)}${choices('theme', 'Theme', THEMES)}${choices('colour', 'Colour', COLOURS)}<button type="button" class="link" data-a="resetlook">${t('Reset appearance')}</button></div>
    <div class="card"><label class="row"><input type="checkbox" id="saver" ${prefs.saver ? 'checked' : ''}> ${t('Data saver')}</label><p class="mut">${t('Videos play only when you tap them.')}</p></div>
    <div class="card">${langButton()}${installButton()}</div>` + phone +
    `<div class="card"><label class="row"><input type="checkbox" id="showonline" ${hidden() ? '' : 'checked'}> ${t('Show when I am online or typing')}</label><label class="row"><input type="checkbox" id="receipts" ${receiptsOn() ? 'checked' : ''}> ${t('Read receipts')}</label><p class="mut">${t('With this off, others do not see when you have read their messages, and you do not see when they have read yours.')}</p></div>` +
    (names.length ? `<div class="card"><b>${t('Blocked players')}</b>${names.map(n => `<div class="row"><span class="grow">@${esc(n.username)}</span><button class="ghost" data-a="unblock" data-v="${n.id}">${t('Unblock')}</button></div>`).join('')}</div>` : '') +
    `<div class="card"><a href="privacy.html">${t('Privacy policy and rules')}</a><button class="ghost" data-a="signout">${t('Sign out')}</button><button class="link" data-a="askdelete">${t('Delete my account')}</button></div>`);
}
const others = c => c.chat_members.filter(m => m.user_id !== user.id);
const title = c => c.is_group ? c.name : '@' + (others(c)[0]?.profiles.username || t('player'));
const other = c => c.is_group ? '' : others(c)[0]?.user_id || '';
const photoOf = c => c.is_group ? '' : others(c)[0]?.profiles.avatar_path || '';

// Photos in chat are private, so each one is opened with a link that expires. Links are reused
// while they last, so redrawing the chat does not download the photos again.
const PHOTO = '📷 Photo';
const links = new Map();
let picked = null;
async function signPhotos(paths) {
  const need = paths.filter(path => !(links.get(path)?.until > Date.now()));
  if (!need.length) return;
  const { data } = await db.storage.from('chat').createSignedUrls(need, 3600);
  for (const item of data || []) if (item.signedUrl) links.set(item.path, { url: item.signedUrl, until: Date.now() + 3000000 });
}
function chatPhoto(path) {
  if (!path) return '';
  const link = links.get(path);
  if (!link) return `<span class="mut">${t('📷 Photo no longer available')}<br></span>`;
  return `<button class="photo" data-a="photo" data-v="${esc(path)}"><img src="${esc(link.url)}" alt="${t('Photo')}"></button>`;
}
function voiceNote(path) {
  if (!path) return '';
  const link = links.get(path);
  if (!link) return `<span class="mut">${t('Voice note no longer available')}<br></span>`;
  return `<audio controls preload="metadata" data-path="${esc(path)}" src="${esc(link.url)}"></audio>`;
}

// Voice notes: hold the mic and release to send, slide left to cancel, or slide up to lock and let go.
const NOTE_SECONDS = 60;
let note = null;
// MP4 is tried first because every phone can play it.
const NOTE_TYPES = [['audio/mp4;codecs=mp4a.40.2', 'm4a'], ['audio/webm;codecs=opus', 'webm'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg']];
const clock = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const MIC = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const SEND = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 20l18-8L3 4v6l12 2-12 2z"/></svg>';

// hold is where the finger went down; without it (keyboard) the recording starts locked.
async function startNote(hold) {
  if (note || !chat) return;
  const type = window.MediaRecorder && navigator.mediaDevices?.getUserMedia && NOTE_TYPES.find(([mime]) => MediaRecorder.isTypeSupported(mime));
  if (!type) throw new Error('This browser cannot record audio.');
  $('.picker')?.remove();
  const current = note = { chat: chat.id, hold, locked: !hold, ext: type[1], mime: type[0].split(';')[0], parts: [] };
  drawRecorder();
  const asked = Date.now();
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { if (note === current) dropNote(); throw new Error('Allow the microphone to record a voice note.'); }
  // Released or cancelled while the phone was getting the microphone ready.
  if (note !== current) return stream.getTracks().forEach(track => track.stop());
  current.stream = stream;
  // A long wait means the permission question was showing, so the finger may be gone.
  if (current.hold && Date.now() - asked > 1500) { dropNote(); return showHint(); }
  const recorder = current.recorder = new MediaRecorder(stream, { mimeType: type[0], audioBitsPerSecond: 32000 });
  recorder.ondataavailable = e => current.parts.push(e.data);
  recorder.onstop = () => {
    stopMic(current);
    if (note !== current) return;  // cancelled
    current.blob = new Blob(current.parts, { type: current.mime });
    if (current.then === 'preview') return previewNote(current);
    note = null;
    // If sending fails, the recording is kept so it can be tried again.
    sendNote(current).catch(e => { oops(e); previewNote(current); });
  };
  recorder.start();
  current.started = Date.now();
  navigator.vibrate?.(30);
  current.timer = setInterval(() => {
    const seconds = Math.min(NOTE_SECONDS, Math.floor((Date.now() - current.started) / 1000));
    const elapsed = $('.recording .elapsed');
    if (elapsed) elapsed.textContent = clock(seconds);
    // At the limit nothing is sent until the player says so.
    if (seconds >= NOTE_SECONDS) finishNote('preview');
  }, 250);
}
function finishNote(then) {
  const current = note;
  if (!current || current.then) return;
  // A quick tap is not a voice note.
  if (!current.started || (then === 'send' && Date.now() - current.started < 800)) { dropNote(); return showHint(); }
  current.then = then;
  current.seconds = Math.max(1, Math.min(NOTE_SECONDS, Math.round((Date.now() - current.started) / 1000)));
  current.hold = null;
  current.recorder.stop();
  clearRecorder();
}
function dropNote() {
  const old = note;
  if (!old) return;
  note = null;
  if (old.recorder?.state === 'recording') old.recorder.stop();
  if (old.stream) stopMic(old);
  clearRecorder();
}
// Releases the microphone.
function stopMic(current) {
  clearInterval(current.timer);
  current.stream.getTracks().forEach(track => track.stop());
}
function clearRecorder() {
  $('.recording')?.remove();
  $('.mic')?.classList.remove('rec');
}
function drawRecorder() {
  const elapsed = $('.recording .elapsed')?.textContent || '0:00';
  $('.recording')?.remove();
  const box = document.createElement('div');
  box.className = note.locked ? 'recording locked' : 'recording';
  box.innerHTML = note.locked
    ? `<button type="button" class="ghost" data-rec="drop" aria-label="${t('Cancel')}">🗑️</button><span class="live">●</span><b class="elapsed">${elapsed}</b><span class="grow mut">${t('Recording…')}</span><button type="button" class="round" data-rec="send" aria-label="${t('Send')}">${SEND}</button>`
    : `<span class="live">●</span><b class="elapsed">${elapsed}</b><span class="grow mut">‹ ${t('Slide to cancel')}</span><span class="lockhint">🔒<br>▲</span>`;
  $('#bar').appendChild(box);
  $('.mic').classList.toggle('rec', !note.locked);
}
function lockNote() {
  note.locked = true;
  note.hold = null;
  drawRecorder();
}
function showHint() {
  if (!$('.composer')) return;
  $('.hint')?.remove();
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = t('Hold the mic to record, release to send.');
  $('#bar').appendChild(hint);
  setTimeout(() => hint.remove(), 2500);
}
function previewNote(current) {
  note = current;
  current.preview = true;
  openDialog(`<form data-f="voice"><b>${t('Send this voice note?')}</b><audio controls src="${URL.createObjectURL(current.blob)}"></audio>
    <button class="btn">${t('Send')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
}
async function sendNote(current) {
  const box = $('#text');
  if (box) box.placeholder = t('Sending…');
  try {
    const path = `${user.id}/${current.chat}/${Date.now()}.${current.ext}`;
    await upload('chat', path, current.blob, { contentType: current.mime }, 'The voice note could not be sent. The limit is 60 chat photos and voice notes a day.');
    const { error } = await db.from('messages').insert(withReply({ chat_id: current.chat, body: `🎤 ${clock(current.seconds)}`, voice_path: path }));
    if (!error) sentReply(current.chat);
    if (error) { await db.storage.from('chat').remove([path]); throw error; }
  } finally {
    if (box) box.placeholder = t('Message');
  }
  if (chat?.id === current.chat) await show();
}
document.addEventListener('pointerdown', e => {
  const mic = e.target.closest('.mic');
  if (!mic || e.button) return;
  e.preventDefault();  // keeps the keyboard as it is
  try { mic.setPointerCapture(e.pointerId); } catch {}
  startNote({ x: e.clientX, y: e.clientY, id: e.pointerId }).catch(oops);
});
document.addEventListener('pointermove', e => {
  if (note?.hold?.id !== e.pointerId) return;
  if ((e.clientX - note.hold.x) * (rtl() ? -1 : 1) < -90) dropNote();
  else if (e.clientY - note.hold.y < -70) lockNote();
});
document.addEventListener('pointerup', e => { if (note?.hold?.id === e.pointerId) finishNote('send'); });
// The phone took the touch away (a call, a gesture): keep the recording and let the player decide.
document.addEventListener('pointercancel', e => {
  if (note?.hold?.id !== e.pointerId) return;
  if (note.started) lockNote(); else dropNote();
});
document.addEventListener('contextmenu', e => { if (e.target.closest('.mic')) e.preventDefault(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-rec=drop]')) dropNote();
  else if (e.target.closest('[data-rec=send]')) finishNote('send');
  else if (e.detail === 0 && e.target.closest('.mic')) startNote(null).catch(oops);  // keyboard
});
async function deleteChatPhotos() {
  const bucket = db.storage.from('chat');
  for (const folder of await run(bucket.list(user.id, { limit: 1000 }))) {
    for (let round = 0; round < 50; round++) {
      const files = await run(bucket.list(`${user.id}/${folder.name}`, { limit: 100 }));
      if (!files.length) break;
      await run(bucket.remove(files.map(file => `${user.id}/${folder.name}/${file.name}`)));
    }
  }
}

// The file name is the upload time, so the photo is hidden once the story is 24 hours old.
function storyPhoto(path) {
  if (!path) return '';
  const uploaded = Number(path.split('/')[1]?.split('.')[0]);
  if (Date.now() - uploaded > 86400000) return `<span class="mut">${t('📷 Story photo expired')}<br></span>`;
  return `<img class="quoted" src="${esc(db.storage.from('stories').getPublicUrl(path).data.publicUrl)}" alt="${t('Story being replied to')}" onerror="this.replaceWith('${t('📷 Story photo no longer available')} ')">`;
}

async function showChat(mine) {
  const msgs = await run(db.from('messages').select('*,profiles!messages_sender_fkey(username),message_reactions(user_id,emoji)').eq('chat_id', chat.id).order('created_at', { ascending: false }).limit(100));
  if (mine !== turn || !chat) return;
  await markRead(q => q.eq('ref', chat.id));
  if (mine !== turn || !chat) return;
  await sayRead(chat.id);
  const members = await run(db.from('chat_members').select('user_id,delivered_at,read_at').eq('chat_id', chat.id));
  if (mine !== turn || !chat) return;
  receipts = { chat: chat.id, others: members.filter(m => m.user_id !== user.id) };
  const byId = new Map(msgs.map(m => [m.id, m]));
  await signPhotos(msgs.map(m => m.photo_path || m.voice_path).filter(Boolean));
  if (mine !== turn || !chat) return;
  const draft = $('#text')?.value || '';
  // Voice notes already on screen are kept, so one that is playing does not stop.
  const players = [...document.querySelectorAll('#main audio')];
  // Someone reading further up stays there.
  const main = $('#main'), up = main.querySelector(`.msgs[data-chat="${chat.id}"]`) && main.scrollHeight - main.scrollTop - main.clientHeight > 80 ? main.scrollTop : null;
  screen(chat.name, `<div class="msgs" data-chat="${chat.id}">${msgs.reverse().map((m, i) => `${dayLabel(m, msgs[i - 1])}<div class="m ${m.sender===user.id?'me':''}${sticker(m.body) ? ' stuck' : ''}" data-id="${m.id}" data-text="${esc(quoteText(m))}">${chat.group && m.sender !== user.id
      ? `<button data-a="player" data-v="${m.sender}" data-n="${esc(m.profiles.username)}">@${esc(m.profiles.username)}</button>` : ''}${quoteHtml(m, byId)}${storyPhoto(m.story_path)}${chatPhoto(m.photo_path)}${voiceNote(m.voice_path)}${m.photo_path && m.body === PHOTO ? '' : sticker(m.body) || esc(m.body)}${reactionsHtml(m)}<div class="meta"><time>${new Date(m.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</time>${m.sender === user.id ? `<span class="ticks" data-at="${m.created_at}"></span>` : ''}<button class="more" data-a="msgmenu" data-v="${m.id}" data-mine="${m.sender === user.id}" data-path="${esc(m.photo_path || m.voice_path || '')}" aria-label="${t('More options')}">⋯</button></div></div>`).join('')}</div>`, {
    nav: false,
    action: (chat.group ? '' : `<button class="ghost icon" data-a="voicecall" aria-label="${t('Voice call')}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg></button><button class="ghost icon" data-a="videocall" aria-label="${t('Video call')}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg></button>`) +
      `<button class="ghost icon" data-a="chatmenu" aria-label="${t('More options')}">⋮</button>`,
    bar: `<form class="composer" data-f="msg" data-chat="${chat.id}"><label class="ghost attach" aria-label="${t('Send a photo')}">📷<input id="pick" type="file" accept="image/*" hidden></label><button type="button" class="ghost attach" data-a="picker" aria-label="${t('Emojis and stickers')}">😊</button><input id="text" name="body" maxlength="1000" placeholder="${t('Message')}" autocomplete="off" required><button class="round send" aria-label="${t('Send')}">${SEND}</button><button type="button" class="round mic" aria-label="${t('Record a voice note')}">${MIC}</button></form>`
  });
  $('#text').value = draft;
  for (const player of players) $(`#main audio[data-path="${player.dataset.path}"]`)?.replaceWith(player);
  listenTyping(chat.id);
  paintTicks();
  paintReply();
  $('#main').scrollTop = up ?? $('#main').scrollHeight;
}

// Reels
let muted = true, watcher;
const dialog = document.body.appendChild(document.createElement('dialog'));
function openDialog(html) { dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); }
// Closing the box by any route throws the recording away.
dialog.addEventListener('close', () => { if (note?.preview && !dialog.open) note = null; });
// A tap outside the box closes it, unless that would lose something the person typed, chose or recorded.
const outside = e => { const r = dialog.getBoundingClientRect(); return e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
const unsent = () => !!dialog.querySelector('[data-f=voice], [data-f=photo]') ||
  [...dialog.querySelectorAll('input, textarea')].some(f => f.type === 'checkbox' || f.type === 'radio' ? f.checked !== f.defaultChecked : f.value !== f.defaultValue);
// The press has to start outside too, so lifting the finger after a long press does not close the new menu.
let pressedOutside = false;
dialog.addEventListener('pointerdown', e => { pressedOutside = outside(e); });
dialog.addEventListener('click', e => { if (pressedOutside && outside(e) && !unsent()) dialog.close(); pressedOutside = false; });

async function showReels(mine) {
  // clips links to profiles two ways (author and likes), so the author link is named.
  const clips = await run(db.from('clips').select('id,game,caption,edited_at,path,author,profiles!clips_author_fkey(username,avatar_path),clip_likes(user_id),clip_comments(count)')
    .order('created_at', { ascending: false }).limit(20));
  if (mine !== turn) return;
  screen(t('Reels'), clips.length ? `<div class="reels">${clips.map(c => {
    const liked = c.clip_likes.some(l => l.user_id === user.id), name = esc(c.profiles.username);
    return `<section class="reel"><video data-src="${esc(db.storage.from('clips').getPublicUrl(c.path).data.publicUrl)}" loop playsinline preload="none" ${muted ? 'muted' : ''}></video>
      <div class="cap">${avatar(c.profiles.avatar_path, c.profiles.username, 32)} ${nameLink(c.author, c.profiles.username)} <b>· ${esc(c.game)}</b><br><span data-caption="${c.id}">${esc(c.caption)}</span> <small data-edited="${c.id}">${c.edited_at ? t('edited') : ''}</small></div>
      <div class="side"><button data-a="like" data-v="${c.id}" data-on="${liked ? 1 : 0}" data-count="${c.clip_likes.length}" aria-label="${t('Like')}">${liked ? '❤️' : '🤍'} ${c.clip_likes.length}</button>
      <button data-a="comments" data-v="${c.id}" aria-label="${t('Comments')}">💬 ${c.clip_comments[0]?.count || 0}</button>
      <button data-a="sound" aria-label="${t('Sound on or off')}">${muted ? '🔇' : '🔊'}</button>
      ${c.author === user.id
        ? `<button data-a="editclip" data-v="${c.id}" aria-label="${t('Edit')}">✏️</button><button data-a="delclip" data-v="${c.id}" data-path="${esc(c.path)}" aria-label="${t('Delete')}">🗑️</button>`
        : `<button data-a="dm" data-v="${c.author}" aria-label="${t('Message')}">✉️</button><button data-a="player" data-v="${c.author}" data-n="${name}" data-about="Clip ${c.id}: " aria-label="${t('Report or block')}">🚩</button>`}</div></section>`;
  }).join('')}</div>` : `<p class="card mut">${t('No highlights yet. Upload the first one.')}</p>`, { action: `<button class="btn" data-a="upload">${t('+ Upload')}</button>` });

  seeReels(clips[0]?.created_at);
  // Only the clip on screen is downloaded and played, to save data.
  watcher?.disconnect();
  watcher = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return target.pause();
    if (prefs.saver) return;
    if (!target.src) target.src = target.dataset.src;
    target.muted = muted;
    target.play().catch(() => {});
  }), { threshold: 0.6 });
  document.querySelectorAll('.reel video').forEach(video => {
    watcher.observe(video);
    const reel = video.closest('.reel');
    reel.classList.toggle('idle', prefs.saver);
    video.onplay = () => reel.classList.remove('idle');
    video.onpause = () => reel.classList.toggle('idle', prefs.saver);
    video.onclick = () => {
      if (!video.src) video.src = video.dataset.src;
      video.muted = muted;
      video.paused ? video.play().catch(() => {}) : video.pause();
    };
  });
}

async function showComments(clip) {
  const list = await run(db.from('clip_comments').select('id,body,author,profiles(username)').eq('clip_id', clip).order('created_at').limit(100));
  openDialog(`<b>${t('Comments')}</b>${list.map(c => `<div class="comment"><span class="grow"><b>@${esc(c.profiles.username)}</b> ${esc(c.body)}</span>${c.author === user.id ? `<button class="link" data-a="delcomment" data-v="${c.id}" data-clip="${clip}">${t('Delete')}</button>` : ''}</div>`).join('') || `<p class="mut">${t('No comments yet.')}</p>`}
    <form data-f="comment" data-clip="${clip}"><input name="body" maxlength="300" placeholder="${t('Add a comment')}" autocomplete="off" required><button class="btn">${t('Comment')}</button><button type="button" class="ghost" data-a="close">${t('Close')}</button></form>`);
  const button = document.querySelector(`[data-a=comments][data-v="${clip}"]`);
  if (button) button.textContent = `💬 ${list.length}`;
}

// Tournaments
const gameId = (profile, g) => profile[GAME_IDS[g]] || '';
const CUP = `id,name,game,starts_at,max_players,details,status,champion,host,profiles!tournaments_host_fkey(username),tournament_entries(user_id,profiles(username,${ID_COLUMNS}))`;
const STATUS = { open: 'Registration open', live: 'In progress', done: 'Finished' };
const when = c => new Date(c.starts_at).toLocaleString(locale() || [], { dateStyle: 'medium', timeStyle: 'short' });
const summary = c => `<b>${esc(c.name)}</b><p class="mut">${esc(c.game)} · ${esc(when(c))} · ${t('{n}/{max} players', { n: c.tournament_entries.length, max: c.max_players })} · ${t('Free entry')}</p>
  <p class="mut">${t('Host')}: @${esc(c.profiles.username)} · ${t(STATUS[c.status])}</p>`;

async function showEvents(mine) {
  const cups = await run(db.from('tournaments').select(CUP).order('created_at', { ascending: false }).limit(30));
  if (mine !== turn) return;
  screen(t('Tournaments'), `<div class="card"><button class="ghost" data-a="board">🏅 ${t('Leaderboard')}</button></div>` + (cups.map(c => `<article class="card played" ${gameColor(c.game)}>${summary(c)}<button class="btn" data-a="opencup" data-v="${c.id}">${t('View')}</button></article>`).join('')
    || `<p class="card mut">${t('No tournaments yet. Host the first one.')}</p>`), { action: `<button class="btn" data-a="host">${t('+ Host')}</button>` });
}

async function showCup(mine) {
  const c = await run(db.from('tournaments').select(CUP).eq('id', cup).maybeSingle());
  if (!c) { cup = null; return showEvents(mine); }
  const matches = c.status === 'open' ? [] : await run(db.from('tournament_matches').select('id,round,slot,p1,p2,winner').eq('tournament_id', cup).order('round').order('slot'));
  if (mine !== turn) return;
  const entries = c.tournament_entries, joined = entries.some(e => e.user_id === user.id), hosting = c.host === user.id;
  const name = id => { const e = entries.find(x => x.user_id === id); return id ? '@' + esc(e?.profiles.username || t('player')) : t('To be decided'); };
  const rounds = Math.max(0, ...matches.map(m => m.round));
  const label = r => r === rounds ? t('Final') : r === rounds - 1 ? t('Semi-finals') : t('Round {n}', { n: r });
  let actions = '';
  if (c.status === 'open') {
    actions += joined ? `<button class="ghost" data-a="leavecup">${t('Leave tournament')}</button>`
      : entries.length < c.max_players ? `<button class="btn" data-a="joincup">${t('Register')}</button>` : `<p class="mut">${t('Full')}</p>`;
    if (hosting) actions += `<button class="btn" data-a="startcup" ${entries.length < 2 ? 'disabled' : ''}>${t('Start tournament')}</button>`;
  }
  if (hosting) actions += `<button class="link" data-a="delcup">${t('Delete tournament')}</button>`;
  screen(t('Tournament'), `<div class="card">${summary(c)}${c.details ? `<p class="wrap">${esc(c.details)}</p>` : ''}${actions}</div>` +
    (c.champion ? `<div class="card new"><b>🏆 ${t('Champion')}: ${name(c.champion)}</b></div>` : '') +
    matches.map((m, i) => `${matches[i - 1]?.round !== m.round ? `<p class="card mut"><b>${label(m.round)}</b></p>` : ''}
      <div class="card"><p>${name(m.p1)} <span class="mut">${t('vs')}</span> ${m.round === 1 && !m.p2 ? t('no opponent') : name(m.p2)}</p>
      ${m.winner ? `<p class="mut">${t('Winner')}: ${name(m.winner)}</p>`
        : hosting && m.p1 && m.p2 ? `<div class="row">${[m.p1, m.p2].map(p => `<button class="ghost" data-a="winner" data-v="${m.id}" data-p="${p}" data-n="${name(p)}">${t('{name} won', { name: name(p) })}</button>`).join('')}</div>` : ''}</div>`).join('') +
    `<div class="card"><b>${t('Players')}</b>${entries.map(e => `<div class="row"><span class="grow">${nameLink(e.user_id, e.profiles.username)}<br><span class="mut">ID: ${esc(gameId(e.profiles, c.game) || t('not added'))}</span></span>${e.user_id !== user.id ? `<button class="ghost" data-a="dm" data-v="${e.user_id}">${t('Message')}</button>` : ''}</div>`).join('') || `<p class="mut">${t('No one has registered yet.')}</p>`}</div>`);
}

// Leaderboard and badges. Both are worked out by the database from tournament results.
let boardGame = 'All';
async function showBoard(mine) {
  const list = await run(db.rpc('leaderboard', { game_name: boardGame === 'All' ? null : boardGame }));
  // The ranking holds names only, so the photos are fetched alongside.
  const photos = new Map((list.length ? await run(db.from('profiles').select('id,avatar_path').in('id', list.map(p => p.id))) : []).map(p => [p.id, p.avatar_path]));
  if (mine !== turn) return;
  const place = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
  screen(t('Leaderboard'), `<div class="card"><select id="boardgame" aria-label="${t('Game')}">${['All', ...GAMES].map(g => `<option value="${g}" ${g === boardGame ? 'selected' : ''}>${g === 'All' ? t('All games') : g}</option>`).join('')}</select>
    <p class="mut">${t('Counts finished tournaments with 4 or more players.')}</p></div>` +
    (list.map((p, i) => `<div class="card rank"><b>${place(i)}</b>${avatar(photos.get(p.id), p.username, 32)}<span class="grow">${nameLink(p.id, p.username)}</span><span class="mut">🏆 ${p.titles} · ${t('Match wins: {n}', { n: p.wins })}</span></div>`).join('')
      || `<p class="card mut">${t('No results yet. Finish a tournament to get on the board.')}</p>`));
}
const BADGES = [
  ['🏆', 'Champion', 'Won a tournament', s => s.titles >= 1],
  ['👑', 'Triple champion', 'Won 3 tournaments', s => s.titles >= 3],
  ['⚔️', 'Fighter', 'Won 5 matches', s => s.wins >= 5],
  ['📣', 'Organiser', 'Hosted a finished tournament', s => s.hosted >= 1],
  ['🎬', 'Creator', 'Shared a reel', s => s.reels >= 1],
  ['⭐', 'Popular', 'Has 10 followers', s => s.followers >= 10]
];
function badgeList(stats) {
  const earned = stats ? BADGES.filter(b => b[3](stats)) : [];
  return earned.length ? `<div class="badges">${earned.map(([icon, name, how]) => `<span title="${t(how)}">${icon} <b>${t(name)}</b><small>${t(how)}</small></span>`).join('')}</div>` : '';
}

// Stories
let stories = null;
async function loadStories() {
  // If stories.sql has not been run yet, Find still works and the row is hidden.
  const { data, error } = await db.from('stories').select('id,author,body,path,created_at,profiles(username,avatar_path)').order('created_at').limit(200);
  if (error) { stories = null; return; }
  const expired = s => Date.now() - new Date(s.created_at) > 86400000;
  stories = data.filter(s => !expired(s));
  // Remove my own expired stories and their photos so they do not fill storage.
  const old = data.filter(s => s.author === user.id && expired(s));
  if (!old.length) return;
  const paths = old.map(s => s.path).filter(Boolean);
  if (paths.length) await db.storage.from('stories').remove(paths);
  await db.from('stories').delete().in('id', old.map(s => s.id));
}
const photoUrl = path => db.storage.from('stories').getPublicUrl(path).data.publicUrl;
const seenStoryKey = () => 'storiesSeen:' + user.id;
function seenStories() { try { return JSON.parse(localStorage.getItem(seenStoryKey())) || []; } catch { return []; } }
function markSeen(id) {
  const seen = seenStories();
  if (seen.includes(id)) return;
  try { localStorage.setItem(seenStoryKey(), JSON.stringify([...seen, id].slice(-300))); } catch {}
}
// My own circle first, then players with something new, then those already watched.
function storyAuthors() {
  const seen = seenStories();
  const rank = id => id === user.id ? 0 : stories.some(s => s.author === id && !seen.includes(s.id)) ? 1 : 2;
  return [...new Set(stories.map(s => s.author))].sort((a, b) => rank(a) - rank(b));
}
function storyRow() {
  if (!stories) return '';
  const seen = seenStories();
  return `<div class="stories"><button class="story add" data-a="newstory"><span>+</span>${t('Add story')}</button>${storyAuthors().map(id => {
    const mine = stories.filter(s => s.author === id), name = mine[0].profiles.username;
    const photo = [...mine].reverse().find(s => s.path);
    return `<button class="story ${mine.every(s => seen.includes(s.id)) ? 'seen' : ''}" data-a="story" data-v="${id}"><span>${photo ? `<img src="${esc(photoUrl(photo.path))}" alt="">` : mine[0].profiles.avatar_path ? `<img src="${esc(avatarUrl(mine[0].profiles.avatar_path))}" alt="">` : esc(name[0].toUpperCase())}</span>${id === user.id ? t('Your story') : esc(name)}</button>`;
  }).join('')}</div>`;
}

// Full-screen story player
const viewer = document.body.appendChild(document.createElement('dialog'));
viewer.id = 'viewer';
let queue = [], position = 0, holdStart = 0, fading;
function openStories(author) {
  const authors = storyAuthors();
  // A copy, so a live update cannot shift stories while they are playing.
  queue = authors.slice(authors.indexOf(author)).flatMap(a => stories.filter(s => s.author === a));
  if (!queue.length) return;
  position = 0;
  viewer.showModal();
  playStory();
}
function playStory() {
  clearTimeout(fading); fading = null;
  const s = queue[position], mine = s.author === user.id, name = esc(s.profiles.username);
  const set = queue.filter(x => x.author === s.author), index = set.indexOf(s);
  const hours = Math.floor((Date.now() - new Date(s.created_at)) / 3600000);
  markSeen(s.id);
  viewer.className = s.path ? 'paused' : '';
  viewer.innerHTML = `<div class="bars">${set.map((x, k) => `<i class="${k < index ? 'done' : k === index ? 'now' : ''}"><b></b></i>`).join('')}</div>
    <div class="who"><span class="grow"><b>@${name}</b> <small>${hours ? t('{n} h ago', { n: hours }) : t('just now')}</small></span>
    ${mine ? `<button data-a="delstory" data-v="${s.id}">${t('Delete')}</button>` : `<button data-a="storyreport" data-v="${s.author}" data-n="${name}" data-about="Story ${s.id}: ">${t('Report or block')}</button>`}
    <button data-a="closestory" aria-label="${t('Close')}">✕</button></div>
    <div class="slide">${s.path ? `<img src="${esc(photoUrl(s.path))}" alt="${t('Story photo')}" draggable="false">` : ''}<p class="${s.path ? 'caption' : 'big'}">${esc(s.body)}</p></div>
    ${mine ? '' : `<form data-f="storyreply" data-to="${s.author}" data-about="${esc(s.body.slice(0, 80))}" data-path="${esc(s.path || '')}"><input name="body" maxlength="800" placeholder="${t('Reply in chat')}" autocomplete="off" required><button class="btn">${t('Send')}</button></form>`}`;
  // The timer starts only once the photo is on screen.
  const image = viewer.querySelector('.slide img');
  if (image) image.onload = image.onerror = () => resumeStory();
  viewer.querySelector('.bars .now b').onanimationend = () => stepStory(1);
}
function stepStory(by) {
  if (fading) return;
  const next = Math.max(0, position + by);
  if (next >= queue.length) return viewer.close();
  viewer.querySelector('.slide').classList.add('out');
  fading = setTimeout(() => { position = next; playStory(); }, 250);
}
const pauseStory = () => viewer.classList.add('paused');
function resumeStory() {
  if (!viewer.querySelector('input')?.value) viewer.classList.remove('paused');
}
// Tap the left side to go back, the right side to go on. Press and hold to pause.
viewer.addEventListener('pointerdown', e => { if (e.target.closest('.slide')) { holdStart = Date.now(); pauseStory(); } });
viewer.addEventListener('pointerup', e => {
  if (!holdStart) return;
  const quick = Date.now() - holdStart < 300;
  holdStart = 0;
  resumeStory();
  if (quick && e.target.closest('.slide')) stepStory((rtl() ? viewer.getBoundingClientRect().right - e.clientX : e.clientX - viewer.getBoundingClientRect().left) < viewer.clientWidth / 3 ? -1 : 1);
});
viewer.addEventListener('pointercancel', () => { holdStart = 0; resumeStory(); });
viewer.addEventListener('contextmenu', e => e.preventDefault());
viewer.addEventListener('focusin', e => { if (e.target.matches('input')) pauseStory(); });
viewer.addEventListener('focusout', e => { if (e.target.matches('input')) resumeStory(); });
viewer.addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.key === 'ArrowRight') stepStory(1);
  if (e.key === 'ArrowLeft') stepStory(-1);
});
viewer.addEventListener('close', () => {
  clearTimeout(fading); fading = null; viewer.innerHTML = '';
  if (tab === 'find' && !chat) show().catch(oops);
});

// Photos are shrunk before upload to save storage and data.
async function shrink(file) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1080 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('Could not read that photo')), 'image/jpeg', 0.8));
}

// Sharing. The phone's share menu includes WhatsApp; other devices open WhatsApp directly.
const APP_URL = location.origin + location.pathname;
async function share(text, url) {
  if (!navigator.share) return void window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener');
  try { await navigator.share({ title: 'GamersSpot', text, url }); }
  catch (e) { if (e.name !== 'AbortError') prompt(t('Copy this link:'), url); }
}
// A shared profile link is remembered, so it still opens after someone signs in or creates an account.
const shared = new URLSearchParams(location.search).get('u');
if (shared && /^[a-z0-9_]{3,20}$/.test(shared)) {
  try { localStorage.setItem('openPlayer', JSON.stringify({ name: shared, at: Date.now() })); } catch {}
  history.replaceState(null, '', location.pathname + location.hash);
}
async function openShared() {
  let link;
  try { link = JSON.parse(localStorage.getItem('openPlayer')); localStorage.removeItem('openPlayer'); } catch {}
  if (!link || Date.now() - link.at > 86400000) return;
  const player = await run(db.from('profiles').select('id').eq('username', link.name).maybeSingle());
  if (!player) return alert(t('That player is no longer on GamersSpot.'));
  chat = null; actions.profile(player.id);
  await show();
}

// Online and typing status. Both use private live channels, and nothing is saved.
let online = new Set(), presence = null, typing = null, typedAt = 0;
const typers = new Map();
const hidden = () => { try { return localStorage.getItem('hideOnline:' + user.id) === '1'; } catch { return false; } };
const dot = id => `<span class="dot" data-online="${id}" title="${t('Online')}"></span>`;
// Changes only the dots and the line under a chat name, so nothing being typed is lost.
function paintOnline() {
  document.querySelectorAll('[data-online]').forEach(el => el.classList.toggle('on', online.has(el.dataset.online)));
  const line = $('#sub');
  if (!line || !chat) return;
  const names = typing?.chat === chat.id ? [...typers.keys()] : [];
  line.textContent = names.length ? (chat.group ? '@' + names.join(', @') + ' ' : '') + t('typing…')
    : !chat.group && online.has(chat.other) ? t('online') : '';
}
function shareStatus() {
  if (!presence?.ready) return;
  if (document.hidden || hidden()) presence.channel.untrack(); else presence.channel.track({});
}
function startPresence() {
  if (presence || !me || status.banned) return;
  const room = { ready: false, channel: db.channel('online', { config: { private: true, presence: { key: user.id } } }) };
  presence = room;
  room.channel.on('presence', { event: 'sync' }, () => { online = new Set(Object.keys(room.channel.presenceState())); paintOnline(); })
    .subscribe(state => { room.ready = state === 'SUBSCRIBED'; shareStatus(); });
}
function forget() { typers.forEach(clearTimeout); typers.clear(); }
// The chat's channel is kept until another chat is opened.
function listenTyping(id) {
  if (typing?.chat === id) return paintOnline();
  if (typing) db.removeChannel(typing.channel);
  forget();
  const room = { chat: id, ready: false, channel: db.channel('chat:' + id, { config: { private: true } }) };
  typing = room;
  room.channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
    const name = String(payload?.name || '').slice(0, 20);
    if (typing !== room || !name) return;
    clearTimeout(typers.get(name));
    typers.set(name, setTimeout(() => { typers.delete(name); paintOnline(); }, 4000));
    paintOnline();
  }).subscribe(state => { room.ready = state === 'SUBSCRIBED'; });
}
function sayTyping() {
  if (!chat || typing?.chat !== chat.id || !typing.ready || hidden() || Date.now() - typedAt < 2000) return;
  typedAt = Date.now();
  typing.channel.send({ type: 'broadcast', event: 'typing', payload: { name: me.username } });
}
function stopStatus() {
  for (const room of [presence, typing]) if (room) db.removeChannel(room.channel);
  presence = typing = null; online = new Set(); forget();
}

// Phone notifications
const pushable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let pushKey = null;
async function pushSubscription() {
  const worker = await navigator.serviceWorker.getRegistration();
  return worker ? worker.pushManager.getSubscription() : null;
}
async function savePush(sub) {
  const { endpoint, keys } = sub.toJSON();
  await run(db.rpc('save_push', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth }));
}
// Fetched before the button is pressed: iPhones only allow subscribing right after a tap.
async function loadPushKey() {
  if (pushKey) return;
  const { data } = await db.functions.invoke('push', { method: 'GET' });
  pushKey = data?.key || null;
}
async function pushCard() {
  const card = text => `<div class="card"><b>${t('Phone notifications')}</b>${text}</div>`;
  if (!pushable) {
    return card(/iPhone|iPad/.test(navigator.userAgent)
      ? `<p class="mut">${t('On iPhone, first use Share, then Add to Home Screen, and open GamersSpot from there.')}</p>`
      : `<p class="mut">${t('This browser cannot show notifications.')}</p>`);
  }
  if (Notification.permission === 'denied') return card(`<p class="mut">${t('Blocked. Allow notifications for this site in your browser or phone settings.')}</p>`);
  const sub = await pushSubscription();
  if (sub && Notification.permission === 'granted') return card(`<p class="mut">${t('On for this device ✓')}</p><button class="ghost" data-a="pushoff">${t('Turn off')}</button>`);
  loadPushKey().catch(() => {});
  return card(`<p class="mut">${t('Get an alert for new messages and invites, even when the app is closed.')}</p><button class="btn" data-a="pushon">${t('Turn on')}</button>`);
}
async function stopPush() {
  const sub = pushable && await pushSubscription();
  if (!sub) return;
  await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
// Videos and photos are removed first, then the database removes everything else.
async function deleteAccount() {
  await removeFiles(user.id);
  await deleteChatPhotos();
  await run(db.rpc('delete_my_account'));
  try { await stopPush(); } catch {}
  dialog.close();
  await db.auth.signOut({ scope: 'local' });
  alert(t('Your account has been deleted.'));
}
// Profile photos. Without one, the first letter of the name is shown.
// The same picture, but tapping it opens it.
const face = (id, path, name, size) => avatar(path, name, size).replace('<span ', `<span role="button" tabindex="0" data-a="face" data-v="${esc(id)}" data-p="${esc(path)}" data-n="${esc(name)}" `);
const avatarUrl = path => db.storage.from('avatars').getPublicUrl(path).data.publicUrl;
const avatar = (path, name, size) => `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.2)}px">${path
  ? `<img src="${esc(avatarUrl(path))}" alt="" loading="lazy">` : esc((name || '?')[0].toUpperCase())}</span>`;
// Cuts the middle square out of a picture and shrinks it, so photos stay small.
async function squarePhoto(file) {
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Error('Could not read that photo'); }
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(400, side);
  canvas.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob(b => b ? done(b) : fail(new Error('Could not read that photo')), 'image/jpeg', 0.85));
}
// A new file name each time, so phones do not keep showing the old picture.
async function setPhoto(file) {
  const folder = db.storage.from('avatars');
  // Anything but the photo in use is left over, and would count against the limit.
  const files = await run(folder.list(user.id, { limit: 20 }));
  const spare = files.map(f => `${user.id}/${f.name}`).filter(path => path !== me.avatar_path);
  if (spare.length) await run(folder.remove(spare));
  const path = file ? `${user.id}/${Date.now()}.jpg` : null;
  if (file) await upload('avatars', path, await squarePhoto(file), { contentType: 'image/jpeg', cacheControl: '31536000' }, 'The photo could not be saved. Try again.');
  const old = me.avatar_path;
  const { data, error } = await db.from('profiles').update({ avatar_path: path }).eq('id', user.id).select().single();
  if (error) { if (path) await folder.remove([path]); throw error; }
  me = data;
  if (old) await folder.remove([old]);
}
document.addEventListener('change', e => {
  if (e.target.id !== 'avatarpick' || !e.target.files[0]) return;
  const label = e.target.closest('label');
  label.classList.add('busy');
  setPhoto(e.target.files[0]).then(show).catch(oops).finally(() => label.classList.remove('busy'));
});

// Player search and profiles
const nameLink = (id, username) => `<button class="name" data-a="profile" data-v="${id}">@${esc(username)}</button>`;
// Only the results are redrawn while typing, so the keyboard stays open.
function showSearch() {
  if (!$('#results')) {
    screen(t('Search players'), `<div class="card"><input id="seek" type="search" placeholder="${t('Username')}" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="20" value="${esc(seek)}"></div><div id="results"></div>`);
    if (!seek) $('#seek').focus();
  }
  findPlayers().catch(oops);
}
async function findPlayers() {
  const number = ++searches;
  let list = [];
  // An underscore would otherwise match any character.
  if (seek) list = await run(db.from('profiles').select('id,username,bio,avatar_path').ilike('username', `%${seek.replace(/_/g, '\\_')}%`).neq('id', user.id).order('username').limit(20));
  const box = $('#results');
  if (number !== searches || !box) return;
  box.innerHTML = list.map(p => `<button class="item" data-a="profile" data-v="${p.id}">${avatar(p.avatar_path, p.username, 40)}<b>@${esc(p.username)}</b>${dot(p.id)}<p class="mut">${esc(p.bio.slice(0, 60))}</p></button>`).join('')
    || `<p class="card mut">${t(seek ? 'No player found with that username.' : 'Type part of a username.')}</p>`;
  paintOnline();
}
async function showPlayer(mine) {
  const p = await run(db.from('profiles').select(`id,username,bio,avatar_path,${ID_COLUMNS}`).eq('id', viewing).maybeSingle());
  const own = viewing === user.id;
  const blocked = p && !own ? (await run(db.from('blocks').select('blocked').eq('blocked', viewing))).length > 0 : false;
  const clips = p && !blocked ? await run(db.from('clips').select('id,game,caption,path').eq('author', viewing).order('created_at', { ascending: false }).limit(12)) : [];
  const fans = p && !blocked ? await run(db.rpc('follow_info', { player: viewing })) : null;
  // If leaderboard.sql has not been run yet, the profile still opens without badges.
  const stats = p && !blocked ? (await db.rpc('player_stats', { player: viewing })).data : null;
  if (mine !== turn) return;
  if (!p) return screen(t('Player'), `<p class="card mut">${t('This player is no longer on GamersSpot.')}</p>`);
  // Only the games this player has added an ID for.
  const ids = GAMES.map(g => [g, gameId(p, g)]).filter(([, id]) => id);
  const report = `<button class="ghost" data-a="player" data-v="${p.id}" data-n="${esc(p.username)}">${t('Report or block')}</button>`;
  if (blocked) return screen('@' + p.username, `<div class="card"><p>${t('You blocked this player.')}</p><button class="ghost" data-a="unblock" data-v="${p.id}">${t('Unblock')}</button></div>`);
  screen('@' + p.username, `<div class="card">${p.avatar_path
      ? `<button class="bigphoto" data-a="viewphoto" data-v="${esc(p.avatar_path)}" aria-label="${t('See photo')}">${avatar(p.avatar_path, p.username, 112)}</button>`
      : `<div class="bigphoto">${avatar('', p.username, 112)}</div>`}<div class="row"><span class="grow mut">${t(fans.followers === 1 ? '{n} follower' : '{n} followers', { n: fans.followers })} · ${t('{n} following', { n: fans.following })}</span>
      ${own ? '' : `<button class="${fans.mine ? 'ghost' : 'btn'}" data-a="follow" data-v="${p.id}" data-on="${fans.mine ? 1 : 0}">${t(fans.mine ? 'Following ✓' : 'Follow')}</button>`}</div>${own ? '' : `<p class="mut here" data-online="${p.id}">● ${t('Online now')}</p>`}${badgeList(stats)}${p.bio ? `<p class="wrap">${esc(p.bio)}</p>` : ''}
      ${ids.map(([g, id]) => `<div class="row"><span class="grow">${t('{game} ID', { game: g })}<br><b>${esc(id)}</b></span>
        <button class="ghost" data-a="copy" data-v="${esc(id)}">${t('Copy')}</button>
        ${!own ? `<button class="ghost" data-a="invite" data-v="${p.id}" data-g="${g}">${t('Invite')}</button>` : ''}</div>`).join('')}${ids.length ? '' : `<p class="mut">${t('No game IDs added yet.')}</p>`}
      ${own ? '' : `<div class="row"><button class="btn" data-a="dm" data-v="${p.id}">${t('Message')}</button>${report}</div>`}
      <button class="ghost" data-a="shareprofile" data-v="${esc(p.username)}">${t('Share profile')}</button></div>` +
    (clips.map(c => `<article class="card"><video class="clip" controls playsinline preload="${prefs.saver ? 'none' : 'metadata'}" src="${esc(db.storage.from('clips').getPublicUrl(c.path).data.publicUrl)}#t=0.1"></video>
      <p class="wrap"><b>${esc(c.game)}</b> ${esc(c.caption)}</p></article>`).join('') || `<p class="card mut">${t('No reels yet.')}</p>`));
}

// Moderation. The database checks that the caller is an admin, so hiding the button is not the protection.
async function showModeration(mine) {
  const { reports, banned } = await run(db.rpc('mod_overview'));
  const notes = await run(db.from('feedback').select('id,body,created_at,profiles(username)').order('created_at', { ascending: false }).limit(50));
  if (mine !== turn) return;
  screen(t('Moderation'), (reports.map(r => `<article class="card"><p><b>@${esc(r.reporter_name)}</b> ${t('reported')} <b>@${esc(r.reported_name)}</b>${r.banned ? ` (${t('suspended')})` : ''}</p>
      <p class="wrap">${esc(r.reason)}</p><p class="mut">${new Date(r.created_at).toLocaleString(locale())}</p>
      <div class="row"><button class="btn" data-a="modview" data-v="${r.reported}" data-n="${esc(r.reported_name)}">${t('See their content')}</button>
      ${r.banned ? '' : `<button class="ghost" data-a="modban" data-v="${r.reported}" data-n="${esc(r.reported_name)}">${t('Suspend')}</button>`}
      <button class="ghost" data-a="moddismiss" data-v="${r.id}">${t('Done')}</button></div></article>`).join('') || `<p class="card mut">${t('No reports waiting.')}</p>`) +
    (banned.length ? `<div class="card"><b>${t('Suspended players')}</b>${banned.map(p => `<div class="row"><span class="grow">@${esc(p.username)}</span><button class="ghost" data-a="modunban" data-v="${p.id}">${t('Lift')}</button></div>`).join('')}</div>` : '') +
    `<div class="card"><b>💬 ${t('Feedback')}</b></div>` + (notes.map(f => `<article class="card"><p><b>@${esc(f.profiles.username)}</b></p><p class="wrap">${esc(f.body)}</p>
      <p class="mut">${new Date(f.created_at).toLocaleString(locale())}</p><button class="ghost" data-a="feedbackdone" data-v="${f.id}">${t('Done')}</button></article>`).join('') || `<p class="card mut">${t('No feedback yet.')}</p>`));
}
const BUCKET = { reel: 'clips', story: 'stories', photo: 'avatars' };
async function showPlayerContent(player, name) {
  const items = await run(db.rpc('mod_content', { player }));
  openDialog(`<b>${t('Shared by @{name}', { name: esc(name) })}</b>${items.map(i => `<div class="comment"><span class="grow"><b>${t(i.kind)}</b> ${esc(i.text || '')}
      ${i.path ? `<a href="${esc(db.storage.from(BUCKET[i.kind]).getPublicUrl(i.path).data.publicUrl)}" target="_blank" rel="noopener">${t(i.kind === 'reel' ? 'Watch' : 'See photo')}</a>` : ''}</span>
      <button class="link" data-a="moddelete" data-v="${i.id}" data-kind="${i.kind}" data-path="${esc(i.path || '')}" data-player="${player}" data-n="${esc(name)}">${t('Delete')}</button></div>`).join('')
      || `<p class="mut">${t('Nothing shared.')}</p>`}<button type="button" class="ghost" data-a="close">${t('Close')}</button>`);
}
// Files are removed before the rows, so a failure can simply be tried again.
async function removeFiles(player) {
  for (const bucket of ['clips', 'stories', 'avatars']) {
    for (let round = 0; round < 20; round++) {
      const files = await run(db.storage.from(bucket).list(player, { limit: 100 }));
      if (!files.length) break;
      const gone = await run(db.storage.from(bucket).remove(files.map(file => `${player}/${file.name}`)));
      if (gone && !gone.length) throw new Error('Could not remove their files. Try again.');
    }
  }
}
// Where a tapped notification leads.
async function openNote({ type, ref }) {
  if (!user || !me) return;
  dialog.close(); if (viewer.open) viewer.close();
  chat = null; cup = null; tab = type === 'report' && status.admin ? 'mod' : 'alerts';
  if (type === 'message' || type === 'squad' || type === 'call') await actions.openchat(ref);
  if (FOLLOWING.includes(type)) actions.profile(ref);
  await show();
  if (type === 'call') await lookForCalls();
}

// Notifications
const seenKey = () => 'reelsSeen:' + user.id;
function seeReels(latest) {
  try { if (latest) localStorage.setItem(seenKey(), latest); } catch {}
  newReels = 0;
  $('#nav [data-v=reels] .count')?.remove();
}
function paintBadges() {
  const bell = $('.bell'), reels = $('#nav [data-v=reels]');
  if (bell) bell.innerHTML = '🔔' + badge(unread);
  if (reels) reels.innerHTML = `<i>🎬</i>${t('Reels')}` + badge(newReels);
}
// Updates only the badges, so a playing reel or half-typed text is left alone.
async function refreshCounts() {
  const notes = await db.from('notifications').select('id,type,ref').eq('read', false).limit(100);
  unread = notes.data?.length || 0;
  let seen = '1970-01-01';
  try { seen = localStorage.getItem(seenKey()) || seen; } catch {}
  const clips = await db.from('clips').select('id').gt('created_at', seen).neq('author', user.id).limit(10);
  newReels = tab === 'reels' ? 0 : clips.data?.length || 0;
  paintBadges();
  if (!notes.error) clearAlerts(notes.data).catch(() => {});
}
// Removes alerts from the phone's notification bar once what they are about has been seen.
async function clearAlerts(unseen) {
  const worker = await navigator.serviceWorker?.getRegistration();
  const keep = new Set(unseen.map(n => `${n.type}:${n.ref}`));
  for (const shown of await worker?.getNotifications() || []) if (!keep.has(shown.tag)) shown.close();
}
async function markRead(filter) {
  // Nothing counts as seen while the app is in the background.
  if (document.hidden) return;
  const { error } = await filter(db.from('notifications').update({ read: true }).eq('read', false));
  if (!error) await refreshCounts();
}
const FOLLOWING = ['follow', 'newpost', 'newreel'];
const TEXT = { message: 'sent you a message', squad: 'added you to a squad', like: 'liked your reel',
  comment: 'commented on your reel', tournament: 'updated a tournament you joined', report: 'reported a player', follow: 'started following you', newpost: 'shared a new post', newreel: 'shared a new reel', request: 'invited you to play', accepted: 'accepted your invite', call: 'called you' };
async function showAlerts(mine) {
  const notes = await run(db.from('notifications').select('id,type,ref,read,actor,created_at,profiles!notifications_actor_fkey(username)')
    .order('created_at', { ascending: false }).limit(40));
  const ids = notes.filter(n => n.type === 'request' || n.type === 'accepted').map(n => n.ref);
  const requests = ids.length ? await run(db.from('play_requests').select('id,game,status').in('id', ids)) : [];
  // Offer notifications here too, until the player has answered.
  const offer = pushable && Notification.permission === 'default' ? await pushCard() : '';
  if (mine !== turn) return;
  screen(t('Notifications'), offer + (newReels ? `<div class="card new"><p>${t('New reels to watch')}</p><button class="btn" data-a="tab" data-v="reels">${t('Watch')}</button></div>` : '') +
    (notes.map(n => {
      const request = requests.find(r => String(r.id) === n.ref), name = esc(n.profiles.username);
      const go = FOLLOWING.includes(n.type) ? `<button class="btn" data-a="profile" data-v="${n.actor}">${t('View profile')}</button>`
        : n.type === 'report' ? `<button class="btn" data-a="tab" data-v="mod">${t('Open moderation')}</button>`
        : n.type === 'message' || n.type === 'squad' || n.type === 'call' ? `<button class="btn" data-a="openchat" data-v="${esc(n.ref)}">${t('Open chat')}</button>`
        : n.type === 'like' || n.type === 'comment' ? `<button class="btn" data-a="openreel" data-v="${esc(n.ref)}">${t('See reel')}</button>`
        : n.type === 'tournament' ? `<button class="btn" data-a="opencup" data-v="${esc(n.ref)}">${t('View tournament')}</button>`
        : n.type === 'accepted' ? `<button class="btn" data-a="dm" data-v="${n.actor}">${t('Message')}</button>`
        : request?.status === 'pending' ? `<button class="btn" data-a="answer" data-v="${n.ref}" data-s="accepted" data-from="${n.actor}">${t('Accept')}</button><button class="ghost" data-a="answer" data-v="${n.ref}" data-s="declined">${t('Decline')}</button>`
        : `<span class="mut">${esc(t(request?.status || ''))}</span>`;
      return `<article class="card ${n.read ? '' : 'new'}"><p><b>@${name}</b> ${t(TEXT[n.type])}${request ? ' · ' + esc(request.game) : ''}</p><p class="mut">${new Date(n.created_at).toLocaleString(locale())}</p><div class="row">${go}</div></article>`;
    }).join('') || `<p class="card mut">${t('Nothing yet.')}</p>`));
  await markRead(q => q.lte('id', Math.max(0, ...notes.map(n => n.id))));
}

const actions = {
  async install() {
    if (installPrompt) {
      // The browser allows each prompt to be shown only once.
      const prompt = installPrompt; installPrompt = null;
      prompt.prompt();
      await prompt.userChoice;
      return false;
    }
    const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const steps = apple
      ? ['Open this page in Safari.', 'Tap the Share button.', 'Tap Add to Home Screen, then Add.']
      : ['Open this page in Chrome.', 'Tap the ⋮ menu.', 'Tap Add to Home screen or Install app.'];
    openDialog(`<b>${t('Install app')}</b><ol>${steps.map(step => `<li>${t(step)}</li>`).join('')}</ol>
      <p class="mut">${t('Already installed? Open it from your home screen.')}</p><button type="button" class="ghost" data-a="close">${t('Close')}</button>`);
    return false;
  },
  notnow() { hideInstall(); $('.install')?.remove(); return false; },
  lang() {
    openDialog(`<b>🌍 ${t('Choose language')}</b><div class="langs">${Object.entries(LANGS).map(([code, l]) =>
      `<button type="button" class="ghost" data-a="setlang" data-v="${code}" lang="${code}" dir="auto" aria-pressed="${code === lang}">${l.name}${code === lang ? ' ✓' : ''}</button>`).join('')}</div>
      <button type="button" class="link" data-a="close">${t('Close')}</button>`);
    return false;
  },
  setlang(code) {
    lang = code;
    saveLanguage();
    dialog.close();
    if (user) return;
    // The sign-in screen is rebuilt, so keep what was already typed.
    const typed = [...document.querySelectorAll('[data-f=auth] input')].map(i => [i.name, i.value, i.checked]);
    authScreen();
    for (const [name, value, checked] of typed) Object.assign($(`[data-f=auth] [name=${name}]`), name === 'agree' ? { checked } : { value });
    return false;
  },
  eye(v, el) {
    const input = el.parentElement.querySelector('input'), show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.setAttribute('aria-pressed', show);
    el.setAttribute('aria-label', t(show ? 'Hide password' : 'Show password'));
    return false;
  },
  newstory() {
    openDialog(`<form data-f="story"><b>${t('Add to your story')}</b>
      <textarea name="body" maxlength="200" placeholder="${t("What's your status?")}"></textarea>
      <label class="mut">${t('Photo (optional)')}<input type="file" name="photo" accept="image/*"></label>
      <p class="mut">${t('Disappears from the app after 24 hours.')}</p>
      <button class="btn">${t('Post')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  story(v) { openStories(v); return false; },
  closestory() { viewer.close(); return false; },
  async storyreport(v, el) { viewer.close(); return actions.player(v, el); },
  async delstory(v) {
    pauseStory();
    if (!confirm(t('Delete this story?'))) { resumeStory(); return false; }
    const item = stories.find(s => String(s.id) === v);
    if (item.path) await run(db.storage.from('stories').remove([item.path]));
    await run(db.from('stories').delete().eq('id', v));
    stories = stories.filter(s => s !== item);
    viewer.close();
  },
  opencup(v) { tab = 'events'; cup = v; },
  host() {
    openDialog(`<form data-f="cup"><b>${t('Host a tournament')}</b>
      <input name="name" minlength="3" maxlength="60" placeholder="${t('Tournament name')}" required>
      <select name="game" aria-label="${t('Game')}">${GAMES.map(g => `<option>${g}</option>`).join('')}</select>
      <label class="mut">${t('Date and time')}<input type="datetime-local" name="starts_at" required></label>
      <label class="mut">${t('Maximum players')}<input type="number" name="max_players" min="2" max="64" value="8" required></label>
      <textarea name="details" maxlength="300" placeholder="${t('Match rules, how long players have, how to report scores')}"></textarea>
      <p class="mut">${t('Knockout format. Free entry only, with no betting or cash prizes.')}</p>
      <button class="btn">${t('Create')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  async joincup() { await run(db.rpc('join_tournament', { t: cup })); },
  async leavecup() { await run(db.from('tournament_entries').delete().match({ tournament_id: cup, user_id: user.id })); },
  async startcup() { if (!confirm(t('Close registration and draw the matches?'))) return false; await run(db.rpc('start_tournament', { t: cup })); },
  async winner(v, el) { if (!confirm(t('Record {name} as the winner? This cannot be undone.', { name: el.dataset.n }))) return false; await run(db.rpc('set_winner', { match: v, player: el.dataset.p })); },
  async delcup() { if (!confirm(t('Delete this tournament for everyone?'))) return false; await run(db.from('tournaments').delete().eq('id', cup)); cup = null; },
  async google() {
    if (!$('[data-f=auth] [name=agree]').checked) throw new Error('Tick the box to confirm your age and accept the rules.');
    // Remembered so that a failed return from Google gets the right message.
    try { sessionStorage.setItem('google', '1'); } catch {}
    await run(db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } }));
    return false;
  },
  async forgot() {
    const email = $('[name=email]').value.trim();
    if (!email) { alert(t('Type your email in the box first, then tap Forgot password.')); return false; }
    await run(db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
    alert(t('If that email has an account, a reset link is on its way. Check your spam folder too.'));
    return false;
  },
  async invite(v, el) {
    const { error } = await db.from('play_requests').insert({ receiver: v, game: el.dataset.g });
    if (error && error.code !== '23505') throw error;
    alert(t(error ? 'You already have an invite waiting with this player.' : 'Invite sent.'));
    return false;
  },
  async answer(v, el) {
    await run(db.from('play_requests').update({ status: el.dataset.s }).eq('id', v));
    if (el.dataset.s === 'accepted') await actions.dm(el.dataset.from);
  },
  async openchat(v) {
    const c = await run(db.from('chats').select('id,name,is_group,chat_members(user_id,profiles(username,avatar_path))').eq('id', v).single());
    chat = { id: c.id, name: title(c), group: c.is_group, other: other(c), photo: photoOf(c) };
  },
  async openreel(v) {
    tab = 'reels';
    await show();
    const button = document.querySelector(`[data-a=comments][data-v="${v}"]`);
    button?.closest('.reel').scrollIntoView();
    return false;
  },
  tab: v => { tab = v; cup = null; trail = []; cameFrom = null; },
  chatprofile(v) { cameFrom = chat; chat = null; actions.profile(v); },
  back: () => {
    if (chat) chat = null;
    else if (tab === 'player' && cameFrom) { chat = cameFrom; cameFrom = null; tab = trail.pop() || 'chats'; }
    else if (tab === 'player' || tab === 'search' || tab === 'board') tab = trail.pop() || 'find';
    else if (tab === 'settings') tab = 'me';
    else cup = null;
  },
  board() { trail.push(tab); tab = 'board'; },
  settings() { tab = 'settings'; $('#main').scrollTop = 0; },
  // Applied on the spot, so the page does not jump while someone is trying things out.
  look(value, el) {
    setPref(el.dataset.k, value);
    document.querySelectorAll(`[data-a=look][data-k="${el.dataset.k}"]`).forEach(x => x.setAttribute('aria-pressed', x === el));
    return false;
  },
  resetlook() { resetLook(); },
  search() { trail.push(tab); tab = 'search'; seek = ''; },
  profile(v) { trail.push(tab); viewing = v; tab = 'player'; $('#main').scrollTop = 0; },
  async copy(v, el) {
    try { await navigator.clipboard.writeText(v); el.textContent = t('Copied ✓'); } catch { prompt(t('Copy the ID:'), v); }
    return false;
  },
  open: (v, el) => { chat = { id: v, name: el.dataset.n, group: el.dataset.g === 'true', other: el.dataset.o, photo: el.dataset.photo }; },
  async dm(v, el) {
    const id = await run(db.rpc('create_dm', { other: v }));
    const p = await run(db.from('profiles').select('username,avatar_path').eq('id', v).single());
    chat = { id, name: '@' + p.username, group: false, other: v, photo: p.avatar_path };
  },
  async nophoto() { if (!confirm(t('Remove your photo?'))) return false; await setPhoto(null); },
  viewphoto(v) {
    openDialog(`<img class="full" src="${esc(avatarUrl(v))}" alt=""><button type="button" class="ghost" data-a="close">${t('Close')}</button>`);
    return false;
  },
  async editpost(v) {
    const post = await run(db.from('posts').select('body').eq('id', v).single());
    openDialog(`<form data-f="editpost" data-id="${esc(v)}"><b>${t('Edit post')}</b><textarea name="body" maxlength="500" required>${esc(post.body)}</textarea>
      <button class="btn">${t('Save')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  async editclip(v) {
    const clip = await run(db.from('clips').select('caption').eq('id', v).single());
    openDialog(`<form data-f="editclip" data-id="${esc(v)}"><b>${t('Edit caption')}</b><input name="caption" maxlength="150" value="${esc(clip.caption)}">
      <button class="btn">${t('Save')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  async delpost(v) { if (!confirm(t('Delete this post?'))) return false; await run(db.from('posts').delete().eq('id', v)); },
  async leave() { dialog.close(); if (!confirm(t('Leave this squad?'))) return false; await run(db.from('chat_members').delete().match({ chat_id: chat.id, user_id: user.id })); chat = null; },
  async player(v, el) {
    dialog.close();
    const reason = prompt(t('Report @{name}? Say what happened, or leave empty to skip.', { name: el.dataset.n }));
    if (reason === null) return false;
    if (reason.trim()) await run(db.from('reports').insert({ reported: v, reason: ((el.dataset.about || '') + reason.trim()).slice(0, 500) }));
    if (confirm(t('Also block @{name}?', { name: el.dataset.n }))) { await run(db.from('blocks').insert({ blocked: v })); chat = null; }
  },
  upload() {
    openDialog(`<form data-f="clip"><b>${t('Share a highlight')}</b>
      <input type="file" name="video" accept="video/mp4,video/webm" required>
      <select name="game" aria-label="${t('Game')}">${GAMES.map(g => `<option>${g}</option>`).join('')}</select>
      <input name="caption" maxlength="150" placeholder="${t('Caption')}">
      <p class="mut">${t("MP4 or WebM, up to 10 MB (a short clip). Anyone with the video's link can watch it.")} ${t('You can keep up to 5 reels.')}</p>
      <button class="btn">${t('Upload')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  close() { dialog.close(); return false; },
  picker() {
    if ($('.picker')) $('.picker').remove();
    else {
      const panel = Object.assign(document.createElement('div'), { className: 'picker', innerHTML: pickerHtml('emojis') });
      $('#bar').prepend(panel);
      $('#main').scrollTop = $('#main').scrollHeight;
    }
    return false;
  },
  pickertab(tab) { $('.picker').innerHTML = pickerHtml(tab); return false; },
  emoji(v) {
    const box = $('#text');
    // The box is not focused, so the phone keyboard does not jump up over the emojis.
    if (box.value.length + v.length <= box.maxLength) box.setRangeText(v, box.selectionStart, box.selectionEnd, 'end');
    return false;
  },
  async sendsticker(id) {
    const to = chat.id;
    $('.picker')?.remove();
    await run(db.from('messages').insert(withReply({ chat_id: to, body: `[sticker:${id}]` })));
    sentReply(to);
  },
  async follow(v, el) {
    el.disabled = true;
    const { error } = el.dataset.on === '1'
      ? await db.from('follows').delete().match({ follower: user.id, followed: v })
      : await db.from('follows').insert({ followed: v });
    el.disabled = false;
    if (error && error.code !== '23505') throw error;
  },
  async shareapp() {
    await share(t('Join me on GamersSpot to find players for your games:'), APP_URL);
    return false;
  },
  async shareprofile(v) {
    await share(v === me.username ? t('Find me on GamersSpot:') : t('Check out @{name} on GamersSpot:', { name: v }), APP_URL + '?u=' + v);
    return false;
  },
  msgmenu(v, el) {
    openDialog(`<div class="reacts">${REACTIONS.map(e => `<button type="button" data-a="react" data-v="${e}" data-m="${esc(v)}">${e}</button>`).join('')}</div>
      <div class="menu"><button type="button" class="ghost" data-a="reply" data-v="${esc(v)}">↩ ${t('Reply')}</button>${el.dataset.mine === 'true' ? `<button type="button" class="ghost" data-a="delmsg" data-v="${esc(v)}" data-path="${esc(el.dataset.path)}">${t('Delete for everyone')}</button>` : ''}<button type="button" class="ghost" data-a="hidemsg" data-v="${esc(v)}">${t('Delete for me')}</button><button type="button" class="link" data-a="close">${t('Cancel')}</button></div>`);
    return false;
  },
  async react(v, el) { dialog.close(); await run(db.rpc('react', { p_message: Number(el.dataset.m), p_emoji: v })); },
  reply(v) {
    dialog.close();
    const message = $(`#main .m[data-id="${Number(v)}"]`);
    if (!message) return false;
    replyTo = { id: Number(v), chat: chat.id, name: message.classList.contains('me') ? me.username : message.querySelector(':scope > [data-a=player]')?.dataset.n || chat.name.slice(1), text: message.dataset.text };
    paintReply();
    $('#text')?.focus();
    return false;
  },
  noreply() { replyTo = null; paintReply(); return false; },
  // Goes to the message that was quoted.
  jump(v) {
    const message = $(`#main .m[data-id="${Number(v)}"]`);
    if (!message) return false;
    message.scrollIntoView({ block: 'center', behavior: 'smooth' });
    message.classList.add('flash');
    setTimeout(() => message.classList.remove('flash'), 1500);
    return false;
  },
  async hidemsg(v) { dialog.close(); await run(db.rpc('hide_message', { p_message: Number(v) })); },
  async chatmenu() {
    // Someone already blocked is offered the way back instead.
    const blocked = !chat.group && (await run(db.from('blocks').select('blocked').eq('blocked', chat.other))).length > 0;
    openDialog(`<b>${esc(chat.name)}</b><div class="menu"><button type="button" class="ghost" data-a="clearchat">${t('Delete chat')}</button>${chat.group
      ? `<button type="button" class="ghost" data-a="leave">${t('Leave')}</button>`
      : blocked ? `<button type="button" class="ghost" data-a="unblock" data-v="${chat.other}">${t('Unblock')}</button>`
      : `<button type="button" class="ghost" data-a="player" data-v="${chat.other}" data-n="${esc(chat.name.slice(1))}">${t('Report or block')}</button>`}<button type="button" class="link" data-a="close">${t('Cancel')}</button></div>`);
    return false;
  },
  // A tap on someone's picture in chats shows it large.
  face(v, el) {
    const { p: path, n: name } = el.dataset;
    openDialog(`<div class="faceview">${path ? `<img class="full" src="${esc(avatarUrl(path))}" alt="">` : avatar('', name, 200)}<b>@${esc(name)}</b></div>
      <div class="menu"><button type="button" class="ghost" data-a="faceprofile" data-v="${esc(v)}">${t('View profile')}</button><button type="button" class="link" data-a="close">${t('Close')}</button></div>`);
    return false;
  },
  faceprofile(v) { dialog.close(); chat = null; actions.profile(v); },
  async clearchat() {
    dialog.close();
    if (!confirm(t('Delete this chat for you? The others keep their copy.'))) return false;
    await run(db.rpc('clear_chat', { p_chat: chat.id }));
    chat = null; tab = 'chats';
  },
  async delmsg(v, el) {
    dialog.close();
    if (!confirm(t('Delete this message for everyone in the chat?'))) return false;
    // The photo goes first, so it is never left stored without its message.
    if (el.dataset.path) await run(db.storage.from('chat').remove([el.dataset.path]));
    await run(db.from('messages').delete().eq('id', v));
  },
  photo(v) {
    openDialog(`<img class="full" src="${esc(links.get(v)?.url || '')}" alt="${t('Photo')}"><button type="button" class="ghost" data-a="close">${t('Close')}</button>`);
    return false;
  },
  sound(v, el) {
    muted = !muted;
    document.querySelectorAll('.reel video').forEach(x => { x.muted = muted; });
    document.querySelectorAll('[data-a=sound]').forEach(x => { x.textContent = muted ? '🔇' : '🔊'; });
    return false;
  },
  async like(v, el) {
    const liked = el.dataset.on === '1';
    el.disabled = true;
    try {
      await run(liked ? db.from('clip_likes').delete().match({ clip_id: v, user_id: user.id }) : db.from('clip_likes').insert({ clip_id: v }));
      const count = Number(el.dataset.count) + (liked ? -1 : 1);
      el.dataset.on = liked ? '0' : '1'; el.dataset.count = count;
      el.textContent = `${liked ? '🤍' : '❤️'} ${count}`;
    } finally { el.disabled = false; }
    return false;
  },
  async comments(v) { await showComments(v); return false; },
  async delcomment(v, el) { await run(db.from('clip_comments').delete().eq('id', v)); await showComments(el.dataset.clip); return false; },
  async delclip(v, el) {
    if (!confirm(t('Delete this clip?'))) return false;
    await run(db.from('clips').delete().eq('id', v));
    await run(db.storage.from('clips').remove([el.dataset.path]));
  },
  async unblock(v) { dialog.close(); await run(db.from('blocks').delete().eq('blocked', v)); },
  async pushon() {
    // The permission question must come first, while the tap still counts.
    if (await Notification.requestPermission() !== 'granted') return;
    await loadPushKey();
    if (!pushKey) throw new Error('Notifications are not set up yet. Try again in a moment.');
    const worker = await navigator.serviceWorker.ready;
    await (await worker.pushManager.getSubscription())?.unsubscribe();
    const bytes = Uint8Array.from(atob(pushKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    await savePush(await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }));
  },
  async pushoff() { await stopPush(); },
  async modview(v, el) { await showPlayerContent(v, el.dataset.n); return false; },
  async moddelete(v, el) {
    const { kind, path, player, n } = el.dataset;
    if (!confirm(t('Delete this {kind}?', { kind: t(kind) }))) return false;
    if (path) await run(db.storage.from(BUCKET[kind]).remove([path]));
    await run(db.rpc('mod_delete', { kind, item: Number(v), player }));
    await showPlayerContent(player, n);
    return false;
  },
  async modban(v, el) {
    if (!confirm(t('Suspend @{name}? Their posts, reels, stories and comments will be deleted.', { name: el.dataset.n }))) return false;
    await removeFiles(v);
    await run(db.rpc('mod_ban', { player: v }));
  },
  async modunban(v) { await run(db.rpc('mod_unban', { player: v })); },
  async moddismiss(v) { await run(db.rpc('mod_dismiss', { report: Number(v) })); },
  feedback() {
    openDialog(`<form data-f="feedback"><b>${t('Send feedback')}</b><textarea name="body" maxlength="1000" rows="5" placeholder="${t('Tell us what is broken or what you would like to see.')}" required></textarea>
      <button class="btn">${t('Send')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  async feedbackdone(v) { await run(db.from('feedback').delete().eq('id', Number(v))); },
  askdelete() {
    openDialog(`<form data-f="delete"><b>${t('Delete your account?')}</b>
      <p class="mut">${t('This permanently removes your profile, posts, reels, stories, messages, one-to-one chats and tournaments you host. It cannot be undone.')}</p>
      ${hasPassword() ? passwordField('Enter your password to confirm', 'current-password') : `<input name="username" placeholder="${t('Type your username to confirm')}: ${esc(me.username)}" autocomplete="off" autocapitalize="none" required>`}
      <button class="btn">${t('Delete my account')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
    return false;
  },
  async signout() {
    // So this phone stops getting the signed-out player's alerts.
    try { await stopPush(); } catch {}
    await db.auth.signOut(); return false;
  }
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  try { if (await actions[el.dataset.a](el.dataset.v, el) !== false) await show(); } catch (err) { oops(err); }
});
// Typing again puts the emoji panel away, to leave room for the keyboard.
document.addEventListener('focusin', e => { if (e.target.id === 'text') $('.picker')?.remove(); });
// A chosen photo is shown first, so nothing is sent by accident.
document.addEventListener('change', e => {
  if (e.target.id !== 'pick' || !e.target.files[0] || !chat) return;
  picked = { file: e.target.files[0], chat: chat.id };
  e.target.value = '';
  const preview = URL.createObjectURL(picked.file);
  openDialog(`<form data-f="photo"><b>${t('Send this photo?')}</b><img class="full" src="${preview}" alt="${t('Chosen photo')}">
    <input name="caption" maxlength="300" placeholder="${t('Add a caption (optional)')}" autocomplete="off">
    <button class="btn">${t('Send')}</button><button type="button" class="ghost" data-a="close">${t('Cancel')}</button></form>`);
});
document.addEventListener('change', e => { if (e.target.id === 'saver') setPref('saver', e.target.checked); });
document.addEventListener('change', e => {
  if (e.target.id !== 'receipts') return;
  try { localStorage.setItem('noReceipts:' + user.id, e.target.checked ? '0' : '1'); } catch {}
});
document.addEventListener('change', e => {
  if (e.target.id !== 'showonline') return;
  try { localStorage.setItem('hideOnline:' + user.id, e.target.checked ? '0' : '1'); } catch {}
  shareStatus();
});
document.addEventListener('change', e => {
  if (e.target.id === 'boardgame') { boardGame = e.target.value; show().catch(oops); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'who') { onlyFollowed = e.target.value === 'followed'; show().catch(oops); }
});
document.addEventListener('change', e => { if (e.target.id === 'game') { game = e.target.value; if (game !== 'All') postGame = game; show().catch(oops); }
  if (e.target.id === 'postgame') postGame = e.target.value;
});
document.addEventListener('input', e => {
  if (e.target.name === 'username') e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (e.target.id === 'text' && e.target.value) sayTyping();
  if (e.target.id === 'seek') {
    e.target.value = seek = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
    findPlayers().catch(oops);
  }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, f = Object.fromEntries(new FormData(form)), button = e.submitter;
  if (button) button.disabled = true;
  try {
    if (form.dataset.f === 'auth') {
      if (!f.agree) throw new Error('Tick the box to confirm your age and accept the rules.');
      const cred = { email: f.email, password: f.password };
      if (button.value === 'up') {
        const data = await run(db.auth.signUp(cred));
        if (!data.session) alert(t('Check your email to confirm your account, then sign in.'));
      } else await run(db.auth.signInWithPassword(cred));
      return;
    }
    if (form.dataset.f === 'delete') {
      if (hasPassword()) {
        const { error } = await db.auth.signInWithPassword({ email: user.email, password: f.password });
        if (error) throw new Error('That password is not right.');
      } else if (f.username.trim().toLowerCase() !== me.username) throw new Error('That username does not match.');
      await deleteAccount();
      return;
    }
    if (form.dataset.f === 'newpass') {
      await run(db.auth.updateUser({ password: f.password }));
      recovering = false;
      history.replaceState(null, '', location.pathname);
      alert(t('Password changed.'));
    }
    if (form.dataset.f === 'profile') {
      const row = { username: f.username, bio: f.bio, ...Object.fromEntries(Object.values(GAME_IDS).map(column => [column, f[column].trim()])) };
      const isNew = !me;
      me = await run((me ? db.from('profiles').update(row).eq('id', user.id) : db.from('profiles').insert({ id: user.id, ...row })).select().single());
      if (isNew) { startPresence(); await show(); await openShared(); return; }
      alert(t('Profile saved ✓'));
    }
    if (form.dataset.f === 'editpost') {
      if (!f.body.trim()) throw new Error('Write something first.');
      await run(db.from('posts').update({ body: f.body.trim() }).eq('id', form.dataset.id));
      dialog.close();
    }
    if (form.dataset.f === 'editclip') {
      const caption = f.caption.trim(), id = form.dataset.id;
      await run(db.from('clips').update({ caption }).eq('id', id));
      // Only the text is changed, so the reel keeps playing where it is.
      const line = document.querySelector(`[data-caption="${id}"]`);
      if (line && line.textContent !== caption) {
        line.textContent = caption;
        document.querySelector(`[data-edited="${id}"]`).textContent = t('edited');
      }
      dialog.close();
      return;
    }
    if (form.dataset.f === 'post') {
      await run(db.from('posts').insert({ game: postGame, body: f.body.trim() }));
      if (game !== postGame) game = 'All';
      form.reset();
    }
    if (form.dataset.f === 'squad') {
      const usernames = f.players.toLowerCase().split(',').map(s => s.trim().replace(/^@/, '')).filter(Boolean);
      const id = await run(db.rpc('create_squad', { squad_name: f.name, usernames }));
      chat = { id, name: f.name, group: true, other: '' };
    }
    if (form.dataset.f === 'comment') {
      await run(db.from('clip_comments').insert({ clip_id: form.dataset.clip, body: f.body.trim() }));
      await showComments(form.dataset.clip);
      return;
    }
    if (form.dataset.f === 'clip') {
      const file = f.video;
      if (!['video/mp4', 'video/webm'].includes(file.type)) throw new Error('Choose an MP4 or WebM video.');
      if (file.size > 10 * 1024 * 1024) throw new Error('That video is over 10 MB. Trim it or lower the quality.');
      if (button) button.textContent = t('Uploading…');
      const path = `${user.id}/${Date.now()}.${file.type === 'video/webm' ? 'webm' : 'mp4'}`;
      await upload('clips', path, file, { contentType: file.type, cacheControl: '31536000' }, 'You can keep up to 5 reels. Delete one to upload another.');
      try { await run(db.from('clips').insert({ game: f.game, caption: f.caption.trim(), path })); }
      catch (err) { await db.storage.from('clips').remove([path]); throw err; }
      dialog.close();
    }
    if (form.dataset.f === 'cup') {
      const row = await run(db.from('tournaments').insert({ name: f.name.trim(), game: f.game, details: f.details.trim(),
        starts_at: new Date(f.starts_at).toISOString(), max_players: Number(f.max_players) }).select('id').single());
      dialog.close();
      cup = row.id;
    }
    if (form.dataset.f === 'story') {
      const body = f.body.trim(), file = f.photo;
      if (!body && !file.size) throw new Error('Write something or choose a photo.');
      let path = null;
      if (file.size) {
        path = `${user.id}/${Date.now()}.jpg`;
        await upload('stories', path, await shrink(file), { contentType: 'image/jpeg' }, 'You have too many story photos. Delete one or try again later.');
      }
      const { error } = await db.from('stories').insert({ body, path });
      if (error) { if (path) await db.storage.from('stories').remove([path]); throw error; }
      dialog.close();
    }
    if (form.dataset.f === 'storyreply') {
      const id = await run(db.rpc('create_dm', { other: form.dataset.to }));
      const { about, path } = form.dataset;
      const message = { chat_id: id, body: `↩ ${about ? t('Story reply to "{about}"', { about }) : t('Story reply')}: ${f.body.trim()}` };
      if (path) message.story_path = path;
      await run(db.from('messages').insert(message));
      viewer.close();
      alert(t('Reply sent. You will find it in Chats.'));
    }
    if (form.dataset.f === 'photo') {
      if (button) button.textContent = t('Sending…');
      const path = `${user.id}/${picked.chat}/${Date.now()}.jpg`;
      await upload('chat', path, await shrink(picked.file), { contentType: 'image/jpeg' }, 'The photo could not be sent. The limit is 60 chat photos and voice notes a day.');
      const { error } = await db.from('messages').insert(withReply({ chat_id: picked.chat, body: f.caption.trim() || PHOTO, photo_path: path }));
      if (!error) sentReply(picked.chat);
      if (error) { await db.storage.from('chat').remove([path]); throw error; }
      picked = null;
      dialog.close();
    }
    if (form.dataset.f === 'voice') {
      if (button) button.textContent = t('Sending…');
      await sendNote(note);
      dialog.close();
    }
    if (form.dataset.f === 'feedback') {
      if (!f.body.trim()) throw new Error('Write something first.');
      await run(db.from('feedback').insert({ body: f.body.trim() }));
      dialog.close();
      alert(t('Thank you. Your feedback was sent.'));
    }
    if (form.dataset.f === 'msg') {
      const to = chat.id;
      await run(db.from('messages').insert(withReply({ chat_id: to, body: f.body.trim() })));
      sentReply(to);
      $('#text').value = '';
    }
    await show();
  } catch (err) {
    oops(err.code === '23505' ? { message: 'That username is taken.' } : err);
  } finally {
    if (button) { button.disabled = false; if (button.textContent === t('Uploading…')) button.textContent = t('Upload'); if (button.textContent === t('Sending…')) button.textContent = t('Send'); }
  }
});

async function signedIn(session) {
  const next = session?.user || null;
  if (next?.id === user?.id && next) return;
  user = next; me = null; status = {}; chat = null; cup = null; tab = 'find'; trail = [];
  if (channel) { db.removeChannel(channel); channel = null; }
  stopStatus();
  if (call) finishCall(call);
  if (user) {
    me = await run(db.from('profiles').select().eq('id', user.id).maybeSingle());
    // If this cannot be read, the app works as for any player.
    status = (await db.rpc('my_status')).data || {};
    const refresh = () => { if (chat || (tab === 'chats' && !document.activeElement.matches('input'))) show().catch(oops); };
    const newPost = () => { if (!chat && tab === 'find') show().catch(oops); };
    const cupChange = () => { if (!chat && tab === 'events' && !dialog.open) show().catch(oops); };
    channel = db.channel('live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tournament_entries' }, cupChange)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tournament_matches' }, cupChange)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, () => {
        if (chat) markRead(q => q.eq('ref', chat.id));
        else if (tab === 'alerts') show().catch(oops);
        else refreshCounts();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter: `callee=eq.${user.id}` }, () => lookForCalls().catch(oops))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, newPost)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stories' }, newPost)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_members' }, ({ new: row }) => {
        const member = receipts.chat === row.chat_id && receipts.others.find(m => m.user_id === row.user_id);
        if (member) { Object.assign(member, row); paintTicks(); }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, change => {
        const id = (change.new?.message_id ?? change.old?.message_id);
        if (chat && $(`#main .m[data-id="${Number(id)}"]`)) show().catch(oops);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, change => {
        if (change.new?.sender !== user.id) sayDelivered();
        forget();  // the message has arrived, so its writer is no longer typing
        refresh(change);
      })
      // A deleted message disappears from the other players' screens too.
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, refresh)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_members', filter: `user_id=eq.${user.id}` }, refresh)
      .subscribe();
    // Private live channels need the signed-in player's token.
    await db.realtime?.setAuth?.();
    startPresence();
    sayDelivered();
    await refreshCounts();
    // Keeps the saved phone address up to date.
    if (pushable && Notification.permission === 'granted') pushSubscription().then(sub => sub && savePush(sub)).catch(() => {});
  }
  await show();
  const tapped = location.hash.startsWith('#open=') && decodeURIComponent(location.hash.slice(6)).split(':');
  if (tapped && user && me) {
    history.replaceState(null, '', location.pathname);
    await openNote({ type: tapped[0], ref: tapped[1] });
  }
  if (user && me && !status.banned) await openShared();
  await lookForCalls();
}

if (!window.supabase || CONFIG.url.includes('YOUR-PROJECT')) {
  screen('GamersSpot', `<p class="card">${window.supabase ? 'Add your Supabase URL and publishable key to config.js.' : 'Could not load. Check your internet connection and reload.'}</p>`, { nav: false });
} else {
  db = window.supabase.createClient(CONFIG.url, CONFIG.key);
  let fromGoogle = false;
  try { fromGoogle = !!sessionStorage.getItem('google'); sessionStorage.removeItem('google'); } catch {}
  const failed = /[#?&]error(_code)?=/.test(location.search + location.hash);
  if (failed && fromGoogle) { history.replaceState(null, '', location.pathname); alert(t('Google sign-in did not finish. Please try again.')); }
  else if (location.hash.includes('error_code=')) alert(t('That email link has expired or was already used. Ask for a new one.'));
  authScreen();
  // setTimeout avoids calling Supabase from inside its own auth callback.
  db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    setTimeout(() => signedIn(session).then(() => { if (recovering) return show(); }).catch(oops));
  });
}
document.addEventListener('visibilitychange', () => {
  shareStatus();
  if (document.hidden || !user || !me) return;
  lookForCalls().catch(oops);
  sayDelivered();
  if (chat) { sayRead(chat.id); markRead(q => q.eq('ref', chat.id)); } else refreshCounts();
});
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('message', e => {
    if (!e.data.shown) return openNote(e.data).catch(oops);
    // An alert arrived while the app is running. Clear it if that chat is already on screen.
    if (user && me) chat ? markRead(q => q.eq('ref', chat.id)) : refreshCounts();
  });
}
// Press and hold a message (or right-click it) for its delete options, as in WhatsApp.
let hold = null, justHeld = false;
const HOLDABLE = '#main .m, #main .item[data-a=open]';  // a message, or a chat in the list
const dropHold = () => { clearTimeout(hold?.timer); hold = null; };
function openHeld(message) {
  dropHold();
  if (dialog.open) return;
  if (message.classList.contains('item')) {
    justHeld = true;
    navigator.vibrate?.(30);
    return actions.chatrow(message).catch(oops);
  }
  const more = message.querySelector('.more');
  if (!more) return;
  justHeld = true;
  navigator.vibrate?.(30);
  actions.msgmenu(more.dataset.v, more);
}
document.addEventListener('pointerdown', e => {
  justHeld = false;
  dropHold();
  const message = e.target.closest(HOLDABLE);
  // A voice note's own controls are left alone, so its slider can still be dragged.
  if (!message || e.button || e.target.closest('audio,.more,.reactions')) return;
  hold = { x: e.clientX, y: e.clientY, timer: setTimeout(() => openHeld(message), 500) };
});
// Moving the finger means scrolling, not holding.
document.addEventListener('pointermove', e => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) dropHold(); });
document.addEventListener('pointerup', dropHold);
document.addEventListener('pointercancel', dropHold);
document.addEventListener('contextmenu', e => {
  const message = e.target.closest(HOLDABLE);
  if (!message || e.target.closest('audio')) return;
  e.preventDefault();
  openHeld(message);
});
// Lifting the finger after a hold must not also press what was under it, or a button in the menu that
// has just appeared there. The next touch starts afresh; keyboard presses (detail 0) always count.
window.addEventListener('click', e => { if (justHeld && e.detail) { e.preventDefault(); e.stopPropagation(); } justHeld = false; }, true);

// Ticks, replies and reactions in chats.
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
let receipts = { chat: null, others: [] };
let replyTo = null;
const receiptsOn = () => { try { return localStorage.getItem('noReceipts:' + user.id) !== '1'; } catch { return true; } };
// A tick that could not be saved is not worth interrupting anyone for.
async function sayDelivered() { if (user && me) try { await db.rpc('mark_delivered'); } catch {} }
async function sayRead(id) { if (user && me && !document.hidden) try { await db.rpc('mark_chat_read', { p_chat: id, p_receipt: receiptsOn() }); } catch {} }

// One grey tick: sent. Two grey: delivered. Two blue: read. In a squad, it takes everyone.
const TICK = '<svg width="18" height="11" viewBox="0 0 18 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 6l3 3 7-8"/>';
function paintTicks() {
  const reached = (at, field) => receipts.others.length > 0 && receipts.others.every(m => m[field] && new Date(m[field]) >= new Date(at));
  document.querySelectorAll('#main .ticks').forEach(el => {
    const at = el.dataset.at;
    const state = receiptsOn() && reached(at, 'read_at') ? 'read' : reached(at, 'delivered_at') || reached(at, 'read_at') ? 'delivered' : 'sent';
    el.className = 'ticks ' + state;
    el.title = t(state === 'read' ? 'Read' : state === 'delivered' ? 'Delivered' : 'Sent');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', el.title);
    el.innerHTML = TICK + (state === 'sent' ? '' : '<path d="M8 8l1 1 7-8"/>') + '</svg>';
  });
}

// What a quoted message shows in one line.
const quoteText = m => m.voice_path ? m.body : chatPreview(m.body);
function quoteHtml(m, byId) {
  if (!m.reply_to) return '';
  const q = byId.get(m.reply_to);
  return q ? `<button type="button" class="quote" data-a="jump" data-v="${q.id}"><b>@${esc(q.profiles.username)}</b><span>${esc(quoteText(q))}</span></button>`
    : `<div class="quote"><span>${t('Earlier message')}</span></div>`;
}
function reactionsHtml(m) {
  const count = new Map();
  for (const r of m.message_reactions || []) count.set(r.emoji, { n: (count.get(r.emoji)?.n || 0) + 1, mine: count.get(r.emoji)?.mine || r.user_id === user.id });
  return count.size ? `<div class="reactions">${[...count].map(([emoji, r]) => `<button type="button" data-a="react" data-v="${emoji}" data-m="${m.id}" aria-pressed="${r.mine}">${emoji}${r.n > 1 ? ' ' + r.n : ''}</button>`).join('')}</div>` : '';
}
// The quoted message above the box being typed in.
function paintReply() {
  $('#replybar')?.remove();
  if (!replyTo || replyTo.chat !== chat?.id || !$('#bar .composer')) return;
  $('#bar').insertAdjacentHTML('afterbegin', `<div id="replybar"><div class="quote"><b>@${esc(replyTo.name)}</b><span>${esc(replyTo.text)}</span></div><button type="button" class="ghost" data-a="noreply" aria-label="${t('Cancel')}">✕</button></div>`);
}
const withReply = message => replyTo?.chat === message.chat_id ? { ...message, reply_to: replyTo.id } : message;
function sentReply(id) { if (replyTo?.chat === id) { replyTo = null; paintReply(); } }

// Chats kept at the top of the list, remembered on this device.
function pins() { try { const list = JSON.parse(localStorage.getItem('pins:' + user.id)); return Array.isArray(list) ? list : []; } catch { return []; } }
// Press and hold a chat in the list for what can be done with it.
Object.assign(actions, {
  async chatrow(row) {
    const { v: id, n: name, o: other, g } = row.dataset;
    const group = g === 'true';
    const blocked = !group && (await run(db.from('blocks').select('blocked').eq('blocked', other))).length > 0;
    const button = (action, label, extra = '') => `<button type="button" class="ghost" data-a="${action}" data-v="${esc(id)}" ${extra}>${label}</button>`;
    openDialog(`<b>${esc(name)}</b><div class="menu">${button('pinchat', '📌 ' + t(pins().includes(id) ? 'Unpin chat' : 'Pin chat'))}${button('readchat', '✓ ' + t('Mark as read'))}` +
      (group ? button('leavechat', t('Leave')) : button('faceprofile', t('View profile'), `data-v="${esc(other)}"`).replace(`data-v="${esc(id)}" `, '') +
        `<button type="button" class="ghost" data-a="${blocked ? 'unblock' : 'player'}" data-v="${esc(other)}" data-n="${esc(name.slice(1))}">${t(blocked ? 'Unblock' : 'Report or block')}</button>`) +
      button('deletechat', '🗑 ' + t('Delete chat')) + `<button type="button" class="link" data-a="close">${t('Cancel')}</button></div>`);
  },
  pinchat(id) {
    dialog.close();
    const list = pins();
    try { localStorage.setItem('pins:' + user.id, JSON.stringify(list.includes(id) ? list.filter(x => x !== id) : [...list, id])); } catch {}
  },
  async readchat(id) {
    dialog.close();
    await markRead(q => q.eq('ref', id));
    await db.rpc('mark_chat_read', { p_chat: id, p_receipt: receiptsOn() });
  },
  async deletechat(id) {
    dialog.close();
    if (!confirm(t('Delete this chat for you? The others keep their copy.'))) return false;
    await run(db.rpc('clear_chat', { p_chat: id }));
  },
  async leavechat(id) {
    dialog.close();
    if (!confirm(t('Leave this squad?'))) return false;
    await run(db.from('chat_members').delete().match({ chat_id: id, user_id: user.id }));
  },
});

let cameFrom = null;  // the chat to return to after looking at its player's profile
// "Today", "Yesterday" or the date, above the first message of each day.
function dayLabel(m, before) {
  const day = new Date(m.created_at), key = day.toDateString();
  if (before && new Date(before.created_at).toDateString() === key) return '';
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const label = key === new Date().toDateString() ? t('Today') : key === yesterday.toDateString() ? t('Yesterday')
    : day.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
  return `<div class="day">${esc(label)}</div>`;
}

// Ready to play: say so for an hour, and see who else has.
let readyGame = null;
function readyCard(list) {
  if (!Array.isArray(list)) return '';
  const mine = list.find(p => p.id === user.id), others = list.filter(p => p.id !== user.id);
  const top = mine
    ? `<div class="row"><span class="grow">🟢 ${esc(t('You are ready to play {game} until {time}.', { game: mine.game, time: new Date(mine.until).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }))}</span><button type="button" class="ghost" data-a="unready">${t('Stop')}</button></div>`
    : `<div class="row"><select id="readygame" class="grow" aria-label="${t('Game')}">${GAMES.map(g => `<option ${g === (readyGame || postGame) ? 'selected' : ''}>${g}</option>`).join('')}</select><button type="button" class="btn" data-a="ready">🎮 ${t('Ready to play')}</button></div>`;
  return `<div class="card ready">${top}${others.length ? `<div class="readylist">${others.map(p => `<button type="button" data-a="profile" data-v="${p.id}" ${gameColor(p.game)}>${avatar(p.avatar_path, p.username, 44)}<b>@${esc(p.username)}</b><small>${esc(p.game)}</small></button>`).join('')}</div>` : ''}</div>`;
}
Object.assign(actions, {
  async ready() { readyGame = $('#readygame').value; await run(db.rpc('set_ready', { p_game: readyGame })); },
  async unready() { await run(db.rpc('set_ready', { p_game: null })); },
});

// Swipe a message sideways to reply to it (towards the middle of the screen in Arabic too).
let swipe = null;
document.addEventListener('pointerdown', e => {
  const message = e.target.closest('#main .m');
  swipe = message && e.pointerType === 'touch' && !e.target.closest('audio') ? { message, x: e.clientX, y: e.clientY, dx: 0 } : null;
});
document.addEventListener('pointermove', e => {
  if (!swipe) return;
  const dx = (e.clientX - swipe.x) * (rtl() ? -1 : 1), dy = Math.abs(e.clientY - swipe.y);
  if (dy > 30 && dy > dx) { swipe.message.style.translate = ''; swipe = null; return; }  // scrolling
  swipe.dx = Math.max(0, Math.min(dx, 80));
  swipe.message.style.translate = `${swipe.dx * (rtl() ? -1 : 1)}px`;
});
function endSwipe(done) {
  if (!swipe) return;
  const { message, dx } = swipe;
  swipe = null;
  message.style.translate = '';
  if (done && dx > 55) { justHeld = true; navigator.vibrate?.(20); actions.reply(message.dataset.id); }
}
document.addEventListener('pointerup', () => endSwipe(true));
document.addEventListener('pointercancel', () => endSwipe(false));
