/**
 * Pure deterministic Crossfire (alternating dual-team clock) state machine.
 * Key rule unlike chess timers: when one team exhausts their time,
 * the other team still gets to use all of their remaining time until
 * both teams are exhausted or the timer is stopped.
 */

import {
  DEFAULT_SETTINGS,
  formatSeconds,
  validateCrossfireConfig,
  validateSettings
} from './presets.js';

export function createCrossfireEngine(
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
