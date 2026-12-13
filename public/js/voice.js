// Voice, in private rooms. The sound goes straight from one person in the call to the next (WebRTC): the server only passes the
// handshakes along and never hears anything. Everyone in the call is connected to everyone else, which is fine for a table of people
// and not for a crowd, so a call holds MAX people.
// Who rings whom: of any two people in the call, the one whose id sorts first makes the offer. No one ever offers both ways at once.
import { G } from './state.js';

export const MAX = 8;
// STUN only finds your public address. Two people who are both behind strict networks (some offices, some mobile carriers) need a relay
// (TURN) to reach each other, and there is none here yet.
const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const peers = new Map(), retry = new Map(); // peers: id -> { pc, audio, an, wait: candidates that came before the offer was applied, t0 }
let mic = null, AC = null, myAn = null, myHot = -1e9, sendSig = () => {}, deaf = false; const buf = new Uint8Array(256);
export const voice = { on: false, muted: false, busy: false, onChange: () => {} };
export const setSignal = (fn) => { sendSig = fn; };
export const inCall = () => { let n = voice.on ? 1 : 0; for (const e of G.ents.values()) if (e.kind === 'remote' && !e.isBot && e.voice) n++; return n; };
export const linked = () => { let n = 0; for (const p of peers.values()) if (p.pc.connectionState === 'connected') n++; return n; };

function listen(stream) { try { const an = AC.createAnalyser(); an.fftSize = 256; AC.createMediaStreamSource(stream).connect(an); return an; } catch { return null; } }
function loud(an) { if (!an) return 0; an.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; } return Math.sqrt(s / buf.length); }

function drop(id, tell) {
  const p = peers.get(id); if (!p) return; peers.delete(id);
  try { p.pc.onicecandidate = p.pc.ontrack = null; p.pc.close(); } catch {} try { p.audio.pause(); p.audio.srcObject = null; } catch {}
  const e = G.ents.get(id); if (e) e.talk = false; if (tell) sendSig(id, { k: 'bye' });
}
function peer(id) {
  const pc = new RTCPeerConnection({ iceServers: ICE }), audio = new Audio(); audio.autoplay = true; audio.muted = deaf;
  const p = { pc, audio, an: null, wait: [], t0: performance.now(), hot: -1e9 }; peers.set(id, p);
  for (const t of mic.getTracks()) pc.addTrack(t, mic);
  pc.onicecandidate = (ev) => { if (ev.candidate) sendSig(id, { k: 'ice', c: ev.candidate.toJSON() }); };
  pc.ontrack = (ev) => { const s = ev.streams[0] || new MediaStream([ev.track]); audio.srcObject = s; audio.play().catch(() => {}); p.an = listen(s); };
  return p;
}
async function ring(id) { // we make the offer
  const p = peer(id);
  try { await p.pc.setLocalDescription(await p.pc.createOffer()); if (peers.get(id) === p) sendSig(id, { k: 'offer', sdp: p.pc.localDescription.sdp }); } catch { drop(id); }
}
// a handshake message from someone else in the room, passed on by the server
export async function signal(from, d) {
  if (!voice.on || !d || typeof from !== 'string') return;
  try {
    if (d.k === 'bye') return drop(from);
    if (d.k === 'offer') {
      if (G.myId < from) return; // not theirs to make
      drop(from); const p = peer(from); await p.pc.setRemoteDescription({ type: 'offer', sdp: String(d.sdp) });
      for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c).catch(() => {});
      await p.pc.setLocalDescription(await p.pc.createAnswer()); if (peers.get(from) === p) sendSig(from, { k: 'answer', sdp: p.pc.localDescription.sdp });
      return;
    }
    const p = peers.get(from); if (!p) return;
    if (d.k === 'answer') { await p.pc.setRemoteDescription({ type: 'answer', sdp: String(d.sdp) }); for (const c of p.wait.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); }
    else if (d.k === 'ice' && d.c) { if (p.pc.remoteDescription) await p.pc.addIceCandidate(d.c).catch(() => {}); else p.wait.push(d.c); }
  } catch { drop(from); retry.set(from, performance.now() + 3000); }
}

// A few times a second: ring whoever is in the call and not connected yet, hang up on whoever left it, and see who is talking.
export function tick() {
  const me = G.me, now = performance.now();
  if (!voice.on) { if (me) me.talk = false; return; }
  for (const e of G.ents.values()) {
    if (e.kind !== 'remote' || e.isBot || !e.voice || peers.has(e.id)) continue;
    if (G.myId < e.id && peers.size < MAX - 1 && now > (retry.get(e.id) || 0)) ring(e.id);
  }
  for (const [id, p] of peers) {
    const e = G.ents.get(id), st = p.pc.connectionState;
    if (!e || !e.voice) { drop(id); continue; }
    if (st === 'failed' || st === 'closed' || (st !== 'connected' && now - p.t0 > 15000)) { drop(id, true); retry.set(id, now + 4000); continue; } // try again shortly
    if (loud(p.an) > 0.02) p.hot = now; e.talk = e.voice === 2 && st === 'connected' && now - p.hot < 450; // held a moment, so the mark does not flicker between words
  }
  if (loud(myAn) > 0.02) myHot = now; if (me) me.talk = !voice.muted && now - myHot < 450;
}

// Ask for the microphone and join. Returns '' or a short reason it could not.
export async function join() {
  if (voice.on || voice.busy) return '';
  if (!navigator.mediaDevices || !window.RTCPeerConnection) return 'this browser cannot do voice';
  if (inCall() >= MAX) return `the call is full (${MAX} people)`;
  voice.busy = true; voice.onChange();
  try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (err) { voice.busy = false; voice.onChange(); return err && err.name === 'NotFoundError' ? 'no microphone found' : 'microphone blocked. allow it for this site in your browser settings'; }
  try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); myAn = listen(mic); } catch {}
  voice.busy = false; voice.on = true; voice.muted = false; retry.clear(); voice.onChange(); return '';
}
export function leave() {
  if (!voice.on) return; voice.on = false;
  for (const id of [...peers.keys()]) drop(id, true);
  if (mic) { for (const t of mic.getTracks()) t.stop(); mic = null; } myAn = null; voice.muted = false; if (G.me) G.me.talk = false; voice.onChange();
}
// for the tests: is sound really arriving from each person
export async function probe() { const out = []; for (const [id, p] of peers) { let bytes = 0, level = 0; (await p.pc.getStats()).forEach((r) => { if (r.type === 'inbound-rtp' && r.kind === 'audio') { bytes = r.bytesReceived; level = r.audioLevel || 0; } }); out.push({ id, state: p.pc.connectionState, bytes, level: +level.toFixed(3), heard: +loud(p.an).toFixed(3), playing: !p.audio.paused }); } return { mine: +loud(myAn).toFixed(3), peers: out }; }
export function setMuted(m) { voice.muted = !!m; if (mic) for (const t of mic.getTracks()) t.enabled = !voice.muted; voice.onChange(); }
export function setDeaf(d) { deaf = !!d; for (const p of peers.values()) p.audio.muted = deaf; } // the sound button silences the call too
