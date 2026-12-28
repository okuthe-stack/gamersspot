// Voice and video calls between two players. The sound and picture go straight from phone to phone,
// or through a relay when the networks do not allow that. The database only passes on how to connect.
const callBox = document.body.appendChild(document.createElement('dialog'));
callBox.id = 'call';
callBox.addEventListener('cancel', e => e.preventDefault());

const PUBLIC_SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }, { urls: 'stun:stun.l.google.com:19302' }];
async function callServers() {
  try {
    // The relay needs its own setup. Without it, calls still work on many networks.
    const { data } = await db.functions.invoke('turn');
    if (data?.iceServers) return [].concat(data.iceServers).map(s => ({ ...s, urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) }));
  } catch {}
  return PUBLIC_SERVERS;
}
// Waits until the phone has listed the ways it can be reached, so they can be sent in one go.
const gathered = pc => new Promise(done => {
  if (pc.iceGatheringState === 'complete') return done();
  const limit = setTimeout(done, 4000);
  pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(limit); done(); } });
});

async function callMedia(video, facing = 'user') {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true },
      video: video ? { facingMode: facing, width: { ideal: 640 }, height: { ideal: 480 } } : false });
  } catch {
    throw new Error(video ? 'Allow the camera and microphone to make a video call.' : 'Allow the microphone to make a call.');
  }
}

// Ringing: two short tones and a buzz. Some phones stay silent until the screen has been touched.
let ringer = null, sounds = null;
function ring(on) {
  clearInterval(ringer); ringer = null;
  navigator.vibrate?.(0);
  if (!on) return;
  const beep = () => {
    navigator.vibrate?.([400, 200, 400]);
    try {
      sounds ||= new AudioContext();
      sounds.resume();
      for (const start of [0, 0.5]) {
        const tone = sounds.createOscillator(), volume = sounds.createGain();
        tone.frequency.value = 520; volume.gain.value = 0.15;
        tone.connect(volume).connect(sounds.destination);
        tone.start(sounds.currentTime + start); tone.stop(sounds.currentTime + start + 0.35);
      }
    } catch {}
  };
  beep(); ringer = setInterval(beep, 2500);
}

function drawCall() {
  const c = call;
  callBox.className = c.video ? 'video' : '';
  callBox.innerHTML = `<video class="far" autoplay playsinline></video><video class="near" autoplay playsinline muted hidden></video>
    <div class="who">${avatar(c.photo, c.name, 96)}<b>@${esc(c.name)}</b><p id="callstate" role="status"></p></div>
    <div class="buttons" id="callbuttons"></div>`;
  callBox.showModal();
  callButtons();
}
const callButton = (action, icon, label, extra = '') => `<button type="button" data-a="${action}" class="${extra}"><i>${icon}</i>${t(label)}</button>`;
function callButtons() {
  const c = call;
  $('#callbuttons').innerHTML = c.state === 'incoming'
    ? callButton('callhang', '✖', 'Decline', 'red') + callButton('callanswer', c.video ? '🎥' : '📞', 'Answer', 'green')
    : (c.stream ? callButton('callmute', c.muted ? '🔇' : '🎤', c.muted ? 'Unmute' : 'Mute', c.muted ? 'off' : '') +
        (c.video ? callButton('callcam', '📷', c.blind ? 'Camera on' : 'Camera off', c.blind ? 'off' : '') + callButton('callflip', '🔄', 'Flip') : '') : '') +
      callButton('callhang', '✖', 'End call', 'red');
}
const callSays = text => { const line = $('#callstate'); if (line) line.textContent = text; };

function finishCall(c, message) {
  if (call !== c) return;
  call = null;
  ring(false);
  clearInterval(c.poll); clearInterval(c.clock); clearTimeout(c.limit); clearTimeout(c.lost);
  c.stream?.getTracks().forEach(track => track.stop());
  c.pc?.close();
  callBox.close();
  callBox.innerHTML = '';
  if (message) alert(t(message));
}
async function hangUp(c, message) {
  if (!c || call !== c) return;
  const id = c.id;
  finishCall(c, message);
  if (id) await db.rpc('end_call', { p_call: id });
}

async function connectPhones(c) {
  const pc = c.pc = new RTCPeerConnection({ iceServers: await callServers() });
  c.stream.getTracks().forEach(track => pc.addTrack(track, c.stream));
  pc.ontrack = e => { const far = $('#call .far'); if (far && far.srcObject !== e.streams[0]) { far.srcObject = e.streams[0]; far.play().catch(() => {}); } };
  pc.onconnectionstatechange = () => {
    if (call !== c) return;
    clearTimeout(c.lost);
    if (pc.connectionState === 'connected') {
      ring(false); clearTimeout(c.limit);
      callBox.classList.add('live');
      const started = c.started ||= Date.now();
      clearInterval(c.clock);
      c.clock = setInterval(() => callSays(clock(Math.floor((Date.now() - started) / 1000))), 1000);
    } else if (pc.connectionState === 'failed') hangUp(c, 'The call could not connect. Try another network.').catch(oops);
    else if (pc.connectionState === 'disconnected') c.lost = setTimeout(() => hangUp(c, 'The call was cut off.').catch(oops), 10000);
  };
  return pc;
}
function showNear(c) {
  const near = $('#call .near');
  if (!c.video || !near) return;
  near.hidden = false;
  near.classList.toggle('back', !!c.back);  // only the front camera is shown like a mirror
  near.srcObject = c.stream;
}

// Follows the other side: answered, declined or ended.
function watchCall(c) {
  clearInterval(c.poll);
  c.poll = setInterval(async () => {
    const { data } = await db.from('calls').select('status,answer').eq('id', c.id).maybeSingle();
    if (call !== c || !data) return;
    if (data.status === 'declined') return finishCall(c, 'The call was declined.');
    if (data.status === 'ended' || data.status === 'missed') return finishCall(c);
    if (data.status !== 'active') return;
    if (c.state === 'incoming') return finishCall(c);  // answered on another device
    if (c.state === 'ringing' && data.answer) {
      c.state = 'talking'; ring(false); clearTimeout(c.limit);
      callSays(t('Connecting…'));
      try { await c.pc.setRemoteDescription({ type: 'answer', sdp: data.answer }); }
      catch { return hangUp(c, 'The call could not connect. Try another network.'); }
      c.limit = setTimeout(() => hangUp(c, 'The call could not connect. Try another network.').catch(oops), 30000);
    }
  }, 2000);
}

async function startCall(video) {
  if (call || !chat || chat.group) return;
  if (!window.RTCPeerConnection || !navigator.mediaDevices) throw new Error('This browser cannot make calls.');
  dropNote();
  const c = call = { state: 'starting', video, chat: chat.id, name: chat.name.slice(1), photo: chat.photo };
  drawCall();
  callSays(t('Calling…'));
  try {
    c.stream = await callMedia(video);
    if (call !== c) return c.stream.getTracks().forEach(track => track.stop());
    showNear(c); callButtons();
    const pc = await connectPhones(c);
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    if (call !== c) return pc.close();
    const id = await run(db.rpc('start_call', { p_chat: c.chat, p_video: video, p_offer: pc.localDescription.sdp }));
    if (call !== c) return db.rpc('end_call', { p_call: id });  // hung up while it was being placed
    c.id = id; c.state = 'ringing';
    callSays(t('Ringing…'));
    c.limit = setTimeout(() => hangUp(c, 'No answer.').catch(oops), 45000);
    watchCall(c);
  } catch (e) {
    finishCall(c);
    throw e;
  }
}

async function answerCall() {
  const c = call;
  if (!c || c.state !== 'incoming') return;
  c.state = 'talking'; ring(false); clearTimeout(c.limit); dropNote();
  callSays(t('Connecting…')); callButtons();
  try {
    c.stream = await callMedia(c.video);
    if (call !== c) return c.stream.getTracks().forEach(track => track.stop());
    showNear(c); callButtons();
    const pc = await connectPhones(c);
    await pc.setRemoteDescription({ type: 'offer', sdp: c.offer });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    if (call !== c) return pc.close();
    await run(db.rpc('answer_call', { p_call: c.id, p_answer: pc.localDescription.sdp }));
    if (pc.connectionState !== 'connected') c.limit = setTimeout(() => hangUp(c, 'The call could not connect. Try another network.').catch(oops), 30000);
  } catch (e) {
    await hangUp(c);
    throw e;
  }
}

// Looks for someone calling this player. Run when the app opens, comes back, or is told of a new call.
async function checkCalls() {
  if (!user || !me || status.banned) return;
  const { data } = await db.from('calls').select('id,chat_id,caller,video,offer,created_at').eq('callee', user.id).eq('status', 'ringing')
    .order('created_at', { ascending: false }).limit(1);
  const row = data?.[0];
  if (!row?.offer || Date.now() - new Date(row.created_at) > 60000 || call?.id === row.id) return;
  if (call) return db.rpc('end_call', { p_call: row.id });  // already on a call
  const c = call = { state: 'incoming', id: row.id, video: row.video, offer: row.offer, chat: row.chat_id, name: t('player') };
  const { data: from } = await db.from('profiles').select('username,avatar_path').eq('id', row.caller).maybeSingle();
  if (call !== c) return;
  if (from) { c.name = from.username; c.photo = from.avatar_path; }
  drawCall();
  callSays(t(c.video ? 'Incoming video call' : 'Incoming voice call'));
  ring(true);
  c.limit = setTimeout(() => finishCall(c), 50000);
  watchCall(c);
}

Object.assign(actions, {
  async voicecall() { await startCall(false); return false; },
  async videocall() { await startCall(true); return false; },
  async callanswer() { await answerCall(); return false; },
  async callhang() { await hangUp(call); return false; },
  callmute() {
    call.muted = !call.muted;
    call.stream.getAudioTracks().forEach(track => { track.enabled = !call.muted; });
    callButtons();
    return false;
  },
  callcam() {
    call.blind = !call.blind;
    call.stream.getVideoTracks().forEach(track => { track.enabled = !call.blind; });
    callButtons();
    return false;
  },
  // Front and back camera.
  async callflip() {
    const c = call;
    if (c.flipping || !c.pc) return false;
    c.flipping = true;
    try {
      const facing = c.back ? 'user' : 'environment';
      const old = c.stream.getVideoTracks()[0];
      old.stop();  // many phones cannot open both cameras at once
      let fresh;
      try { fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } }); c.back = !c.back; }
      catch { fresh = await navigator.mediaDevices.getUserMedia({ video: true }); }
      const track = fresh.getVideoTracks()[0];
      if (call !== c) { track.stop(); return false; }
      track.enabled = !c.blind;
      c.stream.removeTrack(old); c.stream.addTrack(track);
      await c.pc.getSenders().find(s => s.track === old || s.track?.kind === 'video')?.replaceTrack(track);
      showNear(c);
    } finally { c.flipping = false; }
    return false;
  },
});
// Closing the app ends the call for the other player too.
window.addEventListener('pagehide', () => { if (call && call.state !== 'incoming') hangUp(call); });
// The player may already be signed in by the time this file has loaded.
checkCalls().catch(oops);
