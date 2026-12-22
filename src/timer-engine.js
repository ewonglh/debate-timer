/**
 * Pure deterministic debate speech timer state machine.
 * Handles count-up / count-down display, protected-time phases,
 * single/double/triple bell firing without drift or double-triggers,
 * configurable warning/critical/time-up color alert thresholds,
 * and time-up display modes (continue overtime vs custom text).
 */

import {
  DEFAULT_SETTINGS,
  computeSpeechBells,
  formatSeconds,
  validateSettings,
  validateSpeech
} from './presets.js';

export function createTimerEngine(initialSpeech, initialSettings = DEFAULT_SETTINGS, nowFn = () => Date.now()) {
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
