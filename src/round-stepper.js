/**
 * Pure deterministic round/speaker sequence stepper.
 * Manages Prev / Next / Skip / Jump transitions across a debate round
 * (e.g. Prep -> 1st Prop -> ... -> Reply Conferral -> Opp Reply -> Prop Reply).
 */

export function getInitialStepIndex(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return 0;
  // Land on the first actual debate speech (skipping optional Prep at index 0)
  // while keeping Prep one click/Prev away for impromptu rounds.
  const firstSpeechIdx = steps.findIndex((s) => s && s.speechId !== 'prep');
  return firstSpeechIdx >= 0 ? firstSpeechIdx : 0;
}

export function createRoundStepper(initialSteps = [], startIndex = null) {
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
