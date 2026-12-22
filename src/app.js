/**
 * Debate Timer UI controller.
 * Minimal Apple / Material 3 UI with animated dropdown menus, icon-only controls,
 * Prep timers + SSSDC Reply Conferral + Prev/Next/Skip round stepper,
 * Crossfire dual-clock mode, POI flashes, and flexible export/bake.
 */

import {
  DEFAULT_SETTINGS,
  OFFICIAL_PRESETS,
  SCHEMA_VERSION,
  THEMES,
  buildExportPayload,
  buildPrepSpeech,
  cloneValue,
  decodeShareConfig,
  encodeShareConfig,
  formatSeconds,
  getDefaultPresets,
  parseImportPayload,
  parseTimeInput,
  validateCrossfireConfig,
  validatePreset,
  validateSettings
} from './presets.js';
import { createRoundStepper, getInitialStepIndex } from './round-stepper.js';
import { createTimerEngine } from './timer-engine.js';
import { createCrossfireEngine } from './crossfire-engine.js';
import { createAudioEngine } from './audio.js';

const STORAGE_PREFIX = 'debate-timer-state:v3';
const LEGACY_STORAGE_PREFIX = 'debate-timer-state:v2';

// Capture clean unmutated HTML at load time so file:// offline copies can re-export cleanly.
const INITIAL_DOCUMENT_HTML =
  typeof document !== 'undefined' && document.documentElement
    ? `<!DOCTYPE html>\n${document.documentElement.outerHTML}`
    : '';

export function escapeJsonForScriptTag(jsonString) {
  return jsonString
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function injectBakedConfigIntoHtml(htmlTemplate, bakedObject) {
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
