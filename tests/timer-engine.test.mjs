import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_SETTINGS,
  OFFICIAL_PRESETS,
  buildExportPayload,
  computeSpeechBells,
  decodeShareConfig,
  encodeShareConfig,
  parseImportPayload,
  parseTimeInput,
  validatePreset,
  validateSettings
} from '../src/presets.js';
import { createRoundStepper, getInitialStepIndex } from '../src/round-stepper.js';
import { createTimerEngine } from '../src/timer-engine.js';
import { createCrossfireEngine } from '../src/crossfire-engine.js';
import { escapeJsonForScriptTag, injectBakedConfigIntoHtml } from '../src/app.js';
import { build } from '../scripts/build.mjs';
import worker from '../worker/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function hexToRgb(hex) {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('official presets cover all 7 debate formats (incl AP & WSC) + prep + SSSDC conferral + Crossfire', () => {
  const byId = new Map(OFFICIAL_PRESETS.map((p) => [p.id, p]));
  for (const id of ['sssdc-div-1-2', 'sssdc-div-3', 'wits-and-words', 'wsdc', 'bp', 'ap', 'wsc', 'crossfire']) {
    assert.ok(byId.has(id), `Missing preset ${id}`);
  }

  // Prep durations per format
  assert.equal(byId.get('sssdc-div-1-2').speeches.find((s) => s.id === 'prep').durationSec, 3600);
  assert.equal(byId.get('sssdc-div-3').speeches.find((s) => s.id === 'prep').durationSec, 3600);
  assert.equal(byId.get('wits-and-words').speeches.find((s) => s.id === 'prep').durationSec, 1800);
  assert.equal(byId.get('wsdc').speeches.find((s) => s.id === 'prep').durationSec, 3600);
  assert.equal(byId.get('bp').speeches.find((s) => s.id === 'prep').durationSec, 900);
  assert.equal(byId.get('ap').speeches.find((s) => s.id === 'prep').durationSec, 1800);
  assert.equal(byId.get('wsc').speeches.find((s) => s.id === 'prep').durationSec, 900);

  // AP: 7:00 substantive (1:00/6:00 protected, 15s grace), 4:00 reply (15s grace)
  const ap = byId.get('ap');
  assert.deepEqual(
    computeSpeechBells(ap.speeches.find((s) => s.id === 'substantive')).map((b) => [b.timeSec, b.strikes]),
    [
      [60, 1],
      [360, 1],
      [420, 2],
      [435, 3]
    ]
  );
  assert.deepEqual(
    computeSpeechBells(ap.speeches.find((s) => s.id === 'reply')).map((b) => [b.timeSec, b.strikes]),
    [
      [240, 2],
      [255, 3]
    ]
  );

  // WSC: 4:00 speeches (no POIs, 1x at 3:00, 2x at 4:00, 3x at 4:15), 1:00 confers, 1:30 feedback prep & feedback
  const wsc = byId.get('wsc');
  const wscSpeech = wsc.speeches.find((s) => s.id === 'substantive');
  assert.equal(wscSpeech.poisAllowed, false);
  assert.deepEqual(
    computeSpeechBells(wscSpeech).map((b) => [b.timeSec, b.strikes]),
    [
      [180, 1],
      [240, 2],
      [255, 3]
    ]
  );
  assert.equal(wsc.speakers.length, 15);
  assert.equal(wsc.speeches.find((s) => s.id === 'confer').durationSec, 60);
  assert.equal(wsc.speeches.find((s) => s.id === 'feedback-prep').durationSec, 90);
  assert.equal(wsc.speeches.find((s) => s.id === 'feedback').durationSec, 90);

  // Custom presets support arbitrary speaker counts (e.g. 2v2 / 4v4 / up to 24 steps)
  const custom2v2 = validatePreset({
    id: 'custom-2v2',
    name: '2v2 Spar',
    speeches: [{ id: 'sub', label: 'Speech', durationSec: 180 }],
    speakers: [
      { label: '1st Prop', speechId: 'sub' },
      { label: '1st Opp', speechId: 'sub' },
      { label: '2nd Prop', speechId: 'sub' },
      { label: '2nd Opp', speechId: 'sub' }
    ]
  });
  assert.equal(custom2v2.speakers.length, 4);

  // BP 15m prep has 5m left (10:00), 1m left (14:00), and time's up (15:00) bells
  const bpPrep = byId.get('bp').speeches.find((s) => s.id === 'prep');
  assert.deepEqual(
    computeSpeechBells(bpPrep).map((b) => [b.timeSec, b.strikes]),
    [
      [600, 1],
      [840, 1],
      [900, 2]
    ]
  );

  // SSSDC Div 1/2 & Div 3 both wire 2:00 Reply Conferral right before Opp Reply & Prop Reply
  for (const sssdcId of ['sssdc-div-1-2', 'sssdc-div-3']) {
    const preset = byId.get(sssdcId);
    const conferral = preset.speeches.find((s) => s.id === 'conferral');
    assert.ok(conferral, `${sssdcId} missing conferral speech`);
    assert.equal(conferral.durationSec, 120);
    const seq = preset.speakers.map((s) => s.speechId);
    const confIdx = seq.indexOf('conferral');
    assert.ok(confIdx > 0);
    assert.equal(seq[confIdx - 1], 'substantive');
    assert.equal(seq[confIdx + 1], 'reply');
    assert.equal(seq[confIdx + 2], 'reply');
  }

  // SSSDC Div 1/2 substantive: 6:00, bells at 1:00 (1x), 5:00 (1x), 6:00 (2x), 6:20 (3x)
  const sssdc12Sub = byId.get('sssdc-div-1-2').speeches.find((s) => s.id === 'substantive');
  assert.deepEqual(
    computeSpeechBells(sssdc12Sub).map((b) => [b.timeSec, b.strikes, b.kind]),
    [
      [60, 1, 'protected-start'],
      [300, 1, 'protected-end'],
      [360, 2, 'timeup'],
      [380, 3, 'grace']
    ]
  );

  // SSSDC Div 3 substantive: 5:00, bells at 1:00, 4:00, 5:00, 5:20
  const sssdc3Sub = byId.get('sssdc-div-3').speeches.find((s) => s.id === 'substantive');
  assert.deepEqual(
    computeSpeechBells(sssdc3Sub).map((b) => [b.timeSec, b.strikes]),
    [
      [60, 1],
      [240, 1],
      [300, 2],
      [320, 3]
    ]
  );

  // Wits and Words substantive: 4:00, reply: 2:00
  const wits = byId.get('wits-and-words');
  assert.deepEqual(
    computeSpeechBells(wits.speeches.find((s) => s.id === 'substantive')).map((b) => b.timeSec),
    [60, 180, 240, 255]
  );
  assert.deepEqual(
    computeSpeechBells(wits.speeches.find((s) => s.id === 'reply')).map((b) => b.timeSec),
    [120, 135]
  );

  // WSDC: 8:00 substantive, 4:00 reply, 15s grace
  const wsdc = byId.get('wsdc');
  assert.deepEqual(
    computeSpeechBells(wsdc.speeches.find((s) => s.id === 'substantive')).map((b) => b.timeSec),
    [60, 420, 480, 495]
  );
});

test('round stepper handles Prep landing, Prev, Next, Skip (including skipping Conferral), and bounds', () => {
  const sssdc = OFFICIAL_PRESETS.find((p) => p.id === 'sssdc-div-1-2');
  // Initial landing skips Prep (index 0) to start on 1st Prop (index 1)
  assert.equal(getInitialStepIndex(sssdc.speakers), 1);

  const stepper = createRoundStepper(sssdc.speakers);
  assert.equal(stepper.getState().currentStep.label, '1st Prop');
  assert.equal(stepper.getState().canPrev, true);

  // Prev moves cleanly to Prep (index 0)
  let state = stepper.prev();
  assert.equal(state.currentIndex, 0);
  assert.equal(state.currentStep.label, 'Prep');
  assert.equal(state.canPrev, false);

  // Skip on Prep marks Prep skipped and moves to 1st Prop
  state = stepper.skip();
  assert.equal(state.statuses[0], 'skipped');
  assert.equal(state.currentIndex, 1);
  assert.equal(state.currentStep.label, '1st Prop');

  // Next marks 1st Prop done and advances to 1st Opp
  state = stepper.next(true);
  assert.equal(state.statuses[1], 'done');
  assert.equal(state.currentStep.label, '1st Opp');

  // Jump to Reply Conferral (index 7) and skip straight to Opp Reply (index 8)
  state = stepper.jumpTo(7);
  assert.equal(state.currentStep.label, 'Reply Conferral');
  assert.equal(state.currentStep.speechId, 'conferral');
  state = stepper.skip();
  assert.equal(state.statuses[7], 'skipped');
  assert.equal(state.currentStep.label, 'Opp Reply');

  // Advance to last speaker (Prop Reply) and verify upper bound
  state = stepper.next(true);
  assert.equal(state.currentStep.label, 'Prop Reply');
  assert.equal(state.canNext, false);
});

test('speech timer fires POI/timeup/grace bells once, transitions alert colors, and counts overtime', () => {
  const speech = OFFICIAL_PRESETS.find((p) => p.id === 'wits-and-words').speeches.find(
    (s) => s.id === 'substantive'
  );
  let now = 1000;
  const engine = createTimerEngine(speech, { ...DEFAULT_SETTINGS, countDirection: 'up' }, () => now);

  assert.equal(engine.getSnapshot().alertLevel, 'normal');
  assert.equal(engine.getSnapshot().phase.id, 'idle');

  engine.start(now);
  now += 59000;
  let res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 0);
  assert.equal(res.snapshot.phase.id, 'protected-start');
  assert.equal(res.snapshot.primaryTimeText, '0:59');

  now += 1000;
  res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].kind, 'protected-start');
  assert.equal(res.triggeredBells[0].strikes, 1);
  assert.equal(res.snapshot.phase.id, 'poi-open');

  now += 1000;
  res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 0);

  now += 119000;
  res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].kind, 'protected-end');
  assert.equal(res.snapshot.phase.id, 'protected-end');

  now += 50000;
  res = engine.tick(now);
  assert.equal(res.snapshot.alertLevel, 'warning');

  now += 5000;
  res = engine.tick(now);
  assert.equal(res.snapshot.alertLevel, 'critical');

  now += 5000;
  res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].strikes, 2);
  assert.equal(res.snapshot.alertLevel, 'timeup');
  assert.equal(res.snapshot.phase.id, 'grace');
  assert.equal(res.snapshot.status, 'running');

  now += 15000;
  res = engine.tick(now);
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].strikes, 3);
  assert.equal(res.snapshot.phase.id, 'overtime');
  assert.equal(res.snapshot.primaryTimeText, '4:15');
  assert.equal(res.snapshot.secondaryTimeText, '+0:15 overtime');

  engine.updateSettings({ countDirection: 'down' });
  assert.equal(engine.getSnapshot().primaryTimeText, '+0:15');
});

test('time-up custom text mode stops cleanly and shows configured custom string', () => {
  const speech = {
    id: 'short',
    label: 'Drill',
    durationSec: 30,
    protectedStartSec: 0,
    protectedEndSec: 0,
    poisAllowed: false,
    graceSec: 15,
    customBells: []
  };
  let now = 0;
  const engine = createTimerEngine(
    speech,
    { ...DEFAULT_SETTINGS, countDirection: 'down', timeUpMode: 'text', timeUpText: 'YIELD FLOOR' },
    () => now
  );

  engine.start(now);
  now += 35000;
  const res = engine.tick(now);
  assert.equal(res.snapshot.status, 'finished');
  assert.equal(res.snapshot.showingCustomTimeUpText, true);
  assert.equal(res.snapshot.primaryTimeText, 'YIELD FLOOR');
  assert.equal(res.snapshot.alertLevel, 'timeup');
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].strikes, 2);

  const restarted = engine.start(now + 1000);
  assert.equal(restarted.status, 'running');
  assert.equal(restarted.elapsedMs, 0);
  assert.equal(restarted.primaryTimeText, '0:30');
});

test('crossfire mode lets remaining team exhaust all remaining time after first team runs out', () => {
  let now = 0;
  const cf = createCrossfireEngine(
    {
      sideALabel: 'Prop',
      sideBLabel: 'Opp',
      sideADurationSec: 20,
      sideBDurationSec: 30,
      autoSwitchOnExhaust: true
    },
    { ...DEFAULT_SETTINGS, countDirection: 'down' },
    () => now
  );

  cf.start('A', now);
  now += 12000;
  let res = cf.tick(now);
  assert.equal(res.snapshot.sides.A.displayText, '0:08');
  assert.equal(res.snapshot.sides.A.alertLevel, 'warning');
  assert.equal(res.snapshot.sides.B.displayText, '0:30');

  cf.switchSide(now);
  now += 10000;
  res = cf.tick(now);
  assert.equal(res.snapshot.activeSide, 'B');
  assert.equal(res.snapshot.sides.B.displayText, '0:20');

  cf.switchSide(now);
  now += 8000;
  res = cf.tick(now);
  assert.equal(res.snapshot.sides.A.exhausted, true);
  assert.equal(res.snapshot.sides.B.exhausted, false);
  assert.equal(res.triggeredBells.length, 1);
  assert.equal(res.triggeredBells[0].strikes, 2);
  assert.equal(res.snapshot.activeSide, 'B');
  assert.equal(res.snapshot.status, 'running');
  assert.equal(res.snapshot.canSwitch, false);

  const blockedSwitch = cf.switchSide(now);
  assert.equal(blockedSwitch.snapshot.activeSide, 'B');

  now += 16000;
  res = cf.tick(now);
  assert.equal(res.snapshot.sides.B.displayText, '0:04');
  assert.equal(res.snapshot.sides.B.alertLevel, 'critical');

  now += 4000;
  res = cf.tick(now);
  assert.equal(res.snapshot.sides.B.exhausted, true);
  assert.equal(res.snapshot.bothExhausted, true);
  assert.equal(res.snapshot.status, 'finished');
  assert.equal(res.triggeredBells[0].strikes, 3);
});

test('crossfire autoSwitchOnExhaust=false pauses on remaining team so chair can resume manually', () => {
  let now = 0;
  const cf = createCrossfireEngine(
    {
      sideALabel: 'Prop',
      sideBLabel: 'Opp',
      sideADurationSec: 10,
      sideBDurationSec: 15,
      autoSwitchOnExhaust: false
    },
    DEFAULT_SETTINGS,
    () => now
  );

  cf.start('A', now);
  now += 10000;
  const res = cf.tick(now);
  assert.equal(res.snapshot.sides.A.exhausted, true);
  assert.equal(res.snapshot.activeSide, 'B');
  assert.equal(res.snapshot.status, 'paused');

  cf.start(null, now + 2000);
  now += 17000;
  const endRes = cf.tick(now);
  assert.equal(endRes.snapshot.bothExhausted, true);
  assert.equal(endRes.snapshot.status, 'finished');
});

test('flexible export/import, URL share encoding, and HTML baking safety', () => {
  const presets = OFFICIAL_PRESETS;
  const customSettings = validateSettings({
    ...DEFAULT_SETTINGS,
    timeUpMode: 'text',
    timeUpText: 'STOP NOW',
    poiFlashEnabled: false
  });

  const allPayload = buildExportPayload({ scope: 'all', presets, settings: customSettings });
  assert.equal(allPayload.presets.length, presets.length);
  assert.equal(allPayload.settings.timeUpText, 'STOP NOW');

  const timersOnly = buildExportPayload({ scope: 'timers', presets, settings: customSettings });
  assert.equal(timersOnly.presets.length, presets.length);
  assert.equal(timersOnly.settings, undefined);

  const selected = buildExportPayload({
    scope: 'selected',
    presets,
    settings: customSettings,
    selectedIds: ['sssdc-div-1-2', 'crossfire'],
    includeSettingsWithSelected: false
  });
  assert.deepEqual(
    selected.presets.map((p) => p.id),
    ['sssdc-div-1-2', 'crossfire']
  );

  const parsed = parseImportPayload(selected);
  assert.equal(parsed.presets.length, 2);
  assert.equal(parsed.settings, null);

  const encoded = encodeShareConfig(selected);
  const decoded = decodeShareConfig(encoded);
  assert.deepEqual(
    decoded.presets.map((p) => p.id),
    ['sssdc-div-1-2', 'crossfire']
  );

  const malicious = {
    preset: validatePreset({ id: 'x', name: 'Test</script><script>alert(1)', speeches: [{ durationSec: 60 }] })
  };
  const escaped = escapeJsonForScriptTag(JSON.stringify(malicious));
  assert.equal(escaped.includes('</script>'), false);
  const bakedHtml = injectBakedConfigIntoHtml(
    '<html><head><script id="baked-config" type="application/json">{}</script></head><body></body></html>',
    malicious
  );
  assert.equal(bakedHtml.includes('alert(1)</script>'), false);
  assert.equal(bakedHtml.includes('\\u003c/script\\u003e'), true);

  assert.equal(parseTimeInput('6:00'), 360);
  assert.equal(parseTimeInput('90'), 90);
  assert.equal(parseTimeInput('bad'), null);
});

test('CSS Light, Dark and Kid Mode theme tokens meet WCAG 2.1 AA contrast (>= 4.5:1)', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'styles.css'), 'utf8');
  const rootBlock = css.match(/:root\s*\{([\s\S]*?)\}/)?.[1] || '';
  const darkBlock = css.match(/body\[data-theme="dark"\]\s*\{([\s\S]*?)\}/)?.[1] || '';

  const kidBlock = (css.match(/body\[data-theme="dialogic-kid"\]\s*\{([\s\S]*?)\}/)?.[1] || '').replace(
    /var\((--dkm-[a-z-]+)\)/g,
    (whole, name) => css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1] ?? whole
  );

  const parseVars = (block) => {
    const vars = {};
    for (const m of block.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;/g)) {
      vars[m[1]] = m[2];
    }
    return vars;
  };

  const light = parseVars(rootBlock);
  const dark = parseVars(darkBlock);

  const pairs = [
    ['text', 'bg'],
    ['text', 'surface'],
    ['text-secondary', 'bg'],
    ['text-secondary', 'surface'],
    ['text-secondary', 'surface-subtle'],
    ['text-muted', 'bg'],
    ['text-muted', 'surface'],
    ['text-muted', 'surface-subtle'],
    ['accent-ink', 'accent'],
    ['accent', 'surface'],
    ['success', 'surface'],
    ['protected', 'surface'],
    ['warning-ink', 'warning-bg'],
    ['warning-ink', 'warning-surface'],
    ['critical-ink', 'critical-bg'],
    ['critical-ink', 'critical-surface'],
    ['timeup-ink', 'timeup-bg'],
    ['timeup-ink', 'timeup-surface'],
    ['timeup-accent', 'surface']
  ];

  for (const [themeName, tokens] of [
    ['light', light],
    ['dark', dark],
    ['dialogic-kid', parseVars(kidBlock)]
  ]) {
    for (const [fg, bg] of pairs) {
      assert.ok(tokens[fg] && tokens[bg], `Missing ${fg} or ${bg} in ${themeName}`);
      const ratio = contrastRatio(tokens[fg], tokens[bg]);
      assert.ok(
        ratio >= 4.5,
        `${themeName} contrast fail: --${fg} (${tokens[fg]}) on --${bg} (${tokens[bg]}) = ${ratio.toFixed(2)}:1 (< 4.5:1)`
      );
    }
  }
});

test('build produces self-contained single-file HTML and Cloudflare Worker serves /download', async () => {
  const result = await build();
  assert.ok(result.byteSize > 15000, 'Built single-file HTML should contain full app');

  const html = await readFile(path.join(ROOT, 'dist', 'debate-timer.html'), 'utf8');
  assert.equal(/<link\b[^>]*rel=["']stylesheet["']/i.test(html), false);
  assert.equal(/<script\b[^>]*\bsrc=/i.test(html), false);
  assert.equal(/https?:\/\//i.test(html), false);
  assert.equal(html.includes('id="baked-config"'), true);

  const mockEnv = {
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        if (u.pathname === '/debate-timer.html') {
          return new Response(null, { status: 307, headers: { Location: '/debate-timer' } });
        }
        if (u.pathname === '/debate-timer') {
          return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        }
        return new Response('<html>ok</html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    }
  };

  const dlRes = await worker.fetch(new Request('https://timer.example.com/download'), mockEnv);
  assert.equal(dlRes.status, 200);
  assert.match(dlRes.headers.get('content-disposition') || '', /attachment; filename="debate-timer\.html"/);
  assert.ok(dlRes.headers.get('content-security-policy'));
  assert.equal(await dlRes.text(), html);

  const postRes = await worker.fetch(new Request('https://timer.example.com/', { method: 'POST' }), mockEnv);
  assert.equal(postRes.status, 405);
});

test('validateSettings normalizes on-screen display visibility and migrates legacy booleans', () => {
  const defaults = validateSettings({});
  assert.equal(defaults.speakerBarVisibility, 'windowed');
  assert.equal(defaults.subReadoutVisibility, 'always');
  assert.equal(defaults.timelineVisibility, 'always');

  const explicit = validateSettings({
    speakerBarVisibility: 'always',
    subReadoutVisibility: 'windowed',
    timelineVisibility: 'off'
  });
  assert.equal(explicit.speakerBarVisibility, 'always');
  assert.equal(explicit.subReadoutVisibility, 'windowed');
  assert.equal(explicit.timelineVisibility, 'off');

  const migratedOff = validateSettings({ showSpeakerBar: false, showBellTimeline: false });
  assert.equal(migratedOff.speakerBarVisibility, 'off');
  assert.equal(migratedOff.timelineVisibility, 'off');

  const migratedAlways = validateSettings({ showSpeakerBar: true, hideStepperInFullscreen: false });
  assert.equal(migratedAlways.speakerBarVisibility, 'always');

  const invalid = validateSettings({
    speakerBarVisibility: 'bogus',
    subReadoutVisibility: 42,
    timelineVisibility: null
  });
  assert.equal(invalid.speakerBarVisibility, DEFAULT_SETTINGS.speakerBarVisibility);
  assert.equal(invalid.subReadoutVisibility, DEFAULT_SETTINGS.subReadoutVisibility);
  assert.equal(invalid.timelineVisibility, DEFAULT_SETTINGS.timelineVisibility);
});

test('CSS stacking-context hierarchy keeps dropdowns above progress bar and modals above dropdowns', async () => {
  const css = await readFile(path.join(ROOT, 'src', 'styles.css'), 'utf8');
  const getRuleBody = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = css.match(new RegExp(`^${escaped}\\s*\\{([\\s\\S]*?)\\}`, 'm'));
    assert.ok(match, `Missing CSS rule for ${selector}`);
    return match[1];
  };
  const rootBody = getRuleBody(':root');
  const getToken = (name) => {
    const m = rootBody.match(new RegExp(`${name}:\\s*(\\d+)`));
    assert.ok(m, `Missing :root token ${name}`);
    return Number(m[1]);
  };
  const assertIsolatedLayer = (selector, tokenName) => {
    const body = getRuleBody(selector);
    assert.match(body, /isolation:\s*isolate/, `Expected isolation: isolate on ${selector}`);
    assert.match(body, new RegExp(`z-index:\\s*var\\(${tokenName}\\)`), `Expected ${tokenName} on ${selector}`);
  };

  assertIsolatedLayer('.timer-stage', '--z-stage');
  assertIsolatedLayer('.crossfire-stage', '--z-stage');
  assertIsolatedLayer('.control-dock', '--z-stage');
  assertIsolatedLayer('.fs-corner-controls', '--z-fs-corner');
  assertIsolatedLayer('.round-stepper-row', '--z-stepper');
  assertIsolatedLayer('.top-bar', '--z-top-bar');

  const zStage = getToken('--z-stage');
  const zCorner = getToken('--z-fs-corner');
  const zStepper = getToken('--z-stepper');
  const zTopBar = getToken('--z-top-bar');
  const zPopover = getToken('--z-popover');
  const zPoiFlash = getToken('--z-poi-flash');
  const zModal = getToken('--z-modal');
  const zToast = getToken('--z-toast');
  const zTooltip = getToken('--z-tooltip');

  assert.ok(zStage < zCorner);
  assert.ok(zCorner < zStepper);
  assert.ok(zStepper < zTopBar);
  assert.ok(zTopBar < zPopover);
  assert.ok(zPopover < zPoiFlash);
  assert.ok(zPoiFlash < zModal);
  assert.ok(zModal < zToast);
  assert.ok(zToast < zTooltip);
});

test('Kid Mode theme: accepted by settings, default only in the Dialogic build, fonts bundled', async () => {
  assert.equal(validateSettings({ theme: 'dialogic-kid' }).theme, 'dialogic-kid');
  assert.equal(validateSettings({ theme: 'nope' }).theme, 'system');

  await build();
  const read = (file) => readFile(path.join(ROOT, 'dist', file), 'utf8');
  const defaultTheme = (html) => html.match(/<meta name="debate-timer-theme" content="([^"]*)">/)?.[1];
  assert.equal(defaultTheme(await read('public/index.html')), 'system');
  assert.equal(defaultTheme(await read('dialogic/index.html')), 'dialogic-kid');

  const offline = await read('dialogic/debate-timer.html');
  assert.equal(defaultTheme(offline), 'dialogic-kid');
  assert.equal(offline.includes('./fonts/'), false);
  assert.match(offline, /data:font\/woff2;base64,/);
});

test('Worker only allows other sites to embed the timer when FRAME_ANCESTORS is set', async () => {
  const { default: worker } = await import('../worker/index.js');
  const ASSETS = { fetch: async () => new Response('ok', { headers: { 'content-type': 'text/html' } }) };
  const get = (env) => worker.fetch(new Request('https://timer.example.com/'), { ASSETS, ...env });

  const closed = await get({});
  assert.equal(closed.headers.get('X-Frame-Options'), 'SAMEORIGIN');
  assert.match(closed.headers.get('Content-Security-Policy'), /frame-ancestors 'self';/);

  const open = await get({ FRAME_ANCESTORS: 'https://school.example' });
  assert.equal(open.headers.get('X-Frame-Options'), null);
  assert.match(open.headers.get('Content-Security-Policy'), /frame-ancestors 'self' https:\/\/school\.example;/);
});
