// =============================================
// PROMPTGRAMMERS - Dynamic Timer
// =============================================

const Timer = (() => {
  'use strict';

  // Base times in seconds per difficulty
  const BASE_TIMES = {
    easy: 20,
    medium: 12,
    hard: 7
  };

  // Speed multiplier when player gets a wrong answer
  const WRONG_MULTIPLIER = 1.5;

  let currentDifficulty = 'medium';
  let baseTime = 12;
  let timeRemaining = 12;
  let timerModifier = 1.0; // per-player modifier
  let timerInterval = null;
  let onTick = null;
  let onExpire = null;
  let startTime = null;
  let paused = false;

  const timerBar = document.getElementById('timerBar');
  const timerSeconds = document.getElementById('timerSeconds');

  function init(difficulty, modifier) {
    currentDifficulty = difficulty || 'medium';
    baseTime = BASE_TIMES[currentDifficulty];
    timerModifier = modifier || 1.0;
    timeRemaining = baseTime / timerModifier;
    updateDisplay();
  }

  function start(tickCallback, expireCallback) {
    stop();
    onTick = tickCallback || null;
    onExpire = expireCallback || null;
    startTime = Date.now();
    paused = false;

    const effectiveTime = baseTime / timerModifier;
    timeRemaining = effectiveTime;

    timerInterval = setInterval(() => {
      if (paused) return;

      const elapsed = (Date.now() - startTime) / 1000;
      timeRemaining = effectiveTime - elapsed;

      if (timeRemaining <= 0) {
        timeRemaining = 0;
        updateDisplay();
        stop();
        if (onExpire) onExpire();
        return;
      }

      updateDisplay();
      if (onTick) onTick(timeRemaining);
    }, 50);

    updateDisplay();
  }

  function stop() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function pause() {
    paused = true;
  }

  function resume() {
    if (paused && timerInterval) {
      paused = false;
      // Adjust start time to account for pause duration
      const effectiveTime = baseTime / timerModifier;
      startTime = Date.now() - ((effectiveTime - timeRemaining) * 1000);
    }
  }

  // Called when player answers correctly — reset modifier
  function onCorrectAnswer() {
    timerModifier = 1.0;
  }

  // Called when player answers wrong — increase modifier (accelerate timer)
  function onWrongAnswer() {
    timerModifier = Math.min(timerModifier * WRONG_MULTIPLIER, 3.0); // Cap at 3x
  }

  function getModifier() {
    return timerModifier;
  }

  function getTimeRemaining() {
    return timeRemaining;
  }

  function updateDisplay() {
    if (!timerBar || !timerSeconds) return;

    const effectiveTime = baseTime / timerModifier;
    const pct = effectiveTime > 0 ? (timeRemaining / effectiveTime) * 100 : 0;

    timerBar.style.width = pct + '%';
    timerSeconds.textContent = timeRemaining.toFixed(1);

    // Color states
    timerBar.classList.remove('warning', 'danger');
    if (pct < 20) {
      timerBar.classList.add('danger');
    } else if (pct < 40) {
      timerBar.classList.add('warning');
    }
  }

  return {
    init,
    start,
    stop,
    pause,
    resume,
    onCorrectAnswer,
    onWrongAnswer,
    getModifier,
    getTimeRemaining,
    BASE_TIMES
  };
})();