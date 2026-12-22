(() => {
'use strict';
// --- presets.js ---
/**
 * Debate format presets, validation, bell schedule calculation,
 * flexible export/import payload builders, and URL-safe config sharing.
 */

const SCHEMA_VERSION = 3;
const MAX_SHARE_PAYLOAD_BYTES = 16384;

const THEMES = ['system', 'light', 'dark', 'dialogic-kid'];

const DEFAULT_SETTINGS = {
  countDirection: 'up', // 'up' | 'down'
  timeUpMode: 'overtime', // 'overtime' | 'text'
  timeUpText: "TIME'S UP",
  colorAlertsEnabled: true,
  warningThresholdSec: 10,
  criticalThresholdSec: 5,
  colorStyle: 'wash', // 'wash' | 'accent'
  poiFlashEnabled: true,
  soundEnabled: true,
  soundProfile: 'bell', // 'bell' | 'knock' | 'chime'
  soundVolume: 0.85, // 0..1
  theme: 'system', // one of THEMES
  speakerBarVisibility: 'windowed', // 'always' | 'windowed' | 'off'
  subReadoutVisibility: 'always', // 'always' | 'windowed' | 'off'
  timelineVisibility: 'always', // 'always' | 'windowed' | 'off'
  wakeLockEnabled: true
};

const WSDC_SPEAKERS = [
  { label: 'Prep', speechId: 'prep' },
  { label: '1st Prop', speechId: 'substantive' },
  { label: '1st Opp', speechId: 'substantive' },
  { label: '2nd Prop', speechId: 'substantive' },
  { label: '2nd Opp', speechId: 'substantive' },
  { label: '3rd Prop', speechId: 'substantive' },
  { label: '3rd Opp', speechId: 'substantive' },
  { label: 'Opp Reply', speechId: 'reply' },
  { label: 'Prop Reply', speechId: 'reply' }
];

const SSSDC_SPEAKERS = [
  { label: 'Prep', speechId: 'prep' },
  { label: '1st Prop', speechId: 'substantive' },
  { label: '1st Opp', speechId: 'substantive' },
  { label: '2nd Prop', speechId: 'substantive' },
  { label: '2nd Opp', speechId: 'substantive' },
  { label: '3rd Prop', speechId: 'substantive' },
  { label: '3rd Opp', speechId: 'substantive' },
  { label: 'Reply Conferral', speechId: 'conferral' },
  { label: 'Opp Reply', speechId: 'reply' },
  { label: 'Prop Reply', speechId: 'reply' }
];

const BP_SPEAKERS = [
  { label: 'Prep', speechId: 'prep' },
  { label: 'PM', speechId: 'substantive' },
  { label: 'LO', speechId: 'substantive' },
  { label: 'DPM', speechId: 'substantive' },
  { label: 'DLO', speechId: 'substantive' },
  { label: 'MG', speechId: 'substantive' },
  { label: 'MO', speechId: 'substantive' },
  { label: 'GW', speechId: 'substantive' },
  { label: 'OW', speechId: 'substantive' }
];

const AP_SPEAKERS = [
  { label: 'Prep', speechId: 'prep' },
  { label: 'PM', speechId: 'substantive' },
  { label: 'LO', speechId: 'substantive' },
  { label: 'DPM', speechId: 'substantive' },
  { label: 'DLO', speechId: 'substantive' },
  { label: 'Gov Whip', speechId: 'substantive' },
  { label: 'Opp Whip', speechId: 'substantive' },
  { label: 'Opp Reply', speechId: 'reply' },
  { label: 'Gov Reply', speechId: 'reply' }
];

const WSC_SPEAKERS = [
  { label: 'Prep', speechId: 'prep' },
  { label: '1st Aff', speechId: 'substantive' },
  { label: 'Confer', speechId: 'confer' },
  { label: '1st Neg', speechId: 'substantive' },
  { label: 'Confer', speechId: 'confer' },
  { label: '2nd Aff', speechId: 'substantive' },
  { label: 'Confer', speechId: 'confer' },
  { label: '2nd Neg', speechId: 'substantive' },
  { label: 'Confer', speechId: 'confer' },
  { label: '3rd Aff', speechId: 'substantive' },
  { label: 'Confer', speechId: 'confer' },
  { label: '3rd Neg', speechId: 'substantive' },
  { label: 'Feedback Prep', speechId: 'feedback-prep' },
  { label: 'Neg Feedback', speechId: 'feedback' },
  { label: 'Aff Feedback', speechId: 'feedback' }
];

function buildPrepSpeech(durationSec, label = 'Prep Time') {
  const safeDur = Math.max(60, Math.round(durationSec));
  const customBells = [];
  if (safeDur >= 600) {
    customBells.push({
      id: 'prep-5min',
      timeSec: safeDur - 300,
      strikes: 1,
      label: '5 min left'
    });
  }
  if (safeDur >= 180) {
    customBells.push({
      id: 'prep-1min',
      timeSec: safeDur - 60,
      strikes: 1,
      label: '1 min left'
    });
  }
  return {
    id: 'prep',
    label,
    durationSec: safeDur,
    protectedStartSec: 0,
    protectedEndSec: 0,
    poisAllowed: false,
    graceSec: 0,
    customBells
  };
}

const OFFICIAL_PRESETS = [
  {
    id: 'sssdc-div-1-2',
    name: 'SSSDC Div 1/2',
    shortName: 'SSSDC 1/2',
    mode: 'speech',
    category: 'official',
    description: 'Singapore Secondary Schools Debating Championships (Div 1 & 2): 60m impromptu prep, 6m substantive, 2m reply conferral, 3m reply.',
    sourceNote: 'Modified WSDC format: 60m impromptu prep, 6m substantive (1m protected, 20s grace), 2m reply conferral, 3m reply (15s grace).',
    speeches: [
      buildPrepSpeech(3600, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Substantive',
        durationSec: 360,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 20,
        customBells: []
      },
      {
        id: 'conferral',
        label: 'Reply Conferral',
        durationSec: 120,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: [
          { id: 'conferral-30s', timeSec: 90, strikes: 1, label: '30s left' }
        ]
      },
      {
        id: 'reply',
        label: 'Reply',
        durationSec: 180,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: SSSDC_SPEAKERS
  },
  {
    id: 'sssdc-div-3',
    name: 'SSSDC Div 3',
    shortName: 'SSSDC 3',
    mode: 'speech',
    category: 'official',
    description: 'Singapore Secondary Schools Debating Championships (Div 3): 60m impromptu prep, 5m substantive, 2m reply conferral, 3m reply.',
    sourceNote: 'Div 3 timing: 60m impromptu prep, 5m substantive (1m protected, 20s grace), 2m reply conferral, 3m reply (15s grace).',
    speeches: [
      buildPrepSpeech(3600, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Substantive',
        durationSec: 300,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 20,
        customBells: []
      },
      {
        id: 'conferral',
        label: 'Reply Conferral',
        durationSec: 120,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: [
          { id: 'conferral-30s', timeSec: 90, strikes: 1, label: '30s left' }
        ]
      },
      {
        id: 'reply',
        label: 'Reply',
        durationSec: 180,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: SSSDC_SPEAKERS
  },
  {
    id: 'wits-and-words',
    name: 'Wits and Words',
    shortName: 'Wits & Words',
    mode: 'speech',
    category: 'official',
    description: 'Singapore Inter-Primary Debate (MOE GEB): 30m impromptu prep, 4m substantive, 2m reply, 1m protected.',
    sourceNote: 'Primary WSDC adaptation (30m impromptu prep, 4m constructive, 2m reply, 1m protected, 15s grace).',
    speeches: [
      buildPrepSpeech(1800, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Substantive',
        durationSec: 240,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 15,
        customBells: []
      },
      {
        id: 'reply',
        label: 'Reply',
        durationSec: 120,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: WSDC_SPEAKERS
  },
  {
    id: 'wsdc',
    name: 'WSDC',
    shortName: 'WSDC',
    mode: 'speech',
    category: 'official',
    description: 'World Schools Debating Championships: 60m impromptu prep, 8m substantive, 4m reply, 1m protected, 15s grace.',
    sourceNote: 'Official WSDC international timing rules.',
    speeches: [
      buildPrepSpeech(3600, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Substantive',
        durationSec: 480,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 15,
        customBells: []
      },
      {
        id: 'reply',
        label: 'Reply',
        durationSec: 240,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: WSDC_SPEAKERS
  },
  {
    id: 'bp',
    name: 'BP',
    shortName: 'BP',
    mode: 'speech',
    category: 'official',
    description: 'British Parliamentary: 15m prep, 7m speeches (PM to OW), 1m protected at start and end, 15s grace.',
    sourceNote: 'Standard open British Parliamentary timing rules (15m prep, 7m speeches).',
    speeches: [
      buildPrepSpeech(900, 'Prep Time'),
      {
        id: 'substantive',
        label: '7 min Speech',
        durationSec: 420,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 15,
        customBells: []
      },
      {
        id: 'novice',
        label: '5 min Novice',
        durationSec: 300,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: BP_SPEAKERS
  },
  {
    id: 'ap',
    name: 'AP',
    shortName: 'AP',
    mode: 'speech',
    category: 'official',
    description: 'Asian Parliamentary: 30m prep, 7m substantive (1m protected, 15s grace), 4m reply.',
    sourceNote: 'Official Asian Parliamentary timing rules (30m prep, 7m constructive, 4m reply, 1m protected, 15s grace).',
    speeches: [
      buildPrepSpeech(1800, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Substantive',
        durationSec: 420,
        protectedStartSec: 60,
        protectedEndSec: 60,
        poisAllowed: true,
        graceSec: 15,
        customBells: []
      },
      {
        id: 'reply',
        label: 'Reply',
        durationSec: 240,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      }
    ],
    speakers: AP_SPEAKERS
  },
  {
    id: 'wsc',
    name: 'WSC',
    shortName: 'WSC',
    mode: 'speech',
    category: 'official',
    description: "World Scholar's Cup: 15m prep, 4m speeches (no POIs, 1m warning bell), 1m confers, 90s feedback prep & delivery.",
    sourceNote: "Official World Scholar's Cup Team Debate rules (no POIs; 1x bell at 3:00, 2x at 4:00).",
    speeches: [
      buildPrepSpeech(900, 'Prep Time'),
      {
        id: 'substantive',
        label: 'Speech',
        durationSec: 240,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: [
          { id: 'wsc-1min', timeSec: 180, strikes: 1, label: '1 min left' }
        ]
      },
      {
        id: 'confer',
        label: 'Confer',
        durationSec: 60,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: []
      },
      {
        id: 'feedback-prep',
        label: 'Feedback Prep',
        durationSec: 90,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: []
      },
      {
        id: 'feedback',
        label: 'Feedback',
        durationSec: 90,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: []
      }
    ],
    speakers: WSC_SPEAKERS
  },
  {
    id: 'crossfire',
    name: 'Crossfire',
    shortName: 'Crossfire',
    mode: 'crossfire',
    category: 'official',
    description: 'Alternating dual-team clock: when one team runs out of time, the other team can still exhaust their remaining time.',
    sourceNote: 'Custom crossfire / clash timer. Tap Switch (Tab) to pass the floor between teams.',
    crossfire: {
      sideALabel: 'Proposition',
      sideBLabel: 'Opposition',
      sideADurationSec: 180,
      sideBDurationSec: 180,
      autoSwitchOnExhaust: true
    },
    speeches: [
      {
        id: 'crossfire-default',
        label: 'Crossfire',
        durationSec: 180,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 0,
        customBells: []
      }
    ],
    speakers: []
  }
];

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function getDefaultPresets() {
  return cloneValue(OFFICIAL_PRESETS);
}

function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampFloat(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeText(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed || fallback;
}

function validateCrossfireConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    sideALabel: sanitizeText(src.sideALabel, 32, 'Proposition'),
    sideBLabel: sanitizeText(src.sideBLabel, 32, 'Opposition'),
    sideADurationSec: clampInt(src.sideADurationSec, 5, 3600, 180),
    sideBDurationSec: clampInt(src.sideBDurationSec, 5, 3600, 180),
    autoSwitchOnExhaust:
      typeof src.autoSwitchOnExhaust === 'boolean' ? src.autoSwitchOnExhaust : true
  };
}

function validateSpeech(raw, index = 0) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const durationSec = clampInt(src.durationSec, 5, 7200, 360);
  const poisAllowed = Boolean(src.poisAllowed);
  let protectedStartSec = poisAllowed ? clampInt(src.protectedStartSec, 0, durationSec, 0) : 0;
  let protectedEndSec = poisAllowed ? clampInt(src.protectedEndSec, 0, durationSec, 0) : 0;
  if (protectedStartSec + protectedEndSec > durationSec) {
    protectedEndSec = Math.max(0, durationSec - protectedStartSec);
  }
  const graceSec = clampInt(src.graceSec, 0, 300, 0);
  const customBells = Array.isArray(src.customBells)
    ? src.customBells
        .slice(0, 12)
        .map((bell, bellIdx) => {
          if (!bell || typeof bell !== 'object') return null;
          const timeSec = clampInt(bell.timeSec, 1, durationSec + graceSec + 600, 0);
          if (timeSec <= 0) return null;
          return {
            id: sanitizeText(bell.id, 40, `custom-${bellIdx}`),
            timeSec,
            strikes: clampInt(bell.strikes, 1, 3, 1),
            label: sanitizeText(bell.label, 40, 'Warning Bell')
          };
        })
        .filter(Boolean)
    : [];

  return {
    id: sanitizeText(src.id, 40, `speech-${index + 1}`),
    label: sanitizeText(src.label, 40, index === 0 ? 'Speech' : `Speech ${index + 1}`),
    durationSec,
    protectedStartSec,
    protectedEndSec,
    poisAllowed,
    graceSec,
    customBells
  };
}

function validatePreset(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = sanitizeText(raw.name, 48, '');
  if (!name) return null;

  const mode = raw.mode === 'crossfire' ? 'crossfire' : 'speech';

  const speechesRaw =
    Array.isArray(raw.speeches) && raw.speeches.length > 0
      ? raw.speeches.slice(0, 8)
      : [
          {
            id: 'substantive',
            label: mode === 'crossfire' ? 'Crossfire' : 'Speech',
            durationSec: mode === 'crossfire' ? 180 : 360,
            protectedStartSec: mode === 'crossfire' ? 0 : 60,
            protectedEndSec: mode === 'crossfire' ? 0 : 60,
            poisAllowed: mode !== 'crossfire',
            graceSec: mode === 'crossfire' ? 0 : 15,
            customBells: []
          }
        ];

  const speeches = speechesRaw.map((speech, i) => validateSpeech(speech, i));
  const speechIds = new Set(speeches.map((s) => s.id));
  const defaultSpeechId =
    (speeches.find((s) => s.id !== 'prep') || speeches[0]).id;

  const speakers = Array.isArray(raw.speakers)
    ? raw.speakers
        .slice(0, 24)
        .map((speaker) => {
          if (!speaker || typeof speaker !== 'object') return null;
          const label = sanitizeText(speaker.label, 28, '');
          if (!label) return null;
          const speechId = speechIds.has(speaker.speechId) ? speaker.speechId : defaultSpeechId;
          return { label, speechId };
        })
        .filter(Boolean)
    : [];

  const id = sanitizeText(raw.id, 60, `custom-${Date.now()}`);
  const category = raw.category === 'official' ? 'official' : 'custom';

  const validated = {
    id,
    name,
    shortName: sanitizeText(raw.shortName, 20, name.slice(0, 16)),
    mode,
    category,
    description: sanitizeText(raw.description, 240, ''),
    sourceNote: sanitizeText(raw.sourceNote, 240, ''),
    speeches,
    speakers
  };

  if (mode === 'crossfire') {
    validated.crossfire = validateCrossfireConfig(raw.crossfire);
  }

  return validated;
}

function validateSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const countDirection = src.countDirection === 'down' ? 'down' : 'up';
  let timeUpMode = DEFAULT_SETTINGS.timeUpMode;
  if (src.timeUpMode === 'text' || src.timeUpMode === 'overtime') {
    timeUpMode = src.timeUpMode;
  } else if (typeof src.overtimeEnabled === 'boolean') {
    timeUpMode = src.overtimeEnabled ? 'overtime' : 'text';
  }

  const timeUpText = sanitizeText(src.timeUpText, 40, DEFAULT_SETTINGS.timeUpText);
  const colorStyle = src.colorStyle === 'accent' ? 'accent' : 'wash';
  const soundProfile = ['bell', 'knock', 'chime'].includes(src.soundProfile)
    ? src.soundProfile
    : DEFAULT_SETTINGS.soundProfile;
  const theme = THEMES.includes(src.theme) ? src.theme : DEFAULT_SETTINGS.theme;

  let warningThresholdSec = clampInt(src.warningThresholdSec, 0, 300, DEFAULT_SETTINGS.warningThresholdSec);
  let criticalThresholdSec = clampInt(src.criticalThresholdSec, 0, 300, DEFAULT_SETTINGS.criticalThresholdSec);
  if (warningThresholdSec > 0 && criticalThresholdSec > warningThresholdSec) {
    warningThresholdSec = criticalThresholdSec;
  }

  const VIS_MODES = ['always', 'windowed', 'off'];
  const normalizeVis = (val, fallback) => (VIS_MODES.includes(val) ? val : fallback);

  let legacySpeakerVis = DEFAULT_SETTINGS.speakerBarVisibility;
  if (src.showSpeakerBar === false) {
    legacySpeakerVis = 'off';
  } else if (src.hideStepperInFullscreen === false) {
    legacySpeakerVis = 'always';
  } else if (src.showSpeakerBar === true || src.hideStepperInFullscreen === true) {
    legacySpeakerVis = 'windowed';
  }

  const legacySubReadoutVis =
    src.showSubReadout === false ? 'off' : DEFAULT_SETTINGS.subReadoutVisibility;
  const legacyTimelineVis =
    src.showBellTimeline === false ? 'off' : DEFAULT_SETTINGS.timelineVisibility;

  return {
    countDirection,
    timeUpMode,
    timeUpText,
    colorAlertsEnabled:
      typeof src.colorAlertsEnabled === 'boolean' ? src.colorAlertsEnabled : DEFAULT_SETTINGS.colorAlertsEnabled,
    warningThresholdSec,
    criticalThresholdSec,
    colorStyle,
    poiFlashEnabled:
      typeof src.poiFlashEnabled === 'boolean' ? src.poiFlashEnabled : DEFAULT_SETTINGS.poiFlashEnabled,
    soundEnabled: typeof src.soundEnabled === 'boolean' ? src.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    soundProfile,
    soundVolume: clampFloat(src.soundVolume, 0, 1, DEFAULT_SETTINGS.soundVolume),
    theme,
    speakerBarVisibility: normalizeVis(src.speakerBarVisibility, legacySpeakerVis),
    subReadoutVisibility: normalizeVis(src.subReadoutVisibility, legacySubReadoutVis),
    timelineVisibility: normalizeVis(src.timelineVisibility, legacyTimelineVis),
    wakeLockEnabled:
      typeof src.wakeLockEnabled === 'boolean' ? src.wakeLockEnabled : DEFAULT_SETTINGS.wakeLockEnabled
  };
}

/**
 * Computes the chronological bell schedule for a speech.
 * Collisions at the same second merge cleanly keeping the higher strike count.
 */
function computeSpeechBells(speech) {
  if (!speech) return [];
  const rawBells = [];

  if (speech.poisAllowed) {
    if (speech.protectedStartSec > 0 && speech.protectedStartSec < speech.durationSec) {
      rawBells.push({
        id: 'protected-start',
        timeSec: speech.protectedStartSec,
        strikes: 1,
        label: 'POIs Open',
        kind: 'protected-start'
      });
    }
    const protectedEndAt = speech.durationSec - speech.protectedEndSec;
    if (
      speech.protectedEndSec > 0 &&
      protectedEndAt > speech.protectedStartSec &&
      protectedEndAt < speech.durationSec
    ) {
      rawBells.push({
        id: 'protected-end',
        timeSec: protectedEndAt,
        strikes: 1,
        label: 'POIs Closed',
        kind: 'protected-end'
      });
    }
  }

  if (Array.isArray(speech.customBells)) {
    for (let i = 0; i < speech.customBells.length; i += 1) {
      const bell = speech.customBells[i];
      if (!bell || typeof bell.timeSec !== 'number' || bell.timeSec <= 0) continue;
      rawBells.push({
        id: bell.id || `custom-${i}`,
        timeSec: Math.round(bell.timeSec),
        strikes: clampInt(bell.strikes, 1, 3, 1),
        label: sanitizeText(bell.label, 40, 'Custom Bell'),
        kind: 'custom'
      });
    }
  }

  rawBells.push({
    id: 'time-up',
    timeSec: speech.durationSec,
    strikes: 2,
    label: "Time's Up",
    kind: 'timeup'
  });

  if (speech.graceSec > 0) {
    rawBells.push({
      id: 'grace-end',
      timeSec: speech.durationSec + speech.graceSec,
      strikes: 3,
      label: 'Grace Ended',
      kind: 'grace'
    });
  }

  const byTime = new Map();
  for (const bell of rawBells) {
    const existing = byTime.get(bell.timeSec);
    if (!existing) {
      byTime.set(bell.timeSec, { ...bell });
    } else {
      const higher = bell.strikes >= existing.strikes ? bell : existing;
      const other = higher === bell ? existing : bell;
      const mergedLabel =
        higher.label === other.label ? higher.label : `${higher.label} / ${other.label}`;
      byTime.set(bell.timeSec, {
        ...higher,
        label: mergedLabel
      });
    }
  }

  return Array.from(byTime.values()).sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Builds a clean export payload for flexible export modes:
 * - 'all': all settings + all presets
 * - 'timers': all presets only
 * - 'selected': only presets matching selectedIds (plus optional settings)
 */
function buildExportPayload({
  scope = 'all',
  presets = [],
  settings = DEFAULT_SETTINGS,
  selectedIds = [],
  includeSettingsWithSelected = false
}) {
  const payload = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    scope
  };

  if (scope === 'all') {
    payload.settings = validateSettings(settings);
    payload.presets = presets.map(validatePreset).filter(Boolean);
  } else if (scope === 'timers') {
    payload.presets = presets.map(validatePreset).filter(Boolean);
  } else if (scope === 'selected') {
    const idSet = new Set(selectedIds);
    payload.presets = presets
      .filter((p) => idSet.has(p.id))
      .map(validatePreset)
      .filter(Boolean);
    if (includeSettingsWithSelected) {
      payload.settings = validateSettings(settings);
    }
  }

  return payload;
}

/**
 * Parses and validates an imported JSON config object (all, timers-only,
 * selected timers, or a single preset object).
 */
function parseImportPayload(parsed) {
  if (!parsed || typeof parsed !== 'object') return null;
  const result = {
    presets: [],
    settings: null
  };

  if (parsed.settings && typeof parsed.settings === 'object') {
    result.settings = validateSettings(parsed.settings);
  }
  if (Array.isArray(parsed.presets)) {
    result.presets = parsed.presets.map(validatePreset).filter(Boolean);
  } else if (parsed.preset && typeof parsed.preset === 'object') {
    const single = validatePreset(parsed.preset);
    if (single) result.presets.push(single);
  } else if (parsed.name && (Array.isArray(parsed.speeches) || parsed.crossfire)) {
    const single = validatePreset(parsed);
    if (single) result.presets.push(single);
  }

  if (result.presets.length === 0 && !result.settings) {
    return null;
  }
  return result;
}

function formatSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function parseTimeInput(input) {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return Math.max(0, Math.round(input));
  }
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    return parseInt(trimmed, 10);
  }
  const match = trimmed.match(/^(\d{1,3}):([0-5]\d)$/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeShareConfig(payload) {
  const json = JSON.stringify({ v: SCHEMA_VERSION, ...payload });
  const bytes = new TextEncoder().encode(json);
  if (bytes.length > MAX_SHARE_PAYLOAD_BYTES) {
    throw new Error('Configuration is too large to encode in a share link.');
  }
  return bytesToBase64Url(bytes);
}

function decodeShareConfig(encoded) {
  if (typeof encoded !== 'string' || !encoded || encoded.length > MAX_SHARE_PAYLOAD_BYTES * 2) {
    return null;
  }
  try {
    const bytes = base64UrlToBytes(encoded);
    if (bytes.length > MAX_SHARE_PAYLOAD_BYTES) return null;
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return parseImportPayload(parsed);
  } catch {
    return null;
  }
}

// --- round-stepper.js ---
/**
 * Pure deterministic round/speaker sequence stepper.
 * Manages Prev / Next / Skip / Jump transitions across a debate round
 * (e.g. Prep -> 1st Prop -> ... -> Reply Conferral -> Opp Reply -> Prop Reply).
 */

function getInitialStepIndex(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return 0;
  // Land on the first actual debate speech (skipping optional Prep at index 0)
  // while keeping Prep one click/Prev away for impromptu rounds.
  const firstSpeechIdx = steps.findIndex((s) => s && s.speechId !== 'prep');
  return firstSpeechIdx >= 0 ? firstSpeechIdx : 0;
}

function createRoundStepper(initialSteps = [], startIndex = null) {
  let steps = Array.isArray(initialSteps) ? initialSteps.map((s) => ({ ...s })) : [];
  let statuses = steps.map(() => 'upcoming'); // 'upcoming' | 'done' | 'skipped'
  let currentIndex = clampIndex(startIndex === null ? getInitialStepIndex(steps) : startIndex);

  function clampIndex(idx) {
    if (steps.length === 0) return 0;
    const n = Number(idx);
    if (!Number.isFinite(n)) return 0;
    return Math.min(steps.length - 1, Math.max(0, Math.round(n)));
  }

  function getState() {
    const totalCount = steps.length;
    const currentStep = totalCount > 0 ? steps[currentIndex] : null;
    const completedCount = statuses.filter((s) => s === 'done').length;
    const skippedCount = statuses.filter((s) => s === 'skipped').length;
    return {
      steps: steps.map((s) => ({ ...s })),
      statuses: [...statuses],
      currentIndex,
      currentStep,
      totalCount,
      completedCount,
      skippedCount,
      canPrev: currentIndex > 0,
      canNext: currentIndex < totalCount - 1,
      canSkip: totalCount > 0 && (currentIndex < totalCount - 1 || statuses[currentIndex] !== 'skipped')
    };
  }

  function next(markCurrentDone = true) {
    if (steps.length === 0) return getState();
    if (markCurrentDone && statuses[currentIndex] !== 'skipped') {
      statuses[currentIndex] = 'done';
    }
    if (currentIndex < steps.length - 1) {
      currentIndex += 1;
    }
    return getState();
  }

  function prev() {
    if (steps.length === 0 || currentIndex <= 0) return getState();
    currentIndex -= 1;
    if (statuses[currentIndex] === 'skipped') {
      statuses[currentIndex] = 'upcoming';
    }
    return getState();
  }

  function skip() {
    if (steps.length === 0) return getState();
    statuses[currentIndex] = 'skipped';
    if (currentIndex < steps.length - 1) {
      currentIndex += 1;
      if (statuses[currentIndex] === 'skipped') {
        statuses[currentIndex] = 'upcoming';
      }
    }
    return getState();
  }

  function jumpTo(index) {
    if (steps.length === 0) return getState();
    currentIndex = clampIndex(index);
    if (statuses[currentIndex] === 'skipped') {
      statuses[currentIndex] = 'upcoming';
    }
    return getState();
  }

  function setSteps(nextSteps, nextStartIndex = null) {
    steps = Array.isArray(nextSteps) ? nextSteps.map((s) => ({ ...s })) : [];
    statuses = steps.map(() => 'upcoming');
    currentIndex = clampIndex(nextStartIndex === null ? getInitialStepIndex(steps) : nextStartIndex);
    return getState();
  }

  function resetRound(nextStartIndex = null) {
    statuses = steps.map(() => 'upcoming');
    currentIndex = clampIndex(nextStartIndex === null ? getInitialStepIndex(steps) : nextStartIndex);
    return getState();
  }

  return {
    getState,
    next,
    prev,
    skip,
    jumpTo,
    setSteps,
    resetRound
  };
}

// --- timer-engine.js ---
/**
 * Pure deterministic debate speech timer state machine.
 * Handles count-up / count-down display, protected-time phases,
 * single/double/triple bell firing without drift or double-triggers,
 * configurable warning/critical/time-up color alert thresholds,
 * and time-up display modes (continue overtime vs custom text).
 */

function createTimerEngine(initialSpeech, initialSettings = DEFAULT_SETTINGS, nowFn = () => Date.now()) {
  let speech = validateSpeech(initialSpeech, 0);
  let settings = validateSettings(initialSettings);
  let bells = computeSpeechBells(speech);

  let status = 'idle'; // 'idle' | 'running' | 'paused' | 'finished'
  let elapsedMs = 0;
  let lastTickMs = null;
  let firedBellIds = new Set();

  function getDurationMs() {
    return speech.durationSec * 1000;
  }

  function getGraceEndMs() {
    return (speech.durationSec + speech.graceSec) * 1000;
  }

  function isOvertimeMode() {
    return settings.timeUpMode === 'overtime';
  }

  function collectTriggeredBells() {
    const triggered = [];
    for (const bell of bells) {
      const bellMs = bell.timeSec * 1000;
      if (bellMs <= elapsedMs && !firedBellIds.has(bell.id)) {
        firedBellIds.add(bell.id);
        triggered.push(bell);
      }
    }
    return triggered;
  }

  function syncFiredBellsForElapsed() {
    firedBellIds = new Set();
    for (const bell of bells) {
      if (bell.timeSec * 1000 <= elapsedMs) {
        firedBellIds.add(bell.id);
      }
    }
  }

  function start(nowMs = nowFn()) {
    if (status === 'running') return getSnapshot();
    if (status === 'finished') {
      reset();
    }
    status = 'running';
    lastTickMs = nowMs;
    return getSnapshot();
  }

  function pause(nowMs = nowFn()) {
    if (status !== 'running') return { snapshot: getSnapshot(), triggeredBells: [] };
    const result = tick(nowMs);
    if (status === 'running') {
      status = 'paused';
      lastTickMs = null;
    }
    return { snapshot: getSnapshot(), triggeredBells: result.triggeredBells };
  }

  function toggle(nowMs = nowFn()) {
    if (status === 'running') {
      return pause(nowMs);
    }
    start(nowMs);
    return { snapshot: getSnapshot(), triggeredBells: [] };
  }

  function reset() {
    status = 'idle';
    elapsedMs = 0;
    lastTickMs = null;
    firedBellIds = new Set();
    return getSnapshot();
  }

  function tick(nowMs = nowFn()) {
    if (status !== 'running') {
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }
    if (lastTickMs === null) {
      lastTickMs = nowMs;
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }

    const delta = Math.max(0, nowMs - lastTickMs);
    lastTickMs = nowMs;
    elapsedMs += delta;

    const durationMs = getDurationMs();
    if (!isOvertimeMode() && elapsedMs >= durationMs) {
      elapsedMs = durationMs;
      status = 'finished';
      lastTickMs = null;
    }

    const triggeredBells = collectTriggeredBells();
    return { snapshot: getSnapshot(), triggeredBells };
  }

  function setSpeech(nextSpeech) {
    speech = validateSpeech(nextSpeech, 0);
    bells = computeSpeechBells(speech);
    reset();
    return getSnapshot();
  }

  function updateSettings(partialSettings) {
    settings = validateSettings({ ...settings, ...partialSettings });
    const durationMs = getDurationMs();
    if (!isOvertimeMode() && elapsedMs >= durationMs) {
      elapsedMs = durationMs;
      if (status === 'running' || status === 'paused') {
        status = 'finished';
        lastTickMs = null;
      }
      syncFiredBellsForElapsed();
    } else if (isOvertimeMode() && status === 'finished') {
      status = 'paused';
    }
    return getSnapshot();
  }

  function adjustTime(deltaSec) {
    const nextMs = Math.max(0, elapsedMs + deltaSec * 1000);
    const durationMs = getDurationMs();
    elapsedMs = isOvertimeMode() ? nextMs : Math.min(durationMs, nextMs);
    if (elapsedMs === 0 && status !== 'running') {
      status = 'idle';
    } else if (!isOvertimeMode() && elapsedMs >= durationMs) {
      elapsedMs = durationMs;
      status = 'finished';
      lastTickMs = null;
    } else if (status === 'finished' && elapsedMs < durationMs) {
      status = 'paused';
    }
    syncFiredBellsForElapsed();
    return getSnapshot();
  }

  function computePhase() {
    const durationMs = getDurationMs();
    const graceEndMs = getGraceEndMs();

    if (status === 'idle' && elapsedMs === 0) {
      return { id: 'idle', label: 'Ready' };
    }

    if (elapsedMs >= durationMs) {
      if (!isOvertimeMode()) {
        return { id: 'time-up', label: "Time's Up" };
      }
      if (speech.graceSec > 0 && elapsedMs < graceEndMs) {
        return { id: 'grace', label: 'Grace Period' };
      }
      return { id: 'overtime', label: 'Overtime' };
    }

    if (speech.poisAllowed) {
      const protectedStartMs = speech.protectedStartSec * 1000;
      const protectedEndStartMs = (speech.durationSec - speech.protectedEndSec) * 1000;

      if (speech.protectedStartSec > 0 && elapsedMs < protectedStartMs) {
        return { id: 'protected-start', label: 'Protected Time' };
      }
      if (speech.protectedEndSec > 0 && elapsedMs >= protectedEndStartMs) {
        return { id: 'protected-end', label: 'Protected Time' };
      }
      return { id: 'poi-open', label: 'POIs Open' };
    }

    return { id: 'speaking', label: 'Speaking' };
  }

  function computeAlertLevel(remainingMs) {
    if (!settings.colorAlertsEnabled) return 'normal';
    if (status === 'idle' && elapsedMs === 0) return 'normal';

    const durationMs = getDurationMs();
    if (elapsedMs >= durationMs) return 'timeup';

    if (settings.criticalThresholdSec > 0 && remainingMs <= settings.criticalThresholdSec * 1000) {
      return 'critical';
    }
    if (settings.warningThresholdSec > 0 && remainingMs <= settings.warningThresholdSec * 1000) {
      return 'warning';
    }
    return 'normal';
  }

  function getSnapshot() {
    const durationMs = getDurationMs();
    const remainingMs = durationMs - elapsedMs;
    const overtimeMs = Math.max(0, elapsedMs - durationMs);
    const elapsedSec = Math.floor(elapsedMs / 1000);
    const remainingDisplaySec = remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
    const overtimeSec = Math.floor(overtimeMs / 1000);

    const showingCustomTimeUpText = !isOvertimeMode() && elapsedMs >= durationMs;

    let primaryTimeText;
    let secondaryTimeText;

    if (showingCustomTimeUpText) {
      primaryTimeText = settings.timeUpText;
      secondaryTimeText = `Speech complete (${formatSeconds(speech.durationSec)})`;
    } else if (settings.countDirection === 'down') {
      if (overtimeMs > 0) {
        primaryTimeText = `+${formatSeconds(overtimeSec)}`;
        secondaryTimeText = `Elapsed ${formatSeconds(elapsedSec)}`;
      } else {
        primaryTimeText = formatSeconds(remainingDisplaySec);
        secondaryTimeText = `Elapsed ${formatSeconds(elapsedSec)} of ${formatSeconds(speech.durationSec)}`;
      }
    } else {
      primaryTimeText = formatSeconds(elapsedSec);
      if (overtimeMs > 0) {
        secondaryTimeText = `+${formatSeconds(overtimeSec)} overtime`;
      } else {
        secondaryTimeText = `${formatSeconds(remainingDisplaySec)} remaining`;
      }
    }

    const phase = computePhase();
    const alertLevel = computeAlertLevel(remainingMs);
    const progressRatio = durationMs > 0 ? Math.min(1, elapsedMs / durationMs) : 0;
    const nextBell = bells.find((bell) => !firedBellIds.has(bell.id)) || null;

    return {
      status,
      speech,
      settings,
      bells,
      elapsedMs,
      elapsedSec,
      durationMs,
      remainingMs,
      overtimeMs,
      overtimeSec,
      showingCustomTimeUpText,
      primaryTimeText,
      secondaryTimeText,
      phase,
      alertLevel,
      progressRatio,
      nextBell,
      firedBellIds: Array.from(firedBellIds)
    };
  }

  return {
    start,
    pause,
    toggle,
    reset,
    tick,
    setSpeech,
    updateSettings,
    adjustTime,
    getSnapshot
  };
}

// --- crossfire-engine.js ---
/**
 * Pure deterministic Crossfire (alternating dual-team clock) state machine.
 * Key rule unlike chess timers: when one team exhausts their time,
 * the other team still gets to use all of their remaining time until
 * both teams are exhausted or the timer is stopped.
 */

function createCrossfireEngine(
  initialConfig,
  initialSettings = DEFAULT_SETTINGS,
  nowFn = () => Date.now()
) {
  let config = validateCrossfireConfig(initialConfig);
  let settings = validateSettings(initialSettings);

  let status = 'idle'; // 'idle' | 'running' | 'paused' | 'finished'
  let activeSide = 'A'; // 'A' | 'B'
  let lastTickMs = null;

  let sides = createInitialSides(config);

  function createInitialSides(cfg) {
    return {
      A: {
        id: 'A',
        label: cfg.sideALabel,
        durationMs: cfg.sideADurationSec * 1000,
        elapsedMs: 0,
        exhausted: false
      },
      B: {
        id: 'B',
        label: cfg.sideBLabel,
        durationMs: cfg.sideBDurationSec * 1000,
        elapsedMs: 0,
        exhausted: false
      }
    };
  }

  function otherSide(sideId) {
    return sideId === 'A' ? 'B' : 'A';
  }

  function start(preferredSide = null, nowMs = nowFn()) {
    if (status === 'finished') {
      reset();
    }
    if (preferredSide === 'A' || preferredSide === 'B') {
      if (!sides[preferredSide].exhausted) {
        activeSide = preferredSide;
      } else if (!sides[otherSide(preferredSide)].exhausted) {
        activeSide = otherSide(preferredSide);
      }
    } else if (sides[activeSide].exhausted && !sides[otherSide(activeSide)].exhausted) {
      activeSide = otherSide(activeSide);
    }

    if (sides.A.exhausted && sides.B.exhausted) {
      status = 'finished';
      lastTickMs = null;
      return getSnapshot();
    }

    status = 'running';
    lastTickMs = nowMs;
    return getSnapshot();
  }

  function pause(nowMs = nowFn()) {
    if (status !== 'running') {
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }
    const result = tick(nowMs);
    if (status === 'running') {
      status = 'paused';
      lastTickMs = null;
    }
    return { snapshot: getSnapshot(), triggeredBells: result.triggeredBells };
  }

  function toggle(nowMs = nowFn()) {
    if (status === 'running') {
      return pause(nowMs);
    }
    start(null, nowMs);
    return { snapshot: getSnapshot(), triggeredBells: [] };
  }

  function switchSide(nowMs = nowFn()) {
    let triggeredBells = [];
    if (status === 'finished') {
      return { snapshot: getSnapshot(), triggeredBells };
    }
    if (status === 'running') {
      const tickRes = tick(nowMs);
      triggeredBells = tickRes.triggeredBells;
      if (status === 'finished') {
        return { snapshot: getSnapshot(), triggeredBells };
      }
      // If tick already auto-switched sides due to exhaustion, avoid double-switching
      if (triggeredBells.some((b) => b.kind === 'side-exhausted')) {
        return { snapshot: getSnapshot(), triggeredBells };
      }
    }

    const next = otherSide(activeSide);
    if (!sides[next].exhausted) {
      activeSide = next;
    }
    if (!sides[activeSide].exhausted) {
      status = 'running';
      lastTickMs = nowMs;
    }
    return { snapshot: getSnapshot(), triggeredBells };
  }

  function selectSide(sideId, nowMs = nowFn()) {
    if (sideId !== 'A' && sideId !== 'B') {
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }
    if (sides[sideId].exhausted || status === 'finished') {
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }
    let triggeredBells = [];
    if (status === 'running' && activeSide !== sideId) {
      const tickRes = tick(nowMs);
      triggeredBells = tickRes.triggeredBells;
      if (status === 'finished') {
        return { snapshot: getSnapshot(), triggeredBells };
      }
    }
    activeSide = sideId;
    if (status === 'running') {
      lastTickMs = nowMs;
    }
    return { snapshot: getSnapshot(), triggeredBells };
  }

  function reset() {
    status = 'idle';
    activeSide = 'A';
    lastTickMs = null;
    sides = createInitialSides(config);
    return getSnapshot();
  }

  function tick(nowMs = nowFn()) {
    if (status !== 'running') {
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }
    if (lastTickMs === null) {
      lastTickMs = nowMs;
      return { snapshot: getSnapshot(), triggeredBells: [] };
    }

    const delta = Math.max(0, nowMs - lastTickMs);
    lastTickMs = nowMs;

    const current = sides[activeSide];
    current.elapsedMs += delta;

    const triggeredBells = [];
    if (current.elapsedMs >= current.durationMs) {
      current.elapsedMs = current.durationMs;
      current.exhausted = true;

      const other = sides[otherSide(activeSide)];
      if (!other.exhausted) {
        triggeredBells.push({
          id: `side-exhausted-${current.id}`,
          strikes: 2,
          label: `${current.label} Time Up`,
          side: current.id,
          kind: 'side-exhausted'
        });
        activeSide = other.id;
        if (config.autoSwitchOnExhaust) {
          status = 'running';
          lastTickMs = nowMs;
        } else {
          status = 'paused';
          lastTickMs = null;
        }
      } else {
        status = 'finished';
        lastTickMs = null;
        triggeredBells.push({
          id: 'crossfire-complete',
          strikes: 3,
          label: 'Crossfire Complete',
          side: current.id,
          kind: 'crossfire-complete'
        });
      }
    }

    return { snapshot: getSnapshot(), triggeredBells };
  }

  function adjustActiveSide(deltaSec) {
    const side = sides[activeSide];
    const nextMs = Math.min(side.durationMs, Math.max(0, side.elapsedMs + deltaSec * 1000));
    side.elapsedMs = nextMs;
    side.exhausted = side.elapsedMs >= side.durationMs;

    if (sides.A.exhausted && sides.B.exhausted) {
      status = 'finished';
      lastTickMs = null;
    } else if (side.exhausted) {
      activeSide = otherSide(activeSide);
      if (status === 'running' && !config.autoSwitchOnExhaust) {
        status = 'paused';
        lastTickMs = null;
      }
    } else if (status === 'finished') {
      status = 'paused';
    }
    return getSnapshot();
  }

  function setConfig(nextConfig) {
    config = validateCrossfireConfig(nextConfig);
    reset();
    return getSnapshot();
  }

  function updateSettings(partialSettings) {
    settings = validateSettings({ ...settings, ...partialSettings });
    return getSnapshot();
  }

  function computeSideAlert(side) {
    if (!settings.colorAlertsEnabled) return 'normal';
    const remainingMs = Math.max(0, side.durationMs - side.elapsedMs);
    if (side.exhausted) return 'timeup';
    if (status === 'idle' && side.elapsedMs === 0) return 'normal';
    if (settings.criticalThresholdSec > 0 && remainingMs <= settings.criticalThresholdSec * 1000) {
      return 'critical';
    }
    if (settings.warningThresholdSec > 0 && remainingMs <= settings.warningThresholdSec * 1000) {
      return 'warning';
    }
    return 'normal';
  }

  function buildSideSnapshot(side) {
    const remainingMs = Math.max(0, side.durationMs - side.elapsedMs);
    const remainingDisplaySec = remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
    const elapsedSec = Math.floor(side.elapsedMs / 1000);
    const showingCustomText = side.exhausted && settings.timeUpMode === 'text';

    let displayText;
    if (showingCustomText) {
      displayText = settings.timeUpText;
    } else if (settings.countDirection === 'up') {
      displayText = formatSeconds(elapsedSec);
    } else {
      displayText = formatSeconds(remainingDisplaySec);
    }

    const subText = side.exhausted
      ? 'Time exhausted'
      : settings.countDirection === 'up'
        ? `${formatSeconds(remainingDisplaySec)} remaining`
        : `Elapsed ${formatSeconds(elapsedSec)}`;

    return {
      id: side.id,
      label: side.label,
      durationMs: side.durationMs,
      elapsedMs: side.elapsedMs,
      remainingMs,
      exhausted: side.exhausted,
      isActive: activeSide === side.id && status !== 'finished',
      showingCustomText,
      displayText,
      subText,
      alertLevel: computeSideAlert(side),
      progressRatio: side.durationMs > 0 ? Math.min(1, side.elapsedMs / side.durationMs) : 0
    };
  }

  function getSnapshot() {
    const sideA = buildSideSnapshot(sides.A);
    const sideB = buildSideSnapshot(sides.B);
    const active = activeSide === 'A' ? sideA : sideB;

    let phaseLabel = 'Ready';
    if (status === 'finished') {
      phaseLabel = 'Crossfire Complete';
    } else if (sides.A.exhausted || sides.B.exhausted) {
      const remainingName = sides.A.exhausted ? sides.B.label : sides.A.label;
      phaseLabel = `${remainingName} Remaining Time`;
    } else if (status === 'running') {
      phaseLabel = `${active.label} Speaking`;
    } else if (status === 'paused') {
      phaseLabel = `Paused (${active.label})`;
    }

    const alertLevel = status === 'finished' ? 'timeup' : active.alertLevel;

    return {
      mode: 'crossfire',
      status,
      config,
      settings,
      activeSide,
      sides: { A: sideA, B: sideB },
      bothExhausted: sides.A.exhausted && sides.B.exhausted,
      canSwitch: !sides[otherSide(activeSide)].exhausted && status !== 'finished',
      phaseLabel,
      alertLevel
    };
  }

  return {
    start,
    pause,
    toggle,
    switchSide,
    selectSide,
    reset,
    tick,
    adjustActiveSide,
    setConfig,
    updateSettings,
    getSnapshot
  };
}

// --- audio.js ---
/**
 * Zero-dependency Web Audio API bell / knock / chime synthesizer.
 * Designed for crisp audibility across classrooms and debate halls,
 * working completely offline in single-file HTML mode.
 */

function createAudioEngine() {
  let audioCtx = null;

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function scheduleBrassBell(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    master.connect(ctx.destination);

    const partials = [
      { freq: 1046.5, amp: 0.55, decay: 1.15 },
      { freq: 2093.0, amp: 0.30, decay: 0.72 },
      { freq: 2816.0, amp: 0.22, decay: 0.48 },
      { freq: 4186.0, amp: 0.12, decay: 0.28 }
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(p.amp, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + p.decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime);
      osc.stop(startTime + p.decay + 0.03);
    }

    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(3400, startTime);
    clickOsc.frequency.exponentialRampToValueAtTime(900, startTime + 0.025);
    clickGain.gain.setValueAtTime(0.28, startTime);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);
    clickOsc.connect(clickGain);
    clickGain.connect(master);
    clickOsc.start(startTime);
    clickOsc.stop(startTime + 0.035);
  }

  function scheduleTableKnock(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume), startTime);
    master.connect(ctx.destination);

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(320, startTime);
    bodyOsc.frequency.exponentialRampToValueAtTime(115, startTime + 0.065);
    bodyGain.gain.setValueAtTime(0.0001, startTime);
    bodyGain.gain.linearRampToValueAtTime(0.95, startTime + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(master);
    bodyOsc.start(startTime);
    bodyOsc.stop(startTime + 0.1);

    const bufferSize = Math.floor(ctx.sampleRate * 0.04);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.85, startTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.04);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start(startTime);
    noise.stop(startTime + 0.045);
  }

  function scheduleSoftChime(ctx, startTime, volume) {
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.0001, volume * 0.8), startTime);
    master.connect(ctx.destination);

    const notes = [
      { freq: 880, offset: 0, decay: 0.65, amp: 0.55 },
      { freq: 1318.5, offset: 0.04, decay: 0.55, amp: 0.3 }
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, startTime + n.offset);
      gain.gain.setValueAtTime(0.0001, startTime + n.offset);
      gain.gain.exponentialRampToValueAtTime(n.amp, startTime + n.offset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + n.offset + n.decay);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime + n.offset);
      osc.stop(startTime + n.offset + n.decay + 0.03);
    }
  }

  function ring(strikes = 1, profile = 'bell', volume = 0.85) {
    const ctx = ensureContext();
    if (!ctx) return false;
    const count = Math.min(3, Math.max(1, Math.round(strikes)));
    const safeVol = Math.min(1, Math.max(0, Number(volume) || 0));
    if (safeVol <= 0) return false;

    const spacingSec = profile === 'knock' ? 0.19 : 0.28;
    const baseTime = ctx.currentTime + 0.015;

    for (let i = 0; i < count; i += 1) {
      const t = baseTime + i * spacingSec;
      if (profile === 'knock') {
        scheduleTableKnock(ctx, t, safeVol);
      } else if (profile === 'chime') {
        scheduleSoftChime(ctx, t, safeVol);
      } else {
        scheduleBrassBell(ctx, t, safeVol);
      }
    }
    return true;
  }

  return {
    unlock: ensureContext,
    ring
  };
}

// --- app.js ---
/**
 * Debate Timer UI controller.
 * Minimal Apple / Material 3 UI with animated dropdown menus, icon-only controls,
 * Prep timers + SSSDC Reply Conferral + Prev/Next/Skip round stepper,
 * Crossfire dual-clock mode, POI flashes, and flexible export/bake.
 */





const STORAGE_PREFIX = 'debate-timer-state:v3';
const LEGACY_STORAGE_PREFIX = 'debate-timer-state:v2';

// Capture clean unmutated HTML at load time so file:// offline copies can re-export cleanly.
const INITIAL_DOCUMENT_HTML =
  typeof document !== 'undefined' && document.documentElement
    ? `<!DOCTYPE html>\n${document.documentElement.outerHTML}`
    : '';

function escapeJsonForScriptTag(jsonString) {
  return jsonString
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function injectBakedConfigIntoHtml(htmlTemplate, bakedObject) {
  const safeJson = escapeJsonForScriptTag(JSON.stringify(bakedObject || {}));
  const tagPattern = /<script\s+id=["']baked-config["']\s+type=["']application\/json["'][^>]*>[\s\S]*?<\/script>/i;
  const replacement = `<script id="baked-config" type="application/json">${safeJson}</script>`;
  if (tagPattern.test(htmlTemplate)) {
    return htmlTemplate.replace(tagPattern, () => replacement);
  }
  return htmlTemplate.replace('</head>', () => `  ${replacement}\n</head>`);
}

// The host site picks its default theme with <meta name="debate-timer-theme">.
function getSiteDefaultSettings() {
  const theme = document.querySelector('meta[name="debate-timer-theme"]')?.getAttribute('content');
  return validateSettings({ ...cloneValue(DEFAULT_SETTINGS), theme });
}

function readBakedConfigFromDom() {
  const el = document.getElementById('baked-config');
  if (!el) return null;
  const rawText = (el.textContent || '').trim();
  if (!rawText || rawText === '{}') return null;
  try {
    const parsed = JSON.parse(rawText);
    const validated = parseImportPayload(parsed);
    if (!validated) return null;
    return {
      bakedId: typeof parsed.bakedId === 'string' ? parsed.bakedId.slice(0, 40) : 'baked',
      presets: validated.presets,
      settings: validated.settings
    };
  } catch {
    return null;
  }
}

function initDebateTimerApp() {
  if (typeof document === 'undefined') return;

  const bakedConfig = readBakedConfigFromDom();
  const storageKey = bakedConfig ? `${STORAGE_PREFIX}:${bakedConfig.bakedId}` : STORAGE_PREFIX;
  const audio = createAudioEngine();

  // Application state
  let settings = getSiteDefaultSettings();
  let presets = getDefaultPresets();
  let activePresetId = presets[0].id;
  let activeSpeechId = 'substantive';

  let roundStepper = createRoundStepper(presets[0].speakers);
  let speechEngine = null;
  let crossfireEngine = null;

  let rafId = null;
  let bgIntervalId = null;
  let toastTimeout = null;
  let poiFlashTimeout = null;
  let wakeLockSentinel = null;
  let activeInfoTrigger = null;
  let fsHudOverride = null; // null = follow settings, true = reveal windowed HUD, false = hide HUD in fullscreen

  // Export modal state
  let exportScope = 'all'; // 'all' | 'timers' | 'selected'
  let selectedExportIds = new Set();

  // Preset editor working state
  let editorTargetPresetId = null;
  let editorIsNew = false;
  let editorDraftSpeeches = [];
  let editorDraftSpeakers = [];

  const $ = (id) => document.getElementById(id);
  const els = {
    body: document.body,
    poiFlashOverlay: $('poiFlashOverlay'),
    // Top bar & popovers
    presetMenuBtn: $('presetMenuBtn'),
    activePresetLabel: $('activePresetLabel'),
    presetMenu: $('presetMenu'),
    presetMenuList: $('presetMenuList'),
    menuEditPresetBtn: $('menuEditPresetBtn'),
    menuNewPresetBtn: $('menuNewPresetBtn'),
    muteToggleBtn: $('muteToggleBtn'),
    muteIcon: $('muteIcon'),
    fullscreenBtn: $('fullscreenBtn'),
    settingsBtn: $('settingsBtn'),
    moreMenuBtn: $('moreMenuBtn'),
    moreMenu: $('moreMenu'),
    menuDirectionBtn: $('menuDirectionBtn'),
    menuDirectionLabel: $('menuDirectionLabel'),
    menuExportBtn: $('menuExportBtn'),
    // Compact round stepper
    roundStepperRow: $('roundStepperRow'),
    prevSpeakerBtn: $('prevSpeakerBtn'),
    nextSpeakerBtn: $('nextSpeakerBtn'),
    skipSpeakerBtn: $('skipSpeakerBtn'),
    roundMenuBtn: $('roundMenuBtn'),
    currentStepLabel: $('currentStepLabel'),
    currentStepDur: $('currentStepDur'),
    roundMenu: $('roundMenu'),
    roundSequenceList: $('roundSequenceList'),
    speechQuickDivider: $('speechQuickDivider'),
    speechQuickHeading: $('speechQuickHeading'),
    speechTypeMenuList: $('speechTypeMenuList'),
    // Speech stage
    speechTimerCard: $('speechTimerCard'),
    clockReadout: $('clockReadout'),
    subReadout: $('subReadout'),
    timelineWrap: $('timelineWrap'),
    timelineProtectedStart: $('timelineProtectedStart'),
    timelineProtectedEnd: $('timelineProtectedEnd'),
    timelineFill: $('timelineFill'),
    timelineMarkers: $('timelineMarkers'),
    // Crossfire stage
    crossfireStage: $('crossfireStage'),
    crossfireCardA: $('crossfireCardA'),
    crossfireCardB: $('crossfireCardB'),
    crossfireLabelA: $('crossfireLabelA'),
    crossfireLabelB: $('crossfireLabelB'),
    crossfireStateA: $('crossfireStateA'),
    crossfireStateB: $('crossfireStateB'),
    crossfireClockA: $('crossfireClockA'),
    crossfireClockB: $('crossfireClockB'),
    crossfireSubA: $('crossfireSubA'),
    crossfireSubB: $('crossfireSubB'),
    crossfireFillA: $('crossfireFillA'),
    crossfireFillB: $('crossfireFillB'),
    // Dock
    resetBtn: $('resetBtn'),
    startPauseBtn: $('startPauseBtn'),
    startPauseIcon: $('startPauseIcon'),
    switchTeamBtn: $('switchTeamBtn'),
    manualBellBtn: $('manualBellBtn'),
    fsHudToggleBtn: $('fsHudToggleBtn'),
    exitFullscreenBtn: $('exitFullscreenBtn'),
    toast: $('toast'),
    infoPopover: $('infoPopover'),
    // Settings modal
    settingsModal: $('settingsModal'),
    settingDirectionGroup: $('settingDirectionGroup'),
    settingTimeUpModeGroup: $('settingTimeUpModeGroup'),
    settingTimeUpTextWrap: $('settingTimeUpTextWrap'),
    settingTimeUpText: $('settingTimeUpText'),
    settingSpeakerBarGroup: $('settingSpeakerBarGroup'),
    settingSubReadoutGroup: $('settingSubReadoutGroup'),
    settingTimelineGroup: $('settingTimelineGroup'),
    settingWakeLock: $('settingWakeLock'),
    settingColorAlerts: $('settingColorAlerts'),
    settingColorStyleGroup: $('settingColorStyleGroup'),
    settingWarningSec: $('settingWarningSec'),
    settingCriticalSec: $('settingCriticalSec'),
    settingPoiFlash: $('settingPoiFlash'),
    testPoiStartFlashBtn: $('testPoiStartFlashBtn'),
    testPoiEndFlashBtn: $('testPoiEndFlashBtn'),
    settingSoundEnabled: $('settingSoundEnabled'),
    settingSoundProfileGroup: $('settingSoundProfileGroup'),
    settingVolume: $('settingVolume'),
    volumeValueLabel: $('volumeValueLabel'),
    settingThemeGroup: $('settingThemeGroup'),
    openExportFromSettingsBtn: $('openExportFromSettingsBtn'),
    resetAllBtn: $('resetAllBtn'),
    // Export modal
    exportModal: $('exportModal'),
    exportScopeGroup: $('exportScopeGroup'),
    exportChecklistWrap: $('exportChecklistWrap'),
    exportPresetChecklist: $('exportPresetChecklist'),
    selectAllExportBtn: $('selectAllExportBtn'),
    selectNoneExportBtn: $('selectNoneExportBtn'),
    includeSettingsSelectedCheck: $('includeSettingsSelectedCheck'),
    downloadBakedHtmlBtn: $('downloadBakedHtmlBtn'),
    downloadCleanHtmlBtn: $('downloadCleanHtmlBtn'),
    exportSelectedJsonBtn: $('exportSelectedJsonBtn'),
    copySelectedShareLinkBtn: $('copySelectedShareLinkBtn'),
    importReplaceModeCheck: $('importReplaceModeCheck'),
    importJsonBtn: $('importJsonBtn'),
    importJsonInput: $('importJsonInput'),
    // Preset editor modal
    presetModal: $('presetModal'),
    presetModalTitle: $('presetModalTitle'),
    presetEditorForm: $('presetEditorForm'),
    editorName: $('editorName'),
    editorShortName: $('editorShortName'),
    editorMode: $('editorMode'),
    editorDescription: $('editorDescription'),
    speechModeEditorSection: $('speechModeEditorSection'),
    crossfireModeEditorSection: $('crossfireModeEditorSection'),
    addPrepBtn: $('addPrepBtn'),
    addSpeechBtn: $('addSpeechBtn'),
    speechEditorList: $('speechEditorList'),
    seqTemplateBar: $('seqTemplateBar'),
    addSpeakerStepBtn: $('addSpeakerStepBtn'),
    speakerEditorList: $('speakerEditorList'),
    editorCrossfireSideA: $('editorCrossfireSideA'),
    editorCrossfireTimeA: $('editorCrossfireTimeA'),
    editorCrossfireSideB: $('editorCrossfireSideB'),
    editorCrossfireTimeB: $('editorCrossfireTimeB'),
    editorCrossfireAutoSwitch: $('editorCrossfireAutoSwitch'),
    copyShareLinkBtn: $('copyShareLinkBtn'),
    duplicatePresetBtn: $('duplicatePresetBtn'),
    deleteOrResetPresetBtn: $('deleteOrResetPresetBtn')
  };

  const DROPDOWNS = [
    { btn: els.presetMenuBtn, menu: els.presetMenu },
    { btn: els.roundMenuBtn, menu: els.roundMenu },
    { btn: els.moreMenuBtn, menu: els.moreMenu }
  ];

  function closeAllDropdowns(exceptMenu = null) {
    for (const d of DROPDOWNS) {
      if (d.menu === exceptMenu) continue;
      d.menu.classList.remove('open');
      d.menu.setAttribute('aria-hidden', 'true');
      d.btn.setAttribute('aria-expanded', 'false');
    }
  }

  function positionDropdown(btn, menu) {
    menu.style.setProperty('--popover-shift-x', '0px');
    menu.style.maxHeight = '';
    const margin = 12;
    const anchorRect = btn.getBoundingClientRect();
    const menuWidth = menu.offsetWidth || 248;
    let idealLeft;
    if (menu.classList.contains('align-center')) {
      idealLeft = anchorRect.left + anchorRect.width / 2 - menuWidth / 2;
    } else if (menu.classList.contains('align-right')) {
      idealLeft = anchorRect.right - menuWidth;
    } else {
      idealLeft = anchorRect.left;
    }
    let shiftX = 0;
    if (idealLeft < margin) {
      shiftX = margin - idealLeft;
    } else if (idealLeft + menuWidth > window.innerWidth - margin) {
      shiftX = window.innerWidth - margin - (idealLeft + menuWidth);
    }
    menu.style.setProperty('--popover-shift-x', `${Math.round(shiftX)}px`);

    const availableBelow = Math.floor(window.innerHeight - anchorRect.bottom - 20);
    if (availableBelow > 120) {
      menu.style.maxHeight = `${Math.min(440, availableBelow)}px`;
    }
  }

  function toggleDropdown(btn, menu) {
    const isOpen = menu.classList.contains('open');
    closeAllDropdowns();
    if (!isOpen) {
      positionDropdown(btn, menu);
      menu.classList.add('open');
      menu.setAttribute('aria-hidden', 'false');
      btn.setAttribute('aria-expanded', 'true');
    }
  }

  function hideInfoPopover() {
    els.infoPopover.classList.remove('open');
    els.infoPopover.setAttribute('aria-hidden', 'true');
    if (activeInfoTrigger) {
      activeInfoTrigger.classList.remove('active');
      activeInfoTrigger = null;
    }
  }

  function toggleInfoPopover(triggerBtn) {
    if (activeInfoTrigger === triggerBtn && els.infoPopover.classList.contains('open')) {
      hideInfoPopover();
      return;
    }
    hideInfoPopover();
    const text = triggerBtn.getAttribute('data-info') || '';
    if (!text) return;
    els.infoPopover.textContent = text;
    els.infoPopover.classList.add('open');
    els.infoPopover.setAttribute('aria-hidden', 'false');
    triggerBtn.classList.add('active');
    activeInfoTrigger = triggerBtn;

    const rect = triggerBtn.getBoundingClientRect();
    const popRect = els.infoPopover.getBoundingClientRect();
    const margin = 10;
    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));
    let top = rect.top - popRect.height - 8;
    if (top < margin) top = rect.bottom + 8;
    els.infoPopover.style.left = `${left}px`;
    els.infoPopover.style.top = `${top}px`;
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toast.classList.remove('visible');
    }, 2600);
  }

  function syncDisplayVisibilityAttrs() {
    const isFs = Boolean(document.fullscreenElement);
    const stepperVis = settings.speakerBarVisibility;
    const subVis = settings.subReadoutVisibility;
    const timelineVis = settings.timelineVisibility;

    els.body.dataset.showStepper = stepperVis;
    els.body.dataset.showSubreadout = subVis;
    els.body.dataset.showTimeline = timelineVis;

    const hasWindowed =
      stepperVis === 'windowed' || subVis === 'windowed' || timelineVis === 'windowed';
    const hideInFs = (vis, isStepper) => {
      if (!isFs) return false;
      if (vis === 'off') return true;
      if (fsHudOverride === true) return false;
      if (fsHudOverride === false) return vis === 'windowed' || (!hasWindowed && isStepper);
      return vis === 'windowed';
    };

    const hideStepper = hideInFs(stepperVis, true);
    const hideSub = hideInFs(subVis, false);
    const hideTimeline = hideInFs(timelineVis, false);

    els.body.dataset.fsStepper = hideStepper ? 'hidden' : 'shown';
    els.body.dataset.fsSubreadout = hideSub ? 'hidden' : 'shown';
    els.body.dataset.fsTimeline = hideTimeline ? 'hidden' : 'shown';

    if (els.fsHudToggleBtn) {
      const canToggle = hasWindowed || stepperVis === 'always';
      els.fsHudToggleBtn.hidden = !canToggle;
      const anyHidden = hideStepper || hideSub || hideTimeline;
      els.fsHudToggleBtn.title = anyHidden
        ? 'Show on-screen display (H)'
        : 'Hide on-screen display (H)';
    }
  }

  function toggleFullscreenHud() {
    if (!document.fullscreenElement) return;
    closeAllDropdowns();
    const anyHidden =
      (settings.speakerBarVisibility !== 'off' && els.body.dataset.fsStepper === 'hidden') ||
      (settings.subReadoutVisibility !== 'off' && els.body.dataset.fsSubreadout === 'hidden') ||
      (settings.timelineVisibility !== 'off' && els.body.dataset.fsTimeline === 'hidden');
    fsHudOverride = anyHidden;
    syncDisplayVisibilityAttrs();
  }

  function triggerPoiFlash(kind) {
    if (!settings.poiFlashEnabled && kind !== 'preview-start' && kind !== 'preview-end') return;
    const overlay = els.poiFlashOverlay;
    overlay.classList.remove('flash-poi-start', 'flash-poi-end');
    void overlay.offsetWidth;
    const cls =
      kind === 'protected-start' || kind === 'preview-start'
        ? 'flash-poi-start'
        : 'flash-poi-end';
    overlay.classList.add(cls);
    clearTimeout(poiFlashTimeout);
    poiFlashTimeout = setTimeout(() => {
      overlay.classList.remove('flash-poi-start', 'flash-poi-end');
    }, 1050);
  }

  function pulseClock() {
    els.clockReadout.classList.remove('bell-flash');
    void els.clockReadout.offsetWidth;
    els.clockReadout.classList.add('bell-flash');
  }

  function saveState() {
    try {
      const payload = {
        schemaVersion: SCHEMA_VERSION,
        settings,
        presets,
        activePresetId,
        activeSpeechId,
        activeStepIdx: roundStepper.getState().currentIndex
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage restrictions
    }
  }

  function loadState() {
    if (bakedConfig) {
      if (bakedConfig.settings) settings = validateSettings(bakedConfig.settings);
      if (bakedConfig.presets && bakedConfig.presets.length > 0) presets = bakedConfig.presets;
    }

    let restoredStepIdx = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.settings) settings = validateSettings(parsed.settings);
          if (Array.isArray(parsed.presets) && parsed.presets.length > 0) {
            const validPresets = parsed.presets.map(validatePreset).filter(Boolean);
            if (validPresets.length > 0) {
              // Ensure newly added official presets (e.g. AP, WSC) appear for existing users
              if (!bakedConfig) {
                for (const official of OFFICIAL_PRESETS) {
                  if (!validPresets.some((p) => p.id === official.id)) {
                    const insertAt = Math.max(0, validPresets.length - 1);
                    validPresets.splice(insertAt, 0, cloneValue(official));
                  }
                }
              }
              presets = validPresets;
            }
          }
          if (typeof parsed.activePresetId === 'string') activePresetId = parsed.activePresetId;
          if (typeof parsed.activeSpeechId === 'string') activeSpeechId = parsed.activeSpeechId;
          if (typeof parsed.activeStepIdx === 'number') restoredStepIdx = parsed.activeStepIdx;
        }
      } else if (!bakedConfig) {
        // Gently migrate user settings & custom presets from v2 while refreshing official presets with Prep + Conferral
        const legacyRaw = localStorage.getItem(LEGACY_STORAGE_PREFIX);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw);
          if (legacy?.settings) settings = validateSettings(legacy.settings);
          if (Array.isArray(legacy?.presets)) {
            const customOnly = legacy.presets
              .filter((p) => p && p.category === 'custom')
              .map(validatePreset)
              .filter(Boolean);
            if (customOnly.length > 0) {
              presets = [...getDefaultPresets(), ...customOnly];
            }
          }
        }
      }
    } catch {
      // Keep clean defaults
    }

    applyUrlHashConfig();
    applyUrlTheme();
    ensureValidSelection(restoredStepIdx);
  }

  // ?theme=dialogic-kid opens the timer in that theme, over any saved choice.
  function applyUrlTheme() {
    const theme = new URLSearchParams(window.location.search).get('theme');
    if (THEMES.includes(theme)) settings.theme = theme;
  }

  function applyUrlHashConfig() {
    const hash = window.location.hash || '';
    const match = hash.match(/config=([A-Za-z0-9\-_]+)/);
    if (!match) return;
    const decoded = decodeShareConfig(match[1]);
    if (!decoded) return;

    let importedCount = 0;
    if (decoded.settings) settings = validateSettings(decoded.settings);
    if (decoded.presets && decoded.presets.length > 0) {
      for (const incoming of decoded.presets) {
        const idx = presets.findIndex((p) => p.id === incoming.id);
        if (idx >= 0) presets[idx] = incoming;
        else presets.push(incoming);
        activePresetId = incoming.id;
        importedCount += 1;
      }
    }
    saveState();
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // Ignore on file:// origins
    }
    if (importedCount > 0 || decoded.settings) {
      showToast(
        importedCount > 0
          ? `Loaded ${importedCount} shared format${importedCount > 1 ? 's' : ''}`
          : 'Loaded shared settings'
      );
    }
  }

  function getActivePreset() {
    return presets.find((p) => p.id === activePresetId) || presets[0];
  }

  function getActiveSpeech() {
    const preset = getActivePreset();
    return preset.speeches.find((s) => s.id === activeSpeechId) || preset.speeches[0];
  }

  function ensureValidSelection(preferredStepIdx = null) {
    if (presets.length === 0) presets = getDefaultPresets();
    const preset = getActivePreset();
    activePresetId = preset.id;

    const steps = preset.speakers || [];
    const startIdx =
      preferredStepIdx !== null && preferredStepIdx >= 0 && preferredStepIdx < steps.length
        ? preferredStepIdx
        : getInitialStepIndex(steps);
    roundStepper = createRoundStepper(steps, startIdx);

    const stepState = roundStepper.getState();
    if (stepState.currentStep && preset.speeches.some((s) => s.id === stepState.currentStep.speechId)) {
      activeSpeechId = stepState.currentStep.speechId;
    } else if (!preset.speeches.some((s) => s.id === activeSpeechId)) {
      const nonPrep = preset.speeches.find((s) => s.id !== 'prep') || preset.speeches[0];
      activeSpeechId = nonPrep.id;
    }
  }

  async function syncWakeLock(isRunning) {
    if (!('wakeLock' in navigator)) return;
    if (isRunning && settings.wakeLockEnabled) {
      if (!wakeLockSentinel) {
        try {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
          wakeLockSentinel.addEventListener('release', () => {
            wakeLockSentinel = null;
          });
        } catch {
          // Ignore wake lock rejection
        }
      }
    } else if (wakeLockSentinel) {
      try {
        await wakeLockSentinel.release();
      } catch {
        // Ignore
      }
      wakeLockSentinel = null;
    }
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (bgIntervalId !== null) {
      clearInterval(bgIntervalId);
      bgIntervalId = null;
    }
    syncWakeLock(false);
  }

  function handleTriggeredBells(triggeredBells) {
    if (!triggeredBells || triggeredBells.length === 0) return;
    for (const bell of triggeredBells) {
      if (settings.soundEnabled) {
        audio.ring(bell.strikes, settings.soundProfile, settings.soundVolume);
      }
      if (bell.kind === 'protected-start' || bell.kind === 'protected-end') {
        triggerPoiFlash(bell.kind);
      }
    }
    if (getActivePreset().mode !== 'crossfire') pulseClock();
  }

  function isCurrentlyRunning() {
    const preset = getActivePreset();
    return preset.mode === 'crossfire'
      ? crossfireEngine.getSnapshot().status === 'running'
      : speechEngine.getSnapshot().status === 'running';
  }

  function stepTick() {
    const preset = getActivePreset();
    const now = Date.now();
    if (preset.mode === 'crossfire') {
      const { snapshot, triggeredBells } = crossfireEngine.tick(now);
      handleTriggeredBells(triggeredBells);
      renderCrossfireSnapshot(snapshot);
      if (snapshot.status !== 'running') stopLoop();
    } else {
      const { snapshot, triggeredBells } = speechEngine.tick(now);
      handleTriggeredBells(triggeredBells);
      renderSpeechSnapshot(snapshot);
      if (snapshot.status !== 'running') stopLoop();
    }
  }

  function startLoop() {
    stopLoop();
    syncWakeLock(true);
    const frame = () => {
      stepTick();
      if (isCurrentlyRunning()) rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    bgIntervalId = setInterval(() => {
      if (isCurrentlyRunning()) stepTick();
      else stopLoop();
    }, 250);
  }

  function rebuildActiveEngine() {
    stopLoop();
    const preset = getActivePreset();
    if (preset.mode === 'crossfire') {
      crossfireEngine = createCrossfireEngine(preset.crossfire, settings);
      speechEngine = createTimerEngine(preset.speeches[0], settings);
    } else {
      speechEngine = createTimerEngine(getActiveSpeech(), settings);
      crossfireEngine = createCrossfireEngine(null, settings);
    }
  }

  // --- Rendering ---

  function applyThemeAndStyleAttrs(alertLevel) {
    els.body.dataset.theme = settings.theme;
    els.body.dataset.colorStyle = settings.colorStyle;
    els.body.dataset.alert = alertLevel;
    els.body.dataset.mode = getActivePreset().mode;
  }

  function renderPresetMenu() {
    const active = getActivePreset();
    els.activePresetLabel.textContent = active.name;
    els.presetMenuList.innerHTML = '';

    for (const preset of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'menuitem';
      btn.className = `popover-item${preset.id === activePresetId ? ' active' : ''}`;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = preset.name;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'item-meta';
      if (preset.mode === 'crossfire') {
        const cf = validateCrossfireConfig(preset.crossfire);
        metaSpan.textContent = `${formatSeconds(cf.sideADurationSec)} dual`;
      } else {
        const mainSpeech = preset.speeches.find((s) => s.id === 'substantive') || preset.speeches[0];
        metaSpan.textContent = formatSeconds(mainSpeech.durationSec);
      }

      btn.appendChild(nameSpan);
      btn.appendChild(metaSpan);
      btn.addEventListener('click', () => {
        closeAllDropdowns();
        selectPreset(preset.id);
      });
      els.presetMenuList.appendChild(btn);
    }
  }

  function renderRoundStepper() {
    const preset = getActivePreset();
    const isCrossfire = preset.mode === 'crossfire';
    const stepState = roundStepper.getState();
    const hasSteps = stepState.totalCount > 0;
    const showRow = !isCrossfire && settings.speakerBarVisibility !== 'off';
    els.roundStepperRow.hidden = !showRow;
    if (!showRow) return;

    const activeSpeech = getActiveSpeech();
    if (hasSteps && stepState.currentStep && stepState.currentStep.speechId === activeSpeech.id) {
      els.currentStepLabel.textContent = stepState.currentStep.label;
    } else {
      els.currentStepLabel.textContent = activeSpeech.label;
    }
    els.currentStepDur.textContent = formatSeconds(activeSpeech.durationSec);

    els.prevSpeakerBtn.hidden = !hasSteps;
    els.nextSpeakerBtn.hidden = !hasSteps;
    els.skipSpeakerBtn.hidden = !hasSteps;
    els.prevSpeakerBtn.disabled = !stepState.canPrev;
    els.nextSpeakerBtn.disabled = !stepState.canNext;
    els.skipSpeakerBtn.disabled = !stepState.canSkip;

    // Populate Round Sequence popover
    els.roundSequenceList.innerHTML = '';
    stepState.steps.forEach((step, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'menuitem';
      const status = stepState.statuses[idx];
      const isCurrent = idx === stepState.currentIndex && step.speechId === activeSpeech.id;
      btn.className = `popover-item${isCurrent ? ' active' : ''}${status === 'done' ? ' step-done' : ''}${status === 'skipped' ? ' step-skipped' : ''}`;

      const lbl = document.createElement('span');
      lbl.textContent = step.label;

      const meta = document.createElement('span');
      meta.className = 'item-meta';
      const matchedSpeech = preset.speeches.find((s) => s.id === step.speechId);
      if (status === 'done') meta.textContent = 'Done';
      else if (status === 'skipped') meta.textContent = 'Skipped';
      else meta.textContent = matchedSpeech ? formatSeconds(matchedSpeech.durationSec) : '';

      btn.appendChild(lbl);
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        closeAllDropdowns();
        jumpToRoundStep(idx);
      });
      els.roundSequenceList.appendChild(btn);
    });

    // Populate Speech Types section inside same popover
    const showTypes = preset.speeches.length > 0;
    els.speechQuickDivider.hidden = !hasSteps || !showTypes;
    els.speechQuickHeading.hidden = !showTypes;
    els.speechTypeMenuList.innerHTML = '';
    for (const speech of preset.speeches) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'menuitem';
      btn.className = `popover-item${speech.id === activeSpeechId ? ' active' : ''}`;
      const lbl = document.createElement('span');
      lbl.textContent = speech.label;
      const meta = document.createElement('span');
      meta.className = 'item-meta';
      meta.textContent = formatSeconds(speech.durationSec);
      btn.appendChild(lbl);
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        closeAllDropdowns();
        selectSpeech(speech.id);
      });
      els.speechTypeMenuList.appendChild(btn);
    }
  }

  function renderModeChrome() {
    const preset = getActivePreset();
    const isCrossfire = preset.mode === 'crossfire';
    els.speechTimerCard.hidden = isCrossfire;
    els.crossfireStage.hidden = !isCrossfire;
    els.switchTeamBtn.hidden = !isCrossfire;

    renderRoundStepper();
    renderTopIcons();
  }

  function renderTopIcons() {
    els.muteToggleBtn.classList.toggle('is-muted', !settings.soundEnabled);
    els.muteToggleBtn.title = settings.soundEnabled ? 'Mute sound (M)' : 'Unmute sound (M)';
    els.muteIcon.innerHTML = settings.soundEnabled
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';

    els.menuDirectionLabel.textContent =
      settings.countDirection === 'up' ? 'Switch to Count Down' : 'Switch to Count Up';
  }

  function renderStartPauseButton(status) {
    const running = status === 'running';
    els.startPauseBtn.classList.toggle('is-running', running);
    els.startPauseBtn.setAttribute('aria-label', running ? 'Pause timer' : 'Start timer');
    els.startPauseIcon.innerHTML = running
      ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.2" height="16" rx="1.2"></rect><rect x="13.8" y="4" width="4.2" height="16" rx="1.2"></rect></svg>'
      : '<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 21 12 7 20 7 4"></polygon></svg>';
  }

  function renderSpeechTimeline(snapshot) {
    const timelineOff = settings.timelineVisibility === 'off';
    els.timelineWrap.hidden = timelineOff;
    if (timelineOff) return;

    const { speech, bells, progressRatio } = snapshot;
    const dur = speech.durationSec;

    if (speech.poisAllowed && dur > 0) {
      els.timelineProtectedStart.style.width = `${(speech.protectedStartSec / dur) * 100}%`;
      els.timelineProtectedEnd.style.width = `${(speech.protectedEndSec / dur) * 100}%`;
    } else {
      els.timelineProtectedStart.style.width = '0%';
      els.timelineProtectedEnd.style.width = '0%';
    }

    els.timelineFill.style.width = `${Math.min(100, progressRatio * 100)}%`;

    els.timelineMarkers.innerHTML = '';
    for (const bell of bells) {
      if (bell.timeSec > 0 && bell.timeSec < dur) {
        const marker = document.createElement('div');
        marker.className = 'timeline-marker';
        marker.style.left = `${(bell.timeSec / dur) * 100}%`;
        els.timelineMarkers.appendChild(marker);
      }
    }
  }

  function renderSpeechSnapshot(snapshot) {
    applyThemeAndStyleAttrs(snapshot.alertLevel);

    els.clockReadout.textContent = snapshot.primaryTimeText;
    els.clockReadout.classList.toggle('custom-text-mode', Boolean(snapshot.showingCustomTimeUpText));
    els.subReadout.textContent = snapshot.secondaryTimeText;

    renderSpeechTimeline(snapshot);
    renderStartPauseButton(snapshot.status);
  }

  function renderCrossfireSnapshot(snapshot) {
    applyThemeAndStyleAttrs(snapshot.alertLevel);

    const pairs = [
      {
        side: snapshot.sides.A,
        card: els.crossfireCardA,
        labelEl: els.crossfireLabelA,
        stateEl: els.crossfireStateA,
        clockEl: els.crossfireClockA,
        subEl: els.crossfireSubA,
        fillEl: els.crossfireFillA
      },
      {
        side: snapshot.sides.B,
        card: els.crossfireCardB,
        labelEl: els.crossfireLabelB,
        stateEl: els.crossfireStateB,
        clockEl: els.crossfireClockB,
        subEl: els.crossfireSubB,
        fillEl: els.crossfireFillB
      }
    ];

    for (const item of pairs) {
      const { side } = item;
      item.labelEl.textContent = side.label;
      item.clockEl.textContent = side.displayText;
      item.clockEl.classList.toggle('custom-text-mode', Boolean(side.showingCustomText));
      item.subEl.textContent = side.subText;
      item.fillEl.style.width = `${Math.min(100, side.progressRatio * 100)}%`;
      item.card.dataset.alert = side.alertLevel;
      item.card.classList.toggle('is-active', side.isActive);
      item.card.classList.toggle('is-exhausted', side.exhausted);

      if (side.exhausted) item.stateEl.textContent = 'Exhausted';
      else if (side.isActive && snapshot.status === 'running') item.stateEl.textContent = 'Speaking';
      else if (side.isActive) item.stateEl.textContent = 'Active';
      else item.stateEl.textContent = 'Standby';
    }

    els.switchTeamBtn.disabled = !snapshot.canSwitch;
    renderStartPauseButton(snapshot.status);
  }

  function renderCurrentView() {
    renderPresetMenu();
    renderModeChrome();
    syncDisplayVisibilityAttrs();
    const preset = getActivePreset();
    if (preset.mode === 'crossfire') {
      renderCrossfireSnapshot(crossfireEngine.getSnapshot());
    } else {
      renderSpeechSnapshot(speechEngine.getSnapshot());
    }
  }

  // --- User Actions ---

  function selectPreset(presetId) {
    if (!presets.some((p) => p.id === presetId)) return;
    activePresetId = presetId;
    const preset = getActivePreset();
    const steps = preset.speakers || [];
    roundStepper = createRoundStepper(steps, getInitialStepIndex(steps));
    const currentStep = roundStepper.getState().currentStep;
    if (currentStep && preset.speeches.some((s) => s.id === currentStep.speechId)) {
      activeSpeechId = currentStep.speechId;
    } else {
      const nonPrep = preset.speeches.find((s) => s.id !== 'prep') || preset.speeches[0];
      activeSpeechId = nonPrep.id;
    }
    rebuildActiveEngine();
    saveState();
    renderCurrentView();
  }

  function selectSpeech(speechId) {
    const preset = getActivePreset();
    if (!preset.speeches.some((s) => s.id === speechId)) return;
    activeSpeechId = speechId;
    const stepState = roundStepper.getState();
    const matchingIdx = stepState.steps.findIndex((sp) => sp.speechId === speechId);
    if (matchingIdx >= 0) roundStepper.jumpTo(matchingIdx);
    rebuildActiveEngine();
    saveState();
    renderCurrentView();
  }

  function applyStepState(stepState) {
    if (stepState.currentStep) {
      activeSpeechId = stepState.currentStep.speechId;
    }
    rebuildActiveEngine();
    saveState();
    renderCurrentView();
  }

  function jumpToRoundStep(idx) {
    applyStepState(roundStepper.jumpTo(idx));
  }

  function handlePrevSpeaker() {
    const state = roundStepper.prev();
    applyStepState(state);
  }

  function handleNextSpeaker() {
    const ran = speechEngine && speechEngine.getSnapshot().elapsedMs > 0;
    const state = roundStepper.next(ran);
    applyStepState(state);
  }

  function handleSkipSpeaker() {
    const before = roundStepper.getState().currentStep;
    const state = roundStepper.skip();
    applyStepState(state);
    if (before) showToast(`Skipped ${before.label}`);
  }

  function handleStartPause() {
    audio.unlock();
    const preset = getActivePreset();
    const now = Date.now();
    if (preset.mode === 'crossfire') {
      const { snapshot, triggeredBells } = crossfireEngine.toggle(now);
      handleTriggeredBells(triggeredBells);
      renderCrossfireSnapshot(snapshot);
      if (snapshot.status === 'running') startLoop();
      else stopLoop();
    } else {
      const { snapshot, triggeredBells } = speechEngine.toggle(now);
      handleTriggeredBells(triggeredBells);
      renderSpeechSnapshot(snapshot);
      if (snapshot.status === 'running') startLoop();
      else stopLoop();
    }
  }

  function handleReset() {
    stopLoop();
    const preset = getActivePreset();
    if (preset.mode === 'crossfire') {
      renderCrossfireSnapshot(crossfireEngine.reset());
    } else {
      renderSpeechSnapshot(speechEngine.reset());
    }
  }

  function handleCrossfireSwitch() {
    const preset = getActivePreset();
    if (preset.mode !== 'crossfire') return;
    audio.unlock();
    const { snapshot, triggeredBells } = crossfireEngine.switchSide(Date.now());
    handleTriggeredBells(triggeredBells);
    renderCrossfireSnapshot(snapshot);
    if (snapshot.status === 'running') startLoop();
    else stopLoop();
  }

  function handleCrossfireSelectSide(sideId) {
    const preset = getActivePreset();
    if (preset.mode !== 'crossfire') return;
    audio.unlock();
    const { snapshot, triggeredBells } = crossfireEngine.selectSide(sideId, Date.now());
    handleTriggeredBells(triggeredBells);
    renderCrossfireSnapshot(snapshot);
  }

  function handleManualBell(strikes = 1) {
    audio.unlock();
    audio.ring(strikes, settings.soundProfile, Math.max(0.25, settings.soundVolume));
    if (getActivePreset().mode !== 'crossfire') pulseClock();
  }

  function handleNudge(deltaSec) {
    const preset = getActivePreset();
    if (preset.mode === 'crossfire') {
      const snap = crossfireEngine.adjustActiveSide(deltaSec);
      renderCrossfireSnapshot(snap);
      if (snap.status !== 'running') stopLoop();
    } else {
      const snap = speechEngine.adjustTime(deltaSec);
      renderSpeechSnapshot(snap);
      if (snap.status !== 'running') stopLoop();
    }
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {
        showToast('Fullscreen unavailable');
      });
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function updateSettingsAndSync(partial) {
    settings = validateSettings({ ...settings, ...partial });
    const preset = getActivePreset();
    if (preset.mode === 'crossfire') {
      renderCrossfireSnapshot(crossfireEngine.updateSettings(settings));
    } else {
      const snap = speechEngine.updateSettings(settings);
      renderSpeechSnapshot(snap);
      if (snap.status !== 'running') stopLoop();
    }
    renderModeChrome();
    syncDisplayVisibilityAttrs();
    syncSettingsModalUi();
    saveState();
  }

  // --- Modals ---

  function openModal(modalEl) {
    closeAllDropdowns();
    hideInfoPopover();
    modalEl.hidden = false;
  }

  function closeModal(modalEl) {
    hideInfoPopover();
    modalEl.hidden = true;
  }

  function isAnyModalOpen() {
    return !els.settingsModal.hidden || !els.presetModal.hidden || !els.exportModal.hidden;
  }

  function setActiveInGroup(container, attr, value) {
    for (const btn of container.querySelectorAll('button')) {
      btn.classList.toggle('active', btn.getAttribute(attr) === value);
    }
  }

  function syncSettingsModalUi() {
    setActiveInGroup(els.settingDirectionGroup, 'data-direction', settings.countDirection);
    setActiveInGroup(els.settingTimeUpModeGroup, 'data-timeup-mode', settings.timeUpMode);
    els.settingTimeUpText.value = settings.timeUpText;
    els.settingTimeUpTextWrap.hidden = settings.timeUpMode !== 'text';

    setActiveInGroup(els.settingSpeakerBarGroup, 'data-vis', settings.speakerBarVisibility);
    setActiveInGroup(els.settingSubReadoutGroup, 'data-vis', settings.subReadoutVisibility);
    setActiveInGroup(els.settingTimelineGroup, 'data-vis', settings.timelineVisibility);
    els.settingWakeLock.checked = settings.wakeLockEnabled;

    els.settingColorAlerts.checked = settings.colorAlertsEnabled;
    setActiveInGroup(els.settingColorStyleGroup, 'data-color-style', settings.colorStyle);
    els.settingWarningSec.value = String(settings.warningThresholdSec);
    els.settingCriticalSec.value = String(settings.criticalThresholdSec);
    els.settingPoiFlash.checked = settings.poiFlashEnabled;

    els.settingSoundEnabled.checked = settings.soundEnabled;
    setActiveInGroup(els.settingSoundProfileGroup, 'data-profile', settings.soundProfile);
    const volPct = Math.round(settings.soundVolume * 100);
    els.settingVolume.value = String(volPct);
    els.volumeValueLabel.textContent = `${volPct}%`;

    setActiveInGroup(els.settingThemeGroup, 'data-theme-choice', settings.theme);
  }

  // --- Flexible Export / Import & Baked Offline HTML ---

  function openExportModal() {
    if (selectedExportIds.size === 0) selectedExportIds = new Set([activePresetId]);
    syncExportModalUi();
    openModal(els.exportModal);
  }

  function syncExportModalUi() {
    setActiveInGroup(els.exportScopeGroup, 'data-export-scope', exportScope);
    els.exportChecklistWrap.hidden = exportScope !== 'selected';

    els.exportPresetChecklist.innerHTML = '';
    for (const preset of presets) {
      const label = document.createElement('label');
      label.className = 'export-check-item';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = selectedExportIds.has(preset.id);
      input.addEventListener('change', () => {
        if (input.checked) selectedExportIds.add(preset.id);
        else selectedExportIds.delete(preset.id);
      });
      const text = document.createElement('span');
      text.textContent = preset.name;
      label.appendChild(input);
      label.appendChild(text);
      els.exportPresetChecklist.appendChild(label);
    }
  }

  function getCurrentExportPayload() {
    if (exportScope === 'selected' && selectedExportIds.size === 0) {
      showToast('Select at least one timer first.');
      return null;
    }
    return buildExportPayload({
      scope: exportScope,
      presets,
      settings,
      selectedIds: Array.from(selectedExportIds),
      includeSettingsWithSelected: els.includeSettingsSelectedCheck.checked
    });
  }

  function triggerFileDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function resolveOfflineHtmlTemplate() {
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const res = await fetch('./debate-timer.html', { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          if (text.includes('baked-config')) return text;
        }
      } catch {
        // Fallback to clean snapshot
      }
    }
    return INITIAL_DOCUMENT_HTML;
  }

  async function handleDownloadOfflineHtml(bakeSelection) {
    let bakedPayload = {};
    let filename = 'debate-timer.html';

    if (bakeSelection) {
      const exportPayload = getCurrentExportPayload();
      if (!exportPayload) return;
      bakedPayload = { ...exportPayload, bakedId: `b${Date.now().toString(36)}` };
      filename =
        exportScope === 'selected'
          ? 'debate-timer-selected.html'
          : exportScope === 'timers'
            ? 'debate-timer-presets.html'
            : 'debate-timer-custom.html';
    }

    const template = await resolveOfflineHtmlTemplate();
    if (!template || !template.includes('<html')) {
      showToast('Could not build offline HTML.');
      return;
    }
    const finalHtml = injectBakedConfigIntoHtml(template, bakedPayload);
    triggerFileDownload(finalHtml, filename, 'text/html;charset=utf-8');
    showToast(`Downloaded ${filename}`);
  }

  function handleExportJson() {
    const payload = getCurrentExportPayload();
    if (!payload) return;
    const filename =
      exportScope === 'all'
        ? 'debate-timer-backup.json'
        : exportScope === 'timers'
          ? 'debate-timer-presets.json'
          : 'debate-timer-selected.json';
    triggerFileDownload(JSON.stringify(payload, null, 2), filename, 'application/json');
    showToast(`Exported ${filename}`);
  }

  async function handleCopyShareLink(payloadOverride = null) {
    const payload = payloadOverride || getCurrentExportPayload();
    if (!payload) return;
    try {
      const encoded = encodeShareConfig(payload);
      const base = window.location.href.split('#')[0];
      const shareUrl = `${base}#config=${encoded}`;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Share link copied');
      } else {
        window.prompt('Copy share link:', shareUrl);
      }
    } catch (err) {
      showToast(err.message || 'Share link failed');
    }
  }

  function handleImportFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const parsed = parseImportPayload(raw);
        if (!parsed) {
          showToast('Invalid JSON config');
          return;
        }
        const replaceMode = els.importReplaceModeCheck.checked;
        let importedTimers = 0;

        if (parsed.settings) settings = validateSettings(parsed.settings);
        if (parsed.presets.length > 0) {
          if (replaceMode) {
            presets = parsed.presets;
            activePresetId = presets[0].id;
            importedTimers = parsed.presets.length;
          } else {
            for (const incoming of parsed.presets) {
              const existingIdx = presets.findIndex((p) => p.id === incoming.id);
              if (existingIdx >= 0) presets[existingIdx] = incoming;
              else presets.push(incoming);
              importedTimers += 1;
            }
            activePresetId = parsed.presets[0].id;
          }
        }

        ensureValidSelection();
        rebuildActiveEngine();
        saveState();
        renderCurrentView();
        syncSettingsModalUi();
        syncExportModalUi();

        const parts = [];
        if (importedTimers > 0) parts.push(`${importedTimers} timer${importedTimers > 1 ? 's' : ''}`);
        if (parsed.settings) parts.push('settings');
        showToast(`Imported ${parts.join(' & ')}`);
      } catch {
        showToast('Could not parse JSON file');
      }
    };
    reader.readAsText(file);
  }

  // --- Preset Editor ---

  function openPresetEditor(presetId, isNew) {
    editorIsNew = Boolean(isNew);
    const existing = !isNew ? presets.find((p) => p.id === presetId) || getActivePreset() : null;
    editorTargetPresetId = existing ? existing.id : null;
    els.presetModalTitle.textContent = isNew ? 'New Format' : `Edit ${existing.name}`;

    if (isNew) {
      els.editorName.value = '';
      els.editorShortName.value = '';
      els.editorMode.value = 'speech';
      els.editorDescription.value = '';
      editorDraftSpeeches = [
        buildPrepSpeech(1800, 'Prep Time'),
        {
          id: 'substantive',
          label: 'Substantive',
          durationSec: 360,
          protectedStartSec: 60,
          protectedEndSec: 60,
          poisAllowed: true,
          graceSec: 15,
          customBells: []
        }
      ];
      editorDraftSpeakers = [
        { label: 'Prep', speechId: 'prep' },
        { label: '1st Prop', speechId: 'substantive' },
        { label: '1st Opp', speechId: 'substantive' }
      ];
      els.editorCrossfireSideA.value = 'Proposition';
      els.editorCrossfireTimeA.value = '3:00';
      els.editorCrossfireSideB.value = 'Opposition';
      els.editorCrossfireTimeB.value = '3:00';
      els.editorCrossfireAutoSwitch.checked = true;
      els.duplicatePresetBtn.hidden = true;
      els.deleteOrResetPresetBtn.hidden = true;
      els.copyShareLinkBtn.hidden = true;
    } else {
      els.editorName.value = existing.name;
      els.editorShortName.value = existing.shortName || '';
      els.editorMode.value = existing.mode || 'speech';
      els.editorDescription.value = existing.description || '';
      editorDraftSpeeches = cloneValue(existing.speeches);
      editorDraftSpeakers = cloneValue(existing.speakers || []);
      const cf = validateCrossfireConfig(existing.crossfire);
      els.editorCrossfireSideA.value = cf.sideALabel;
      els.editorCrossfireTimeA.value = formatSeconds(cf.sideADurationSec);
      els.editorCrossfireSideB.value = cf.sideBLabel;
      els.editorCrossfireTimeB.value = formatSeconds(cf.sideBDurationSec);
      els.editorCrossfireAutoSwitch.checked = cf.autoSwitchOnExhaust;

      const isOfficial = OFFICIAL_PRESETS.some((op) => op.id === existing.id);
      els.duplicatePresetBtn.hidden = false;
      els.copyShareLinkBtn.hidden = false;
      els.deleteOrResetPresetBtn.hidden = !isOfficial && presets.length <= 1;
      els.deleteOrResetPresetBtn.textContent = isOfficial ? 'Reset Default' : 'Delete';
    }

    syncEditorModeSections();
    renderEditorSpeechList();
    renderEditorSpeakerList();
    openModal(els.presetModal);
  }

  function syncEditorModeSections() {
    const isCrossfire = els.editorMode.value === 'crossfire';
    els.speechModeEditorSection.hidden = isCrossfire;
    els.crossfireModeEditorSection.hidden = !isCrossfire;
  }

  const ICONS = {
    grip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.7"></circle><circle cx="15" cy="6" r="1.7"></circle><circle cx="9" cy="12" r="1.7"></circle><circle cx="15" cy="12" r="1.7"></circle><circle cx="9" cy="18" r="1.7"></circle><circle cx="15" cy="18" r="1.7"></circle></svg>',
    up: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"></polyline></svg>',
    down: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>',
    copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
  };

  function renderEditorSpeechList() {
    els.speechEditorList.innerHTML = '';
    editorDraftSpeeches.forEach((speech, idx) => {
      const card = document.createElement('div');
      card.className = 'speech-editor-card';

      const bellsHtml = (speech.customBells || [])
        .map(
          (bell, bIdx) => `
          <div class="custom-bell-row" data-speech-idx="${idx}" data-bell-idx="${bIdx}">
            <input type="text" data-bell-field="time" value="${escapeHtml(formatSeconds(bell.timeSec))}" placeholder="4:30" aria-label="Bell time">
            <select data-bell-field="strikes" aria-label="Bell strikes">
              <option value="1" ${bell.strikes === 1 ? 'selected' : ''}>1x Bell</option>
              <option value="2" ${bell.strikes === 2 ? 'selected' : ''}>2x Bell</option>
              <option value="3" ${bell.strikes === 3 ? 'selected' : ''}>3x Bell</option>
            </select>
            <input type="text" data-bell-field="label" value="${escapeHtml(bell.label)}" maxlength="40" placeholder="Label" aria-label="Bell label">
            <button type="button" class="step-mini-btn danger" data-remove-bell="${idx}:${bIdx}" title="Remove bell" aria-label="Remove bell">${ICONS.close}</button>
          </div>`
        )
        .join('');

      card.innerHTML = `
        <div class="speech-editor-top">
          <label class="field" style="flex:1">
            <span>Label</span>
            <input type="text" data-speech-idx="${idx}" data-field="label" value="${escapeHtml(speech.label)}" maxlength="40" required>
          </label>
          <label class="inline-check" style="margin-top:18px">
            <input type="checkbox" data-speech-idx="${idx}" data-field="poisAllowed" ${speech.poisAllowed ? 'checked' : ''}>
            <span>POIs</span>
          </label>
          ${
            editorDraftSpeeches.length > 1
              ? `<button type="button" class="pill-btn danger" data-remove-speech="${idx}" style="margin-top:16px">Remove</button>`
              : ''
          }
        </div>
        <div class="speech-fields-grid">
          <label class="field">
            <span>Duration (M:SS)</span>
            <input type="text" data-speech-idx="${idx}" data-field="durationSec" value="${formatSeconds(speech.durationSec)}" placeholder="6:00" required>
          </label>
          <label class="field">
            <span>Protected Start</span>
            <input type="text" data-speech-idx="${idx}" data-field="protectedStartSec" value="${formatSeconds(speech.protectedStartSec)}" placeholder="1:00" ${speech.poisAllowed ? '' : 'disabled'}>
          </label>
          <label class="field">
            <span>Protected End</span>
            <input type="text" data-speech-idx="${idx}" data-field="protectedEndSec" value="${formatSeconds(speech.protectedEndSec)}" placeholder="1:00" ${speech.poisAllowed ? '' : 'disabled'}>
          </label>
          <label class="field">
            <span>Grace (sec)</span>
            <input type="number" data-speech-idx="${idx}" data-field="graceSec" value="${speech.graceSec}" min="0" max="300">
          </label>
        </div>
        <div class="custom-bells-box">
          <div class="custom-bells-head">
            <span>Extra Bells</span>
            <button type="button" class="mini-chip" data-add-bell="${idx}">+ Bell</button>
          </div>
          ${bellsHtml}
        </div>
      `;
      els.speechEditorList.appendChild(card);
    });
  }

  function syncDraftSpeechesFromDom() {
    const cards = els.speechEditorList.querySelectorAll('.speech-editor-card');
    cards.forEach((card, idx) => {
      const target = editorDraftSpeeches[idx];
      if (!target) return;
      const labelEl = card.querySelector('[data-field="label"]');
      const poisEl = card.querySelector('[data-field="poisAllowed"]');
      const durEl = card.querySelector('[data-field="durationSec"]');
      const pStartEl = card.querySelector('[data-field="protectedStartSec"]');
      const pEndEl = card.querySelector('[data-field="protectedEndSec"]');
      const graceEl = card.querySelector('[data-field="graceSec"]');

      if (labelEl) target.label = labelEl.value.trim() || target.label;
      if (poisEl) target.poisAllowed = poisEl.checked;
      const durSec = durEl ? parseTimeInput(durEl.value) : null;
      if (durSec !== null && durSec >= 5) target.durationSec = durSec;
      const pStart = pStartEl ? parseTimeInput(pStartEl.value) : null;
      if (pStart !== null) target.protectedStartSec = pStart;
      const pEnd = pEndEl ? parseTimeInput(pEndEl.value) : null;
      if (pEnd !== null) target.protectedEndSec = pEnd;
      if (graceEl) target.graceSec = Math.max(0, parseInt(graceEl.value, 10) || 0);

      const bellRows = card.querySelectorAll('.custom-bell-row');
      target.customBells = [];
      bellRows.forEach((row, bIdx) => {
        const timeVal = parseTimeInput(row.querySelector('[data-bell-field="time"]').value);
        const strikesVal = parseInt(row.querySelector('[data-bell-field="strikes"]').value, 10) || 1;
        const bellLabel = row.querySelector('[data-bell-field="label"]').value.trim() || 'Warning';
        if (timeVal !== null && timeVal > 0) {
          target.customBells.push({
            id: `custom-${idx}-${bIdx}`,
            timeSec: timeVal,
            strikes: strikesVal,
            label: bellLabel
          });
        }
      });
    });
  }

  let dragFromStepIdx = null;

  function applySequenceTemplate(tplName) {
    syncDraftSpeechesFromDom();
    const prepSpeech = editorDraftSpeeches.find((s) => s.id === 'prep');
    const subSpeech =
      editorDraftSpeeches.find((s) => s.id === 'substantive') ||
      editorDraftSpeeches.find((s) => s.id !== 'prep') ||
      editorDraftSpeeches[0];
    const replySpeech = editorDraftSpeeches.find((s) => s.id === 'reply') || subSpeech;
    const confSpeech = editorDraftSpeeches.find((s) => s.id === 'conferral');

    const seq = [];
    if (prepSpeech) seq.push({ label: 'Prep', speechId: prepSpeech.id });

    if (tplName === '1v1') {
      seq.push(
        { label: '1st Prop', speechId: subSpeech.id },
        { label: '1st Opp', speechId: subSpeech.id }
      );
    } else if (tplName === '2v2') {
      seq.push(
        { label: '1st Prop', speechId: subSpeech.id },
        { label: '1st Opp', speechId: subSpeech.id },
        { label: '2nd Prop', speechId: subSpeech.id },
        { label: '2nd Opp', speechId: subSpeech.id }
      );
    } else if (tplName === '3v3' || tplName === '3v3-replies') {
      seq.push(
        { label: '1st Prop', speechId: subSpeech.id },
        { label: '1st Opp', speechId: subSpeech.id },
        { label: '2nd Prop', speechId: subSpeech.id },
        { label: '2nd Opp', speechId: subSpeech.id },
        { label: '3rd Prop', speechId: subSpeech.id },
        { label: '3rd Opp', speechId: subSpeech.id }
      );
      if (tplName === '3v3-replies') {
        if (confSpeech) seq.push({ label: 'Reply Conferral', speechId: confSpeech.id });
        seq.push(
          { label: 'Opp Reply', speechId: replySpeech.id },
          { label: 'Prop Reply', speechId: replySpeech.id }
        );
      }
    } else if (tplName === 'bp') {
      for (const lbl of ['PM', 'LO', 'DPM', 'DLO', 'MG', 'MO', 'GW', 'OW']) {
        seq.push({ label: lbl, speechId: subSpeech.id });
      }
    }

    editorDraftSpeakers = seq;
    renderEditorSpeakerList();
  }

  function renderEditorSpeakerList() {
    els.speakerEditorList.innerHTML = '';
    const speechOptions = editorDraftSpeeches.map((s) => ({
      id: s.id,
      label: s.label || s.id
    }));

    editorDraftSpeakers.forEach((step, idx) => {
      const row = document.createElement('div');
      row.className = 'speaker-step-row';
      row.draggable = true;
      row.dataset.stepIdx = String(idx);

      const optsHtml = speechOptions
        .map(
          (opt) =>
            `<option value="${escapeHtml(opt.id)}" ${opt.id === step.speechId ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
        )
        .join('');
      row.innerHTML = `
        <span class="drag-handle" title="Drag to reorder" aria-hidden="true">${ICONS.grip}</span>
        <span class="step-index-badge">${idx + 1}</span>
        <input type="text" data-step-field="label" value="${escapeHtml(step.label)}" maxlength="28" placeholder="Speaker / stage" aria-label="Step label">
        <select data-step-field="speechId" aria-label="Timer type">${optsHtml}</select>
        <div class="step-row-actions">
          <button type="button" class="step-mini-btn" data-move-step="${idx}:-1" ${idx === 0 ? 'disabled' : ''} title="Move up" aria-label="Move up">${ICONS.up}</button>
          <button type="button" class="step-mini-btn" data-move-step="${idx}:1" ${idx === editorDraftSpeakers.length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move down">${ICONS.down}</button>
          <button type="button" class="step-mini-btn" data-dup-step="${idx}" title="Duplicate step" aria-label="Duplicate step">${ICONS.copy}</button>
          <button type="button" class="step-mini-btn danger" data-remove-step="${idx}" title="Remove step" aria-label="Remove step">${ICONS.trash}</button>
        </div>
      `;

      row.addEventListener('dragstart', (e) => {
        dragFromStepIdx = idx;
        row.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
        }
      });
      row.addEventListener('dragend', () => {
        dragFromStepIdx = null;
        row.classList.remove('dragging');
        els.speakerEditorList
          .querySelectorAll('.drag-over')
          .forEach((el) => el.classList.remove('drag-over'));
      });
      row.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (dragFromStepIdx !== null && dragFromStepIdx !== idx) {
          row.classList.add('drag-over');
        }
      });
      row.addEventListener('dragleave', () => {
        row.classList.remove('drag-over');
      });
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        row.classList.remove('drag-over');
        if (dragFromStepIdx === null || dragFromStepIdx === idx) return;
        syncDraftSpeakersFromDom();
        const [moved] = editorDraftSpeakers.splice(dragFromStepIdx, 1);
        editorDraftSpeakers.splice(idx, 0, moved);
        dragFromStepIdx = null;
        renderEditorSpeakerList();
      });

      els.speakerEditorList.appendChild(row);
    });
  }

  function syncDraftSpeakersFromDom() {
    const rows = els.speakerEditorList.querySelectorAll('.speaker-step-row');
    const next = [];
    rows.forEach((row) => {
      const label = row.querySelector('[data-step-field="label"]')?.value.trim() || '';
      const speechId = row.querySelector('[data-step-field="speechId"]')?.value || '';
      if (label) next.push({ label, speechId });
    });
    editorDraftSpeakers = next;
  }

  function buildPresetFromEditorForm() {
    const mode = els.editorMode.value === 'crossfire' ? 'crossfire' : 'speech';
    const name = els.editorName.value.trim();
    if (!name) {
      showToast('Enter a format name.');
      return null;
    }

    if (mode === 'crossfire') {
      const sideASec = parseTimeInput(els.editorCrossfireTimeA.value);
      const sideBSec = parseTimeInput(els.editorCrossfireTimeB.value);
      if (sideASec === null || sideASec < 5 || sideBSec === null || sideBSec < 5) {
        showToast('Enter valid Crossfire times (at least 0:05).');
        return null;
      }
      const existing = editorTargetPresetId
        ? presets.find((p) => p.id === editorTargetPresetId)
        : null;
      return validatePreset({
        id: editorIsNew ? `custom-${Date.now()}` : existing.id,
        name,
        shortName: els.editorShortName.value.trim() || name.slice(0, 16),
        mode: 'crossfire',
        category: existing ? existing.category : 'custom',
        description: els.editorDescription.value.trim(),
        crossfire: {
          sideALabel: els.editorCrossfireSideA.value.trim() || 'Proposition',
          sideBLabel: els.editorCrossfireSideB.value.trim() || 'Opposition',
          sideADurationSec: sideASec,
          sideBDurationSec: sideBSec,
          autoSwitchOnExhaust: els.editorCrossfireAutoSwitch.checked
        },
        speeches: [
          {
            id: 'crossfire-default',
            label: 'Crossfire',
            durationSec: sideASec,
            protectedStartSec: 0,
            protectedEndSec: 0,
            poisAllowed: false,
            graceSec: 0,
            customBells: []
          }
        ],
        speakers: []
      });
    }

    syncDraftSpeechesFromDom();
    syncDraftSpeakersFromDom();
    const existing = editorTargetPresetId
      ? presets.find((p) => p.id === editorTargetPresetId)
      : null;

    let speakers = cloneValue(editorDraftSpeakers);
    const speechIds = new Set(editorDraftSpeeches.map((s) => s.id));
    speakers = speakers.filter((sp) => speechIds.has(sp.speechId));

    return validatePreset({
      id: editorIsNew ? `custom-${Date.now()}` : existing.id,
      name,
      shortName: els.editorShortName.value.trim() || name.slice(0, 16),
      mode: 'speech',
      category: existing ? existing.category : 'custom',
      description: els.editorDescription.value.trim(),
      speeches: editorDraftSpeeches,
      speakers
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- Event Listeners ---

  function bindEvents() {
    // Dropdown triggers
    els.presetMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown(els.presetMenuBtn, els.presetMenu);
    });
    els.roundMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown(els.roundMenuBtn, els.roundMenu);
    });
    els.moreMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleDropdown(els.moreMenuBtn, els.moreMenu);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.dropdown-anchor')) closeAllDropdowns();
      const infoBtn = e.target.closest('.info-btn');
      if (infoBtn) {
        e.preventDefault();
        e.stopPropagation();
        toggleInfoPopover(infoBtn);
      } else if (!e.target.closest('.info-popover')) {
        hideInfoPopover();
      }
    });

    // Primary dock & top icons
    els.startPauseBtn.addEventListener('click', handleStartPause);
    els.resetBtn.addEventListener('click', handleReset);
    els.switchTeamBtn.addEventListener('click', handleCrossfireSwitch);
    els.manualBellBtn.addEventListener('click', (e) => handleManualBell(e.shiftKey ? 2 : 1));
    els.fsHudToggleBtn.addEventListener('click', toggleFullscreenHud);
    els.exitFullscreenBtn.addEventListener('click', toggleFullscreen);
    els.fullscreenBtn.addEventListener('click', toggleFullscreen);
    els.muteToggleBtn.addEventListener('click', () => {
      updateSettingsAndSync({ soundEnabled: !settings.soundEnabled });
    });

    // Crossfire cards
    els.crossfireCardA.addEventListener('click', () => handleCrossfireSelectSide('A'));
    els.crossfireCardB.addEventListener('click', () => handleCrossfireSelectSide('B'));

    // Round stepper icon buttons
    els.prevSpeakerBtn.addEventListener('click', handlePrevSpeaker);
    els.nextSpeakerBtn.addEventListener('click', handleNextSpeaker);
    els.skipSpeakerBtn.addEventListener('click', handleSkipSpeaker);

    // Dropdown menu actions
    els.menuEditPresetBtn.addEventListener('click', () => {
      closeAllDropdowns();
      openPresetEditor(activePresetId, false);
    });
    els.menuNewPresetBtn.addEventListener('click', () => {
      closeAllDropdowns();
      openPresetEditor(null, true);
    });
    els.menuDirectionBtn.addEventListener('click', () => {
      closeAllDropdowns();
      updateSettingsAndSync({
        countDirection: settings.countDirection === 'up' ? 'down' : 'up'
      });
    });
    els.menuExportBtn.addEventListener('click', () => {
      closeAllDropdowns();
      openExportModal();
    });

    document.querySelectorAll('[data-nudge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = parseInt(btn.getAttribute('data-nudge'), 10) || 0;
        handleNudge(delta);
      });
    });

    els.settingsBtn.addEventListener('click', () => {
      syncSettingsModalUi();
      openModal(els.settingsModal);
    });
    els.openExportFromSettingsBtn.addEventListener('click', () => {
      closeModal(els.settingsModal);
      openExportModal();
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = $(btn.getAttribute('data-close-modal'));
        if (target) closeModal(target);
      });
    });
    [els.settingsModal, els.presetModal, els.exportModal].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop);
      });
    });

    // Settings controls
    els.settingDirectionGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-direction]');
      if (btn) updateSettingsAndSync({ countDirection: btn.getAttribute('data-direction') });
    });
    els.settingTimeUpModeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-timeup-mode]');
      if (btn) updateSettingsAndSync({ timeUpMode: btn.getAttribute('data-timeup-mode') });
    });
    els.settingTimeUpText.addEventListener('input', () => {
      updateSettingsAndSync({ timeUpText: els.settingTimeUpText.value });
    });
    els.settingSpeakerBarGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vis]');
      if (btn) updateSettingsAndSync({ speakerBarVisibility: btn.getAttribute('data-vis') });
    });
    els.settingSubReadoutGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vis]');
      if (btn) updateSettingsAndSync({ subReadoutVisibility: btn.getAttribute('data-vis') });
    });
    els.settingTimelineGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-vis]');
      if (btn) updateSettingsAndSync({ timelineVisibility: btn.getAttribute('data-vis') });
    });
    els.settingWakeLock.addEventListener('change', () => {
      updateSettingsAndSync({ wakeLockEnabled: els.settingWakeLock.checked });
    });
    els.settingColorAlerts.addEventListener('change', () => {
      updateSettingsAndSync({ colorAlertsEnabled: els.settingColorAlerts.checked });
    });
    els.settingColorStyleGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-color-style]');
      if (btn) updateSettingsAndSync({ colorStyle: btn.getAttribute('data-color-style') });
    });
    els.settingWarningSec.addEventListener('change', () => {
      updateSettingsAndSync({ warningThresholdSec: Number(els.settingWarningSec.value) });
    });
    els.settingCriticalSec.addEventListener('change', () => {
      updateSettingsAndSync({ criticalThresholdSec: Number(els.settingCriticalSec.value) });
    });
    els.settingPoiFlash.addEventListener('change', () => {
      updateSettingsAndSync({ poiFlashEnabled: els.settingPoiFlash.checked });
    });
    els.testPoiStartFlashBtn.addEventListener('click', () => triggerPoiFlash('preview-start'));
    els.testPoiEndFlashBtn.addEventListener('click', () => triggerPoiFlash('preview-end'));
    els.settingSoundEnabled.addEventListener('change', () => {
      updateSettingsAndSync({ soundEnabled: els.settingSoundEnabled.checked });
    });
    els.settingSoundProfileGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-profile]');
      if (btn) {
        const profile = btn.getAttribute('data-profile');
        updateSettingsAndSync({ soundProfile: profile });
        audio.unlock();
        audio.ring(1, profile, settings.soundVolume);
      }
    });
    els.settingVolume.addEventListener('input', () => {
      const vol = Number(els.settingVolume.value) / 100;
      els.volumeValueLabel.textContent = `${els.settingVolume.value}%`;
      updateSettingsAndSync({ soundVolume: vol });
    });
    document.querySelectorAll('[data-test-strikes]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audio.unlock();
        const strikes = parseInt(btn.getAttribute('data-test-strikes'), 10) || 1;
        audio.ring(strikes, settings.soundProfile, Math.max(0.25, settings.soundVolume));
      });
    });
    els.settingThemeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-theme-choice]');
      if (btn) updateSettingsAndSync({ theme: btn.getAttribute('data-theme-choice') });
    });

    els.resetAllBtn.addEventListener('click', () => {
      if (!window.confirm('Reset all settings and restore default formats?')) return;
      settings = getSiteDefaultSettings();
      presets = getDefaultPresets();
      activePresetId = presets[0].id;
      ensureValidSelection();
      rebuildActiveEngine();
      saveState();
      renderCurrentView();
      syncSettingsModalUi();
      showToast('Defaults restored');
    });

    // Export / Import modal
    els.exportScopeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-export-scope]');
      if (!btn) return;
      exportScope = btn.getAttribute('data-export-scope');
      syncExportModalUi();
    });
    els.selectAllExportBtn.addEventListener('click', () => {
      selectedExportIds = new Set(presets.map((p) => p.id));
      syncExportModalUi();
    });
    els.selectNoneExportBtn.addEventListener('click', () => {
      selectedExportIds.clear();
      syncExportModalUi();
    });
    els.downloadBakedHtmlBtn.addEventListener('click', () => handleDownloadOfflineHtml(true));
    els.downloadCleanHtmlBtn.addEventListener('click', () => handleDownloadOfflineHtml(false));
    els.exportSelectedJsonBtn.addEventListener('click', handleExportJson);
    els.copySelectedShareLinkBtn.addEventListener('click', () => handleCopyShareLink());
    els.importJsonBtn.addEventListener('click', () => els.importJsonInput.click());
    els.importJsonInput.addEventListener('change', () => {
      handleImportFile(els.importJsonInput.files[0]);
      els.importJsonInput.value = '';
    });

    // Preset editor events
    els.editorMode.addEventListener('change', syncEditorModeSections);
    els.addPrepBtn.addEventListener('click', () => {
      syncDraftSpeechesFromDom();
      syncDraftSpeakersFromDom();
      if (editorDraftSpeeches.some((s) => s.id === 'prep')) {
        showToast('Prep timer already exists in this format');
        return;
      }
      editorDraftSpeeches.unshift(buildPrepSpeech(1800, 'Prep Time'));
      if (!editorDraftSpeakers.some((sp) => sp.speechId === 'prep')) {
        editorDraftSpeakers.unshift({ label: 'Prep', speechId: 'prep' });
      }
      renderEditorSpeechList();
      renderEditorSpeakerList();
    });
    els.addSpeechBtn.addEventListener('click', () => {
      syncDraftSpeechesFromDom();
      syncDraftSpeakersFromDom();
      editorDraftSpeeches.push({
        id: `speech-${Date.now()}`,
        label: `Speech ${editorDraftSpeeches.length + 1}`,
        durationSec: 240,
        protectedStartSec: 0,
        protectedEndSec: 0,
        poisAllowed: false,
        graceSec: 15,
        customBells: []
      });
      renderEditorSpeechList();
      renderEditorSpeakerList();
    });
    els.seqTemplateBar.addEventListener('click', (e) => {
      const tplBtn = e.target.closest('[data-seq-tpl]');
      if (!tplBtn) return;
      applySequenceTemplate(tplBtn.getAttribute('data-seq-tpl'));
    });
    els.addSpeakerStepBtn.addEventListener('click', () => {
      syncDraftSpeechesFromDom();
      syncDraftSpeakersFromDom();
      if (editorDraftSpeakers.length >= 24) {
        showToast('Maximum 24 steps per round');
        return;
      }
      const defaultSpeech = editorDraftSpeeches.find((s) => s.id !== 'prep') || editorDraftSpeeches[0];
      editorDraftSpeakers.push({
        label: `Speaker ${editorDraftSpeakers.length + 1}`,
        speechId: defaultSpeech.id
      });
      renderEditorSpeakerList();
    });
    els.speakerEditorList.addEventListener('click', (e) => {
      const moveBtn = e.target.closest('[data-move-step]');
      if (moveBtn) {
        syncDraftSpeakersFromDom();
        const [idx, dir] = moveBtn.getAttribute('data-move-step').split(':').map(Number);
        const target = idx + dir;
        if (target >= 0 && target < editorDraftSpeakers.length) {
          const [moved] = editorDraftSpeakers.splice(idx, 1);
          editorDraftSpeakers.splice(target, 0, moved);
          renderEditorSpeakerList();
        }
        return;
      }
      const dupBtn = e.target.closest('[data-dup-step]');
      if (dupBtn) {
        syncDraftSpeakersFromDom();
        if (editorDraftSpeakers.length >= 24) {
          showToast('Maximum 24 steps per round');
          return;
        }
        const idx = parseInt(dupBtn.getAttribute('data-dup-step'), 10);
        const clone = { ...editorDraftSpeakers[idx] };
        editorDraftSpeakers.splice(idx + 1, 0, clone);
        renderEditorSpeakerList();
        return;
      }
      const removeStepBtn = e.target.closest('[data-remove-step]');
      if (!removeStepBtn) return;
      syncDraftSpeakersFromDom();
      const idx = parseInt(removeStepBtn.getAttribute('data-remove-step'), 10);
      editorDraftSpeakers.splice(idx, 1);
      renderEditorSpeakerList();
    });

    els.speechEditorList.addEventListener('click', (e) => {
      const removeSpeechBtn = e.target.closest('[data-remove-speech]');
      if (removeSpeechBtn) {
        syncDraftSpeechesFromDom();
        const idx = parseInt(removeSpeechBtn.getAttribute('data-remove-speech'), 10);
        if (editorDraftSpeeches.length > 1) {
          editorDraftSpeeches.splice(idx, 1);
          renderEditorSpeechList();
        }
        return;
      }
      const addBellBtn = e.target.closest('[data-add-bell]');
      if (addBellBtn) {
        syncDraftSpeechesFromDom();
        const idx = parseInt(addBellBtn.getAttribute('data-add-bell'), 10);
        const speech = editorDraftSpeeches[idx];
        speech.customBells = speech.customBells || [];
        speech.customBells.push({
          id: `custom-${Date.now()}`,
          timeSec: Math.max(30, speech.durationSec - 60),
          strikes: 1,
          label: 'Warning'
        });
        renderEditorSpeechList();
        return;
      }
      const removeBellBtn = e.target.closest('[data-remove-bell]');
      if (removeBellBtn) {
        syncDraftSpeechesFromDom();
        const [sIdx, bIdx] = removeBellBtn.getAttribute('data-remove-bell').split(':').map(Number);
        editorDraftSpeeches[sIdx]?.customBells?.splice(bIdx, 1);
        renderEditorSpeechList();
      }
    });

    els.speechEditorList.addEventListener('change', (e) => {
      const poisCheckbox = e.target.closest('[data-field="poisAllowed"]');
      if (poisCheckbox) {
        syncDraftSpeechesFromDom();
        renderEditorSpeechList();
      }
    });

    els.presetEditorForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const built = buildPresetFromEditorForm();
      if (!built) return;
      if (editorIsNew) {
        presets.push(built);
      } else {
        const idx = presets.findIndex((p) => p.id === built.id);
        if (idx >= 0) presets[idx] = built;
        else presets.push(built);
      }
      activePresetId = built.id;
      ensureValidSelection();
      rebuildActiveEngine();
      saveState();
      renderCurrentView();
      closeModal(els.presetModal);
      showToast(`Saved ${built.name}`);
    });

    els.duplicatePresetBtn.addEventListener('click', () => {
      const built = buildPresetFromEditorForm();
      if (!built) return;
      const copy = validatePreset({
        ...cloneValue(built),
        id: `custom-${Date.now()}`,
        name: `${built.name} (Copy)`,
        shortName: `${(built.shortName || built.name).slice(0, 11)} Copy`,
        category: 'custom'
      });
      presets.push(copy);
      activePresetId = copy.id;
      ensureValidSelection();
      rebuildActiveEngine();
      saveState();
      renderCurrentView();
      closeModal(els.presetModal);
      showToast(`Created ${copy.name}`);
    });

    els.copyShareLinkBtn.addEventListener('click', () => {
      const built = buildPresetFromEditorForm();
      if (!built) return;
      handleCopyShareLink({ preset: built });
    });

    els.deleteOrResetPresetBtn.addEventListener('click', () => {
      if (!editorTargetPresetId) return;
      const officialDefault = OFFICIAL_PRESETS.find((op) => op.id === editorTargetPresetId);
      if (officialDefault) {
        const idx = presets.findIndex((p) => p.id === editorTargetPresetId);
        if (idx >= 0) presets[idx] = cloneValue(officialDefault);
        ensureValidSelection();
        rebuildActiveEngine();
        saveState();
        renderCurrentView();
        closeModal(els.presetModal);
        showToast(`Reset ${officialDefault.name}`);
      } else if (presets.length > 1) {
        presets = presets.filter((p) => p.id !== editorTargetPresetId);
        activePresetId = presets[0].id;
        ensureValidSelection();
        rebuildActiveEngine();
        saveState();
        renderCurrentView();
        closeModal(els.presetModal);
        showToast('Deleted format');
      }
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllDropdowns();
        hideInfoPopover();
        if (isAnyModalOpen()) {
          closeModal(els.settingsModal);
          closeModal(els.presetModal);
          closeModal(els.exportModal);
        }
        return;
      }
      if (isAnyModalOpen()) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const preset = getActivePreset();
      if (e.code === 'Space') {
        e.preventDefault();
        handleStartPause();
      } else if (preset.mode === 'crossfire' && (e.key === 'Tab' || e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        handleCrossfireSwitch();
      } else if (preset.mode === 'crossfire' && e.key === '1') {
        e.preventDefault();
        handleCrossfireSelectSide('A');
      } else if (preset.mode === 'crossfire' && e.key === '2') {
        e.preventDefault();
        handleCrossfireSelectSide('B');
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleReset();
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        handleManualBell(e.shiftKey ? 2 : 1);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'h' || e.key === 'H') {
        if (document.fullscreenElement) {
          e.preventDefault();
          toggleFullscreenHud();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        updateSettingsAndSync({ soundEnabled: !settings.soundEnabled });
      } else if (preset.mode !== 'crossfire' && e.key === '[') {
        e.preventDefault();
        handlePrevSpeaker();
      } else if (preset.mode !== 'crossfire' && e.key === '}') {
        e.preventDefault();
        handleSkipSpeaker();
      } else if (preset.mode !== 'crossfire' && e.key === ']') {
        e.preventDefault();
        if (e.shiftKey) handleSkipSpeaker();
        else handleNextSpeaker();
      }
    });

    window.addEventListener('hashchange', () => {
      applyUrlHashConfig();
      ensureValidSelection();
      rebuildActiveEngine();
      renderCurrentView();
    });

    window.addEventListener('resize', () => {
      for (const d of DROPDOWNS) {
        if (d.menu.classList.contains('open')) positionDropdown(d.btn, d.menu);
      }
    });

    document.addEventListener('fullscreenchange', () => {
      closeAllDropdowns();
      fsHudOverride = null;
      syncDisplayVisibilityAttrs();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isCurrentlyRunning()) {
        syncWakeLock(true);
        stepTick();
      }
    });
  }

  loadState();
  rebuildActiveEngine();
  bindEvents();
  renderCurrentView();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDebateTimerApp);
  } else {
    initDebateTimerApp();
  }
}

})();
