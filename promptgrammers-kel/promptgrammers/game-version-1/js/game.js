// =============================================
// PROMPTGRAMMERS - Game Logic
// =============================================

(function () {
  'use strict';

  let db;
  let currentPlayerId = getPlayerId();
  let roomId = localStorage.getItem('pg_current_room');
  let roomCode = localStorage.getItem('pg_current_room_code');
  let roomData = null;
  let players = [];
  let currentQuestion = null;
  let questionOrder = [];
  let hasAnswered = false;
  let hasRevealed = false;        // tracks if reveal has fired for this question
  let selectedAnswer = null;      // stores the player's locked-in answer
  let timeElapsedOnAnswer = 0;    // stores elapsed time when answer was locked
  let answeredPlayerIds = new Set(); // tracks which players have answered current question
  let isEliminated = false;
  let subscriptions = [];
  let isReadyForRematch = false;
  let playerPollInterval = null;

  // Timer settings per difficulty (seconds)
  const TIMER_BASE = { easy: 20, medium: 12, hard: 7 };
  const WRONG_SPEEDUP = 1.5;
  const MAX_SPEEDUP = 3.0;

  // Personal timer modifier (increases with wrong answers, resets on correct)
  let personalTimerModifier = 1.0;

  // DOM
  const gameRoomCode = document.getElementById('gameRoomCode');
  const gameCategory = document.getElementById('gameCategory');
  const currentQ = document.getElementById('currentQ');
  const totalQ = document.getElementById('totalQ');
  const questionText = document.getElementById('questionText');
  const answerAText = document.getElementById('answerAText');
  const answerBText = document.getElementById('answerBText');
  const answerCText = document.getElementById('answerCText');
  const answerDText = document.getElementById('answerDText');
  const answerA = document.getElementById('answerA');
  const answerB = document.getElementById('answerB');
  const answerC = document.getElementById('answerC');
  const answerD = document.getElementById('answerD');
  const answersArea = document.getElementById('answersArea');
  const playersArea = document.getElementById('playersArea');
  const spectatorBanner = document.getElementById('spectatorBanner');
  const endScreen = document.getElementById('endScreen');
  const endTitle = document.getElementById('endTitle');
  const winnerDisplay = document.getElementById('winnerDisplay');
  const finalScores = document.getElementById('finalScores');
  const replayBtn = document.getElementById('replayBtn');
  const playAgainBtn = document.getElementById('playAgainBtn');
  const readyPlayerList = document.getElementById('readyPlayerList');
  const readyPlayerSection = document.getElementById('readyPlayerSection');
  const copyGameRoomCodeBtn = document.getElementById('copyGameRoomCodeBtn');
  const copyGameRoomCodeFeedback = document.getElementById('copyGameRoomCodeFeedback');

  // ---- Initialize ----
  async function init() {
    if (!roomId) {
      window.location.href = 'index.html';
      return;
    }

    try {
      db = await initSupabase();

      const { data: room, error: roomError } = await db
        .from('rooms')
        .select('*')
        .eq('id', roomId)
        .single();

      if (roomError || !room) {
        localStorage.removeItem('pg_current_room');
        window.location.href = 'index.html';
        return;
      }

      if (room.status === 'finished') {
        roomData = room;
        await loadPlayers();
        renderPlayers();
        subscribeToRoomUpdates();
        subscribeToPlayerUpdates();
        subscribeToAnswerUpdates();
        startPlayerPoll();
        showEndScreen();
        return;
      }

      if (room.status === 'waiting') {
        window.location.href = 'index.html';
        return;
      }

      roomData = room;

      const { data: playerData } = await db
        .from('players')
        .select('*')
        .eq('room_id', roomId)
        .eq('id', currentPlayerId)
        .single();

      if (!playerData) {
        showStatus('Game has already started.', true);
        setTimeout(() => {
          localStorage.removeItem('pg_current_room');
          window.location.href = 'index.html';
        }, 2000);
        return;
      }

      isEliminated = playerData.is_eliminated;
      personalTimerModifier = playerData.timer_modifier || 1.0;

      // Consistency safeguard: if DB says eliminated but lives remain, correct it
      if (playerData.is_eliminated && playerData.lives_remaining > 0) {
        isEliminated = false;
        try {
          await db.from('players').update({ is_eliminated: false }).eq('id', currentPlayerId);
        } catch (err) {
          console.error('Fix inconsistent elimination state error:', err);
        }
      }

      const storedQuestions = localStorage.getItem('pg_room_' + roomId + '_questions');
      if (storedQuestions) {
        questionOrder = JSON.parse(storedQuestions);
      }

      gameRoomCode.textContent = room.code;
      gameCategory.textContent = room.category.toUpperCase();
      totalQ.textContent = room.question_count;

      await loadPlayers();
      renderPlayers();
      await loadCurrentQuestion();

      subscribeToRoomUpdates();
      subscribeToPlayerUpdates();
      subscribeToAnswerUpdates();

      // Polling fallback: refresh player list every 5s in case Realtime misses events
      startPlayerPoll();

      if (isEliminated) {
        showSpectatorMode();
      }

    } catch (err) {
      console.error('Game init error:', err);
      showStatus('Failed to load game.', true);
    }
  }

  // ---- Load Players ----
  async function loadPlayers() {
    try {
      const { data } = await db
        .from('players')
        .select('*')
        .eq('room_id', roomId)
        .order('joined_at', { ascending: true });
      players = data || [];
    } catch (err) {
      console.error('Load players error:', err);
    }
  }

  // ---- Render Players ----
  function renderPlayers() {
    playersArea.innerHTML = '';
    players.forEach(p => {
      const card = document.createElement('div');
      card.className = 'player-card' +
        (p.id === currentPlayerId ? ' current-player' : '') +
        (p.is_eliminated ? ' eliminated' : '');

      let batteries = '';
      for (let i = 0; i < roomData.max_lives; i++) {
        batteries += i < p.lives_remaining
          ? '<div class="battery full"></div>'
          : '<div class="battery empty"></div>';
      }

      card.innerHTML = `
        <div class="player-name">${escapeHtml(p.name)}</div>
        <div class="battery-container">${batteries}</div>
        <div class="player-status ${p.is_eliminated ? 'dead' : 'active'}">
          ${p.is_eliminated ? 'ELIMINATED' : 'ACTIVE'}
        </div>
        <div class="player-score">${p.score} pts</div>
        <div class="player-answer-indicator" id="indicator-${p.id}"></div>
      `;

      playersArea.appendChild(card);
    });
  }

  // ---- Load Current Question ----
  async function loadCurrentQuestion() {
    // BUG FIX: Clear any pending advance timeout and reset advancing flag
    // so a stale timeout from the previous question cannot double-fire.
    if (advanceTimeout) {
      clearTimeout(advanceTimeout);
      advanceTimeout = null;
    }
    isAdvancing = false;

    if (!roomData || !roomData.current_question_id) return;

    const { data: question } = await db
      .from('questions')
      .select('*')
      .eq('id', roomData.current_question_id)
      .single();

    if (!question) return;
    currentQuestion = question;

    currentQ.textContent = (roomData.current_question_index + 1);
    questionText.textContent = question.question_text;
    questionText.classList.add('count-in');
    setTimeout(() => questionText.classList.remove('count-in'), 300);

    answerAText.textContent = question.option_a;
    answerBText.textContent = question.option_b;
    answerCText.textContent = question.option_c;
    answerDText.textContent = question.option_d;

    // Reset state for new question
    hasAnswered = false;
    hasRevealed = false;
    selectedAnswer = null;
    timeElapsedOnAnswer = 0;
    answeredPlayerIds = new Set();

    // Reset answer buttons
    [answerA, answerB, answerC, answerD].forEach(btn => {
      btn.disabled = false;
      btn.classList.remove('selected', 'correct-reveal', 'wrong-reveal', 'locked');
    });

    // Clear answer indicators on player cards
    players.forEach(p => {
      const ind = document.getElementById('indicator-' + p.id);
      if (ind) {
        ind.className = 'player-answer-indicator';
        ind.textContent = '';
      }
    });

    // Load existing answers for this question (in case of mid-game refresh)
    try {
      const { data: existingAnswers } = await db
        .from('answers')
        .select('player_id')
        .eq('room_id', roomId)
        .eq('question_id', currentQuestion.id);

      (existingAnswers || []).forEach(a => answeredPlayerIds.add(a.player_id));

      // Show locked indicators for already-answered players
      existingAnswers.forEach(a => {
        const indicator = document.getElementById('indicator-' + a.player_id);
        if (indicator && !hasRevealed) {
          indicator.className = 'player-answer-indicator locked';
          indicator.textContent = '\u25CF';
        }
      });
    } catch (err) {
      console.error('Load existing answers error:', err);
    }

    if (!isEliminated) {
      startQuestionTimer();
    }
  }

  // ---- Timer ----
  function startQuestionTimer() {
    Timer.init(roomData.timer_difficulty, personalTimerModifier);
    Timer.start(
      null,
      async () => {
        // Timer expired — handle unanswered players then reveal
        if (!hasAnswered && !isEliminated) {
          hasAnswered = true;
          selectedAnswer = null;
          answeredPlayerIds.add(currentPlayerId);
          timeElapsedOnAnswer = TIMER_BASE[roomData.timer_difficulty] / personalTimerModifier;

          // Submit timeout to DB so host can track
          try {
            await db.from('answers').insert({
              room_id: roomId,
              player_id: currentPlayerId,
              question_id: currentQuestion.id,
              answer: 'timeout',
              is_correct: false,
              time_elapsed_ms: Math.round(timeElapsedOnAnswer * 1000)
            });
          } catch (err) {
            console.error('Timeout submit error:', err);
          }
        }

        // Reveal answers for this player
        if (!isEliminated) {
          await revealAnswer();
        }

        // BUG FIX: Host schedules advance after reveal delay (once, guarded).
        // Previously this was handled by a polling interval that kept resetting
        // the timeout, so it often never fired — causing long stalls and skips.
        if (isHost() && !advanceTimeout && !isAdvancing) {
          advanceTimeout = setTimeout(() => {
            advanceTimeout = null;
            advanceToNextQuestion();
          }, 3000);
        }
      }
    );
  }

  // ---- Lock Answer (on click — no reveal yet) ----
  async function submitAnswer(answer) {
    if (hasAnswered || isEliminated) return;
    hasAnswered = true;
    selectedAnswer = answer;
    answeredPlayerIds.add(currentPlayerId);
    timeElapsedOnAnswer = TIMER_BASE[roomData.timer_difficulty] / personalTimerModifier - Timer.getTimeRemaining();

    const isCorrect = answer === currentQuestion.correct_answer;

    // Lock all buttons, highlight selected — but don't reveal right/wrong yet
    [answerA, answerB, answerC, answerD].forEach(btn => {
      btn.disabled = true;
      if (btn.dataset.answer === answer) {
        btn.classList.add('selected', 'locked');
      }
    });

    // Submit to DB immediately so host can track who has answered
    try {
      await db.from('answers').insert({
        room_id: roomId,
        player_id: currentPlayerId,
        question_id: currentQuestion.id,
        answer: answer,
        is_correct: isCorrect,
        time_elapsed_ms: Math.round(timeElapsedOnAnswer * 1000)
      });
    } catch (err) {
      console.error('Submit answer error:', err);
    }

    // Check if all players have answered — reveal immediately if so
    checkAllAnswered();
  }

  // ---- Check if all players have answered ----
  // Tracks who has answered so the host can detect completion.
  // The timer keeps running — reveal happens when the timer expires naturally.
  function checkAllAnswered() {
    if (hasRevealed) return;

    const activePlayers = players.filter(p => !p.is_eliminated);
    if (activePlayers.length === 0) return;

    const allAnswered = activePlayers.every(p => answeredPlayerIds.has(p.id));

    // Mark this question as "all locked in" so the host can advance
    // once the reveal finishes — but do NOT stop the timer or reveal early.
    // The timer's onExpire callback handles the reveal.
    if (allAnswered && isHost() && !advanceTimeout && !isAdvancing) {
      // Schedule advance a few seconds after the fastest timer would expire,
      // giving time for the reveal to show.
      // The actual advance waits for the host's timer to fire first.
    }
  }

  // ---- Reveal Answer (fires when timer expires for everyone) ----
  async function revealAnswer() {
    if (hasRevealed) return;
    hasRevealed = true;

    const answeredCorrectly = selectedAnswer !== null && selectedAnswer === currentQuestion?.correct_answer;

    // Capture player state BEFORE handle functions modify the local array
    const myPlayer = players.find(p => p.id === currentPlayerId);
    const livesBeforeReveal = myPlayer ? myPlayer.lives_remaining : 0;

    // Reveal the correct answer button
    const correctBtn = document.querySelector(`.answer-btn[data-answer="${currentQuestion.correct_answer}"]`);
    if (correctBtn) correctBtn.classList.add('correct-reveal');

    // Mark selected wrong answer if applicable
    if (selectedAnswer && !answeredCorrectly) {
      const selectedBtn = document.querySelector(`.answer-btn[data-answer="${selectedAnswer}"]`);
      if (selectedBtn) selectedBtn.classList.add('wrong-reveal');
    }

    // Only apply personal effects and DB updates for non-eliminated players
    // Spectators still see correct answer highlight and indicators above
    if (!isEliminated) {
      if (answeredCorrectly) {
        handleCorrectAnswer();
      } else {
        handleWrongAnswer();
      }

      // Update player stats in DB using original values (before handle functions modified local state)
      try {
        if (myPlayer) {
          const updates = {
            score: myPlayer.score + (answeredCorrectly ? Math.round(100 + (timeElapsedOnAnswer < 5 ? 50 : 0)) : 0),
            correct_streak: answeredCorrectly ? myPlayer.correct_streak + 1 : 0,
            timer_modifier: answeredCorrectly
              ? 1.0
              : Math.min(myPlayer.timer_modifier * WRONG_SPEEDUP, MAX_SPEEDUP)
          };

          if (!answeredCorrectly) {
            updates.lives_remaining = Math.max(0, livesBeforeReveal - 1);
            if (updates.lives_remaining === 0) {
              updates.is_eliminated = true;
            }
          }

          await db.from('players').update(updates).eq('id', currentPlayerId);
        }
      } catch (err) {
        console.error('Update player stats error:', err);
      }
    }

    // Now reveal indicators on player cards for all players
    revealPlayerIndicators();
  }

  // ---- Reveal indicators on player cards after timer ----
  async function revealPlayerIndicators() {
    try {
      const { data: answers } = await db
        .from('answers')
        .select('*')
        .eq('room_id', roomId)
        .eq('question_id', currentQuestion.id);

      (answers || []).forEach(a => {
        const indicator = document.getElementById('indicator-' + a.player_id);
        if (indicator) {
          if (a.is_correct) {
            indicator.className = 'player-answer-indicator correct';
            indicator.textContent = '\u2713';
          } else {
            indicator.className = 'player-answer-indicator wrong';
            indicator.textContent = '\u2717';
          }
        }
      });
    } catch (err) {
      console.error('Reveal indicators error:', err);
    }
  }

  // ---- Correct Answer Effects ----
  function handleCorrectAnswer() {
    personalTimerModifier = 1.0;
    Timer.onCorrectAnswer();
    Effects.showCorrectFlash();
  }

  // ---- Wrong Answer Effects ----
  function handleWrongAnswer() {
    Timer.onWrongAnswer();
    Effects.showCrack();
    Effects.showWrongFlash();

    // Decrease lives locally for immediate feedback
    const myPlayer = players.find(p => p.id === currentPlayerId);
    if (myPlayer) {
      myPlayer.lives_remaining = Math.max(0, myPlayer.lives_remaining - 1);
      if (myPlayer.lives_remaining === 0) {
        myPlayer.is_eliminated = true;
      }
      renderPlayers();

      if (myPlayer.lives_remaining === 0) {
        isEliminated = true;
        Effects.showCrash();
        setTimeout(() => showSpectatorMode(), 3000);
      }
    }
  }

  // ---- Answer Button Clicks ----
  [answerA, answerB, answerC, answerD].forEach(btn => {
    btn.addEventListener('click', () => {
      if (!hasAnswered && !isEliminated) {
        submitAnswer(btn.dataset.answer);
      }
    });
  });

  // ---- Spectator Mode ----
  function showSpectatorMode() {
    spectatorBanner.classList.remove('hidden');
    [answerA, answerB, answerC, answerD].forEach(btn => btn.disabled = true);
  }

  // ---- Realtime Subscriptions ----
  function subscribeToRoomUpdates() {
    const channel = db
      .channel('game-room:' + roomId)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${roomId}`
      }, async (payload) => {
        const updated = payload.new;
        const prevQuestionId = roomData.current_question_id;
        const prevQuestionIndex = roomData.current_question_index;
        roomData = { ...roomData, ...updated };

        if (updated.status === 'finished') {
          Timer.stop();
          showEndScreen();
          return;
        }

        // Rematch: room went from finished back to in_progress
        if (updated.status === 'in_progress' && endScreen && !endScreen.classList.contains('hidden')) {
          endScreen.classList.add('hidden');
          isEliminated = false;
          isReadyForRematch = false;
          hasAnswered = false;
          hasRevealed = false;
          selectedAnswer = null;
          personalTimerModifier = 1.0;
          answeredPlayerIds = new Set();
          spectatorBanner.classList.add('hidden');

          await loadPlayers();
          renderPlayers();
          await loadCurrentQuestion();
          return;
        }

        if (updated.current_question_id !== prevQuestionId ||
          updated.current_question_index !== prevQuestionIndex) {
          await loadCurrentQuestion();
        }
      })
      .subscribe();
    subscriptions.push(channel);
  }

  function subscribeToPlayerUpdates() {
    const channel = db
      .channel('game-players:' + roomId)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'players',
        filter: `room_id=eq.${roomId}`
      }, async () => {
        await loadPlayers();
        renderPlayers();

        // Update ready player list on end screen if visible
        if (endScreen && !endScreen.classList.contains('hidden')) {
          renderReadyPlayerList();
        }

        // BUG FIX: Check for rematch readiness here (host only).
        // Previously this was only checked inside playAgainBtn's click handler,
        // so if the host clicked first and the last non-host clicked later, the
        // host's click already found not-all-ready, and the last player's click
        // found isHost()===false — meaning startRematch() was never called.
        // Moving the check here ensures the host catches any player update that
        // completes the ready set, regardless of click order.
        if (roomData && roomData.status === 'finished') {
          if (isHost() && players.length > 0 && players.every(p => p.is_ready)) {
            await startRematch(players);
          }
          return;
        }

        // Check if only one player remains (multiplayer only)
        const activePlayers = players.filter(p => !p.is_eliminated);
        if (activePlayers.length === 0 || (activePlayers.length === 1 && players.length > 1)) {
          if (roomData && isHost()) {
            await db.from('rooms').update({ status: 'finished' }).eq('id', roomId);
          }
        }
      })
      .subscribe();
    subscriptions.push(channel);
  }

  function subscribeToAnswerUpdates() {
    const channel = db
      .channel('game-answers:' + roomId)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'answers',
        filter: `room_id=eq.${roomId}`
      }, (payload) => {
        const answer = payload.new;
        // Track answered players for current question
        if (currentQuestion && answer.question_id === currentQuestion.id) {
          answeredPlayerIds.add(answer.player_id);
          checkAllAnswered();
        }
        // Show neutral "locked" indicator — right/wrong revealed after timer only
        const indicator = document.getElementById('indicator-' + answer.player_id);
        if (indicator && !hasRevealed) {
          indicator.className = 'player-answer-indicator locked';
          indicator.textContent = '\u25CF'; // ● neutral dot
        }
      })
      .subscribe();
    subscriptions.push(channel);
  }

  // ---- Play Again (Rematch) ----
  playAgainBtn.addEventListener('click', async () => {
    if (isReadyForRematch) return;
    isReadyForRematch = true;
    playAgainBtn.disabled = true;
    playAgainBtn.textContent = 'READY';
    playAgainBtn.classList.add('ready-btn');

    try {
      // Try to set is_ready; if column doesn't exist yet, mark locally anyway
      try {
        await db.from('players').update({ is_ready: true }).eq('id', currentPlayerId);
      } catch (dbErr) {
        console.warn('is_ready column may not exist — set ready locally only:', dbErr.message || dbErr);
      }

      // Check if all players are ready
      const { data: allPlayers } = await db
        .from('players')
        .select('*')
        .eq('room_id', roomId);

      const allReady = allPlayers && allPlayers.every(p => p.is_ready);

      if (allReady && isHost()) {
        await startRematch(allPlayers);
      }
    } catch (err) {
      console.error('Play again error:', err);
      isReadyForRematch = false;
      playAgainBtn.disabled = false;
      playAgainBtn.textContent = 'PLAY AGAIN';
      playAgainBtn.classList.remove('ready-btn');
    }
  });

  async function startRematch(allPlayers) {
    try {
      // Pick new random questions for the same category
      const { data: questions } = await db
        .from('questions')
        .select('id')
        .eq('category', roomData.category);

      if (!questions || questions.length === 0) {
        console.error('No questions found for rematch');
        return;
      }

      // Shuffle and pick the same count as the original game
      const shuffled = questions.sort(() => Math.random() - 0.5);
      const selectedQuestionIds = shuffled.slice(0, Math.min(roomData.question_count, shuffled.length));

      // Reset all players first (before room status change so they're ready)
      for (const p of allPlayers) {
        try {
          await db.from('players').update({
            lives_remaining: roomData.max_lives,
            is_eliminated: false,
            score: 0,
            correct_streak: 0,
            timer_modifier: 1.0,
            is_ready: false
          }).eq('id', p.id);
        } catch (pErr) {
          // If is_ready column doesn't exist yet, retry without it
          try {
            await db.from('players').update({
              lives_remaining: roomData.max_lives,
              is_eliminated: false,
              score: 0,
              correct_streak: 0,
              timer_modifier: 1.0
            }).eq('id', p.id);
          } catch (e) {
            console.error('Reset player error:', e);
          }
        }
      }

      // Update room: back to in_progress with new questions
      const { error: roomError } = await db
        .from('rooms')
        .update({
          status: 'in_progress',
          current_question_index: 0,
          current_question_id: selectedQuestionIds[0].id,
          question_started_at: new Date().toISOString()
        })
        .eq('id', roomId);

      if (roomError) throw roomError;

      // Store new question order in localStorage
      localStorage.setItem('pg_room_' + roomId + '_questions', JSON.stringify(selectedQuestionIds.map(q => q.id)));

    } catch (err) {
      console.error('Start rematch error:', err);
    }
  }

  // ---- Copy Room Code (Game Page) ----
  if (copyGameRoomCodeBtn) {
    copyGameRoomCodeBtn.addEventListener('click', () => {
      const code = roomCode || (gameRoomCode ? gameRoomCode.textContent : '');
      navigator.clipboard.writeText(code).then(() => {
        if (copyGameRoomCodeFeedback) {
          copyGameRoomCodeFeedback.classList.remove('hidden');
          setTimeout(() => copyGameRoomCodeFeedback.classList.add('hidden'), 1500);
        }
      }).catch(err => {
        console.error('Copy failed:', err);
      });
    });
  }

  function isHost() {
    const me = players.find(p => p.id === currentPlayerId);
    return me && me.is_host;
  }

  // ---- Player Polling Fallback ----
  // Realtime subscriptions are the primary update mechanism, but Supabase
  // Realtime can silently drop events (especially after schema changes,
  // project pauses, or RLS quirks). This polling fallback ensures the
  // player list stays current even if Realtime misses inserts/updates.
  function startPlayerPoll() {
    if (playerPollInterval) clearInterval(playerPollInterval);
    playerPollInterval = setInterval(async () => {
      try {
        await loadPlayers();
        renderPlayers();
        // Also update ready list if on end screen
        if (endScreen && !endScreen.classList.contains('hidden')) {
          renderReadyPlayerList();
        }
      } catch (err) {
        console.error('Player poll error:', err);
      }
    }, 5000);
  }

  function stopPlayerPoll() {
    if (playerPollInterval) {
      clearInterval(playerPollInterval);
      playerPollInterval = null;
    }
  }

  // ---- End Screen ----
  async function showEndScreen() {
    endScreen.classList.remove('hidden');

    const sorted = [...players].sort((a, b) => b.score - a.score);
    const winner = sorted[0];

    if (winner) {
      winnerDisplay.textContent = `${winner.name} SURVIVED`;
      endTitle.setAttribute('data-text', winner.name + ' WINS');
      endTitle.textContent = winner.name + ' WINS';
    }

    finalScores.innerHTML = '';
    sorted.forEach((p, i) => {
      const div = document.createElement('div');
      div.className = 'final-score-item' + (i === 0 ? ' winner' : '');
      div.innerHTML = `
        <span class="final-score-rank">#${i + 1}</span>
        <span class="final-score-name">${escapeHtml(p.name)}</span>
        <span class="final-score-pts">${p.score} pts</span>
      `;
      finalScores.appendChild(div);
    });

    // Render ready player list for rematch
    renderReadyPlayerList();

    // Reset play again button state
    isReadyForRematch = false;
    if (playAgainBtn) {
      playAgainBtn.disabled = false;
      playAgainBtn.textContent = 'PLAY AGAIN';
      playAgainBtn.classList.remove('ready-btn');
    }
  }

  // ---- Render Ready Player List (for rematch) ----
  function renderReadyPlayerList() {
    if (!readyPlayerList) return;
    readyPlayerList.innerHTML = '';
    players.forEach(p => {
      const div = document.createElement('div');
      div.className = 'ready-player-item';
      div.innerHTML = `
        <span class="ready-player-name">${escapeHtml(p.name)}</span>
        <span class="ready-player-status ${p.is_ready ? 'ready' : 'waiting'}">${p.is_ready ? '✓ READY' : 'WAITING...'}</span>
      `;
      readyPlayerList.appendChild(div);
    });
  }

  // ---- Replay (Back to Lobby) ----
  replayBtn.addEventListener('click', () => {
    stopPlayerPoll();
    subscriptions.forEach(ch => db && db.removeChannel(ch));
    localStorage.removeItem('pg_current_room');
    localStorage.removeItem('pg_current_room_code');
    localStorage.removeItem('pg_room_' + roomId + '_questions');
    window.location.href = 'index.html';
  });

  // ---- Host: Advance Question ----
  let advanceTimeout = null;
  // BUG FIX: isAdvancing flag prevents double-advances when both checkAllAnswered()
  // and the fallback interval fire for the same question.
  let isAdvancing = false;

  async function advanceToNextQuestion() {
    // Guard: only the host advances, and only once per question.
    if (!isHost() || !roomData || isAdvancing) return;
    isAdvancing = true;

    // Clear any pending timeout to prevent a second call
    if (advanceTimeout) {
      clearTimeout(advanceTimeout);
      advanceTimeout = null;
    }

    const nextIndex = roomData.current_question_index + 1;
    const activePlayers = players.filter(p => !p.is_eliminated);

    // FIX: solo play — only end early if 0 active players remain
    if (nextIndex >= roomData.question_count || activePlayers.length === 0) {
      await db.from('rooms').update({ status: 'finished' }).eq('id', roomId);
      return;
    }

    const storedQuestions = localStorage.getItem('pg_room_' + roomId + '_questions');
    if (storedQuestions) {
      questionOrder = JSON.parse(storedQuestions);
    }

    const nextQuestionId = questionOrder[nextIndex];
    if (!nextQuestionId) {
      await db.from('rooms').update({ status: 'finished' }).eq('id', roomId);
      return;
    }

    await db.from('rooms').update({
      current_question_index: nextIndex,
      current_question_id: nextQuestionId,
      question_started_at: new Date().toISOString()
    }).eq('id', roomId);
    // NOTE: isAdvancing resets in loadCurrentQuestion() when the room update fires.
  }

  // ---- Fallback: host advances if timer is way overdue ----
  // BUG FIX: Added !advanceTimeout && !isAdvancing guards so this cannot fire on
  // top of an already-scheduled or already-running advance, which previously caused
  // two consecutive questions to be skipped in one step.
  setInterval(() => {
    if (isHost() && currentQuestion && roomData && !isAdvancing && !advanceTimeout) {
      const elapsed = (Date.now() - new Date(roomData.question_started_at).getTime()) / 1000;
      const maxTime = TIMER_BASE[roomData.timer_difficulty] * 2;
      if (elapsed > maxTime) {
        advanceToNextQuestion();
      }
    }
  }, 5000);

  // ---- Show Status ----
  function showStatus(msg, isError) {
    const el = document.getElementById('statusMessage') || document.createElement('div');
    el.textContent = msg;
    el.className = 'status-message' + (isError ? ' error' : '');
    if (!document.getElementById('statusMessage')) {
      el.id = 'statusMessage';
      document.body.appendChild(el);
    }
    setTimeout(() => el.classList.add('hidden'), 3000);
  }

  // ---- Utility ----
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---- Check if trying to rejoin an in-progress game ----
  async function checkRejoin() {
    if (!roomId) {
      window.location.href = 'index.html';
      return;
    }

    try {
      db = await initSupabase();
      const { data: room } = await db.from('rooms').select('*').eq('id', roomId).single();

      if (!room) {
        localStorage.removeItem('pg_current_room');
        window.location.href = 'index.html';
        return;
      }

      if (room.status === 'waiting') {
        window.location.href = 'index.html';
        return;
      }

      if (room.status === 'finished') {
        // Let init() handle end screen with full data + subscriptions
        return;
      }

      const { data: player } = await db
        .from('players')
        .select('*')
        .eq('id', currentPlayerId)
        .eq('room_id', roomId)
        .single();

      if (!player) {
        showStatus('Game has already started!', true);
        setTimeout(() => {
          localStorage.removeItem('pg_current_room');
          window.location.href = 'index.html';
        }, 2000);
        return;
      }
    } catch (err) {
      console.error('Rejoin check error:', err);
    }
  }

  // ---- Start ----
  checkRejoin().then(() => init());

})();