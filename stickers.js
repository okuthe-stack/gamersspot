// Emojis and stickers for chats. A sticker travels as a short code in an ordinary message, so it needs
// nothing new in the database. To add one, give it a new code: picture, two colours, and its words.
const STICKERS = {
  gg: ['🤝', '#0b7a5a', '#35b98f', 'GG!'],
  play: ['🎮', '#5b3cc4', '#8e6bff', "Let's play"],
  win: ['🏆', '#b7791f', '#f2b134', 'Winner'],
  luck: ['🍀', '#1f7a3a', '#59c36a', 'Good luck'],
  nice: ['👏', '#c2417a', '#f06ba8', 'Nice one!'],
  fire: ['🔥', '#c0392b', '#ff7a45', 'On fire'],
  goal: ['⚽', '#14639e', '#3ea6e8', 'Goal!'],
  ready: ['🎯', '#8b1e3f', '#d9486c', 'Ready?'],
  rematch: ['⚔️', '#3b4757', '#71859c', 'Rematch?'],
  brb: ['⏳', '#7a5230', '#b9845a', 'Be right back'],
  oops: ['🙈', '#8a6d00', '#d4ac0d', 'Oops!'],
  thanks: ['🙏', '#0f766e', '#2cb9ab', 'Thank you']
};
const EMOJIS = ('😀 😂 🤣 😅 😊 😍 😘 😎 🤩 🥳 😜 🤔 🤫 🙄 😏 😴 😢 😭 😤 😡 🤯 😱 🥶 🥵 😇 🤗 🫡 😬 🙈 💀 👻 🤡 ' +
  '👍 👎 👏 🙌 🤝 🙏 💪 👊 ✌️ 🤞 🤙 👌 👋 🫶 👀 🧠 ❤️ 🧡 💛 💚 💙 💜 🖤 💔 💯 🔥 ⚡ ✨ 🎉 🎊 ' +
  '🎮 🕹️ 📱 🎧 ⚽ 🏀 🥅 🎯 🔫 💣 🗡️ 🛡️ ⚔️ 🏹 🚁 🪂 🚗 🏆 🥇 🥈 🥉 👑 💎 💰 🚀 ⏰ ✅ ❌ ❓ ❗ 🍕 🍔 🥤 ☕ 🌍 🌙').split(' ');

const stickerId = body => { const found = /^\[sticker:(\w+)\]$/.exec(body || ''); return found && Object.hasOwn(STICKERS, found[1]) ? found[1] : ''; };
function stickerArt(id) {
  const [picture, from, to, words] = STICKERS[id];
  return `<span class="sticker" style="background:linear-gradient(135deg,${from},${to})"><i>${picture}</i><span>${t(words)}</span></span>`;
}
const sticker = body => stickerId(body) ? stickerArt(stickerId(body)) : '';
// The line under a name in the list of chats.
function chatPreview(body) {
  if (!body) return t('No messages yet');
  if (body === '📷 Photo') return t('📷 Photo');
  const id = stickerId(body);
  return id ? `${STICKERS[id][0]} ${t('Sticker')}` : [...body].slice(0, 60).join('');
}

// The panel above the message box.
function pickerHtml(tab) {
  const tabs = [['emojis', 'Emojis'], ['stickers', 'Stickers']].map(([key, name]) =>
    `<button type="button" class="ghost ${key === tab ? 'on' : ''}" data-a="pickertab" data-v="${key}">${t(name)}</button>`).join('');
  const items = tab === 'emojis'
    ? EMOJIS.map(e => `<button type="button" data-a="emoji" data-v="${e}">${e}</button>`).join('')
    : Object.keys(STICKERS).map(id => `<button type="button" data-a="sendsticker" data-v="${id}">${stickerArt(id)}</button>`).join('');
  return `<div class="tabs">${tabs}</div><div class="grid ${tab}">${items}</div>`;
}
