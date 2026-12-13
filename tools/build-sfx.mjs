// Builds public/sfx/kit.mp3: every sound effect in one small file, plus the table of where each one sits in it.
// Sources are Kenney's CC0 audio packs (kenney.nl/assets: interface-sounds, impact-sounds, rpg-audio, ui-audio).
//   node tools/build-sfx.mjs <folder holding the four unpacked packs as x-<pack-name>/Audio/*.ogg>
// Needs sox and ffmpeg. Prints the table to paste into public/js/music.js (const KIT).
import { execFileSync as run } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2]; if (!src) { console.error('usage: node tools/build-sfx.mjs <packs folder>'); process.exit(1); }
const I = 'x-interface-sounds/Audio/', M = 'x-impact-sounds/Audio/', R = 'x-rpg-audio/Audio/', U = 'x-ui-audio/Audio/';
// name: [files]. Several files = variations, one is picked at random each time.
const KIT = {
  tap: [I + 'click_002', I + 'click_003'],
  pick: [I + 'select_001', I + 'select_002'],
  open: [I + 'open_001'], close: [I + 'close_001'],
  ok: [I + 'confirmation_002'], done: [I + 'confirmation_001'], join: [I + 'confirmation_004'],
  remind: [I + 'question_003'], err: [I + 'error_004'],
  sip: [I + 'drop_002', I + 'drop_003'], pop: [I + 'pluck_001', I + 'pluck_002'], msg: [I + 'drop_001'],
  key: [U + 'click1', U + 'click3', U + 'click4', U + 'click5', U + 'mouseclick1', U + 'mouserelease1'],
  stepw: [0, 1, 2, 3, 4].map((i) => M + 'footstep_wood_00' + i),
  stepc: [0, 1, 2, 3, 4].map((i) => M + 'footstep_concrete_00' + i),
  steps: [0, 1, 3].map((i) => M + 'footstep_carpet_00' + i),
  bell: [M + 'impactBell_heavy_000', M + 'impactBell_heavy_001'], chime: [M + 'impactBell_heavy_003'],
  cup: [0, 1, 2, 3].map((i) => M + 'impactGlass_light_00' + i), plate: [M + 'impactPlate_light_000', M + 'impactPlate_light_002'],
  door: [R + 'doorOpen_1'], shut: [R + 'doorClose_2', R + 'doorClose_4'],
  cloth: [R + 'cloth1', R + 'cloth2', R + 'cloth3'],
  book: [R + 'bookFlip1', R + 'bookFlip2', R + 'bookFlip3', R + 'bookPlace1'],
  // pomodoro: a switch to start and stop, a clock tick for the last seconds, a low bong when focus begins again
  switch: [I + 'switch_002', I + 'switch_003'], tick: [I + 'tick_001', I + 'tick_002', I + 'tick_004'], bong: [I + 'bong_001'],
  // private rooms: the key turning
  latch: [R + 'metalLatch'], coins: [R + 'handleCoins'],
};
const GAP = 0.12, LEAD = 0.06, root = join(dirname(fileURLToPath(import.meta.url)), '..'), tmp = join(root, '.sfx-tmp'), out = join(root, 'public/sfx');
rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp); mkdirSync(out, { recursive: true });
const parts = [], table = {}; let at = LEAD, n = 0;
run('sox', ['-n', '-r', '44100', '-c', '1', join(tmp, 'lead.wav'), 'trim', '0', String(LEAD)]); parts.push(join(tmp, 'lead.wav'));
for (const [name, files] of Object.entries(KIT)) {
  table[name] = [];
  for (const f of files) {
    const from = join(src, f + '.ogg'), to = join(tmp, `${n++}.wav`); if (!existsSync(from)) throw new Error('missing ' + from);
    // mono, leading silence cut, same peak for every sound (loudness is set in code), short fade so nothing ends on a click, then a gap
    const raw = join(tmp, 'raw.wav');
    run('sox', [from, '-r', '44100', '-c', '1', '-b', '16', raw, 'silence', '1', '0.001', '0.3%', 'norm', '-2']);
    run('sox', [raw, to, 'fade', 't', '0', '0', '0.008', 'pad', '0', String(GAP)]);
    const len = +run('soxi', ['-D', to]).toString() - GAP;
    table[name].push([+at.toFixed(3), +len.toFixed(3)]); at += len + GAP; parts.push(to);
  }
}
run('sox', [...parts, join(tmp, 'kit.wav')]);
run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(tmp, 'kit.wav'), '-ac', '1', '-codec:a', 'libmp3lame', '-q:a', '4', join(out, 'kit.mp3')]);
rmSync(tmp, { recursive: true, force: true });
console.log(`${n} sounds, ${at.toFixed(1)} s`);
console.log('const KIT = ' + JSON.stringify(table).replace(/"/g, '') + ';');
