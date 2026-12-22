/**
 * Debate format presets, validation, bell schedule calculation,
 * flexible export/import payload builders, and URL-safe config sharing.
 */

export const SCHEMA_VERSION = 3;
export const MAX_SHARE_PAYLOAD_BYTES = 16384;

export const THEMES = ['system', 'light', 'dark', 'dialogic-kid'];

export const DEFAULT_SETTINGS = {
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

export function buildPrepSpeech(durationSec, label = 'Prep Time') {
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

export const OFFICIAL_PRESETS = [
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

export function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

export function getDefaultPresets() {
  return cloneValue(OFFICIAL_PRESETS);
}

export function clampInt(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function clampFloat(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeText(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed || fallback;
}

export function validateCrossfireConfig(raw) {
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

export function validateSpeech(raw, index = 0) {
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

export function validatePreset(raw) {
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

export function validateSettings(raw) {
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
export function computeSpeechBells(speech) {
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
export function buildExportPayload({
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
export function parseImportPayload(parsed) {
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

export function formatSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function parseTimeInput(input) {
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

export function encodeShareConfig(payload) {
  const json = JSON.stringify({ v: SCHEMA_VERSION, ...payload });
  const bytes = new TextEncoder().encode(json);
  if (bytes.length > MAX_SHARE_PAYLOAD_BYTES) {
    throw new Error('Configuration is too large to encode in a share link.');
  }
  return bytesToBase64Url(bytes);
}

export function decodeShareConfig(encoded) {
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
