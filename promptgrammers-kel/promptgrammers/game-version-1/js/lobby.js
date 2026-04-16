// =============================================
// PROMPTGRAMMERS - Lobby Logic
// =============================================

(function () {
  'use strict';

  let db;
  let currentPlayerId = getPlayerId();
  let currentRoomId = null;
  let currentRoomCode = null;
  let isHost = false;
  let subscriptions = [];
  let playerListInterval = null;

  // Selected options
  let selectedCategory = null;
  let selectedTimer = null;
  let selectedQuestions = null;
  let selectedLives = null;

  // DOM Elements
  const playerNameInput = document.getElementById('playerName');
  const createRoomBtn = document.getElementById('createRoomBtn');
  const joinRoomBtn = document.getElementById('joinRoomBtn');
  const roomCodeInput = document.getElementById('roomCodeInput');
  const waitingModal = document.getElementById('waitingModal');
  const roomCodeDisplay = document.getElementById('roomCodeDisplay');
  const playerList = document.getElementById('playerList');
  const startGameBtn = document.getElementById('startGameBtn');
  const leaveRoomBtn = document.getElementById('leaveRoomBtn');
  const statusMessage = document.getElementById('statusMessage');

  // Restore player name
  const savedName = localStorage.getItem('pg_player_name');
  if (savedName) playerNameInput.value = savedName;

  // ---- Initialize Supabase early ----
  (async () => {
    db = await initSupabase();
  })();

  // ---- Option Group Handling ----
  const optionGroups = {
    categoryGroup: 'category',
    timerGroup: 'timer',
    questionsGroup: 'questions',
    livesGroup: 'lives'
  };

  Object.entries(optionGroups).forEach(([groupId, type]) => {
    const group = document.getElementById(groupId);
    if (!group) return;
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('.option-btn');
      if (!btn) return;
      group.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');

      const val = btn.dataset.value;
      if (type === 'category') selectedCategory = val;
      else if (type === 'timer') selectedTimer = val;
      else if (type === 'questions') selectedQuestions = parseInt(val);
      else if (type === 'lives') selectedLives = parseInt(val);

      updateCreateButton();
    });
  });

  // Update create room button state
  function updateCreateButton() {
    const nameOk = playerNameInput.value.trim().length > 0;
    const allSelected = selectedCategory && selectedTimer && selectedQuestions && selectedLives;
    createRoomBtn.disabled = !(nameOk && allSelected);
  }

  playerNameInput.addEventListener('input', updateCreateButton);

  // ---- Status Message ----
  function showStatus(msg, isError = false) {
    statusMessage.textContent = msg;
    statusMessage.className = 'status-message' + (isError ? ' error' : '');
    setTimeout(() => {
      statusMessage.classList.add('hidden');
    }, 3000);
  }

  // ---- Create Room ----
  createRoomBtn.addEventListener('click', async () => {
    const playerName = playerNameInput.value.trim();
    if (!playerName) return;

    localStorage.setItem('pg_player_name', playerName);
    createRoomBtn.disabled = true;
    createRoomBtn.textContent = 'CREATING...';

    try {
      if (!db) db = await initSupabase();

      const roomCode = generateRoomCode();
      const { data: room, error: roomError } = await db
        .from('rooms')
        .insert({
          code: roomCode,
          host_id: currentPlayerId,
          category: selectedCategory,
          timer_difficulty: selectedTimer,
          question_count: selectedQuestions,
          max_lives: selectedLives,
          status: 'waiting'
        })
        .select()
        .single();

      if (roomError) throw roomError;

      currentRoomId = room.id;
      currentRoomCode = roomCode;
      isHost = true;

      // Add host as first player
      const { error: playerError } = await db
        .from('players')
        .upsert({
          id: currentPlayerId,
          room_id: currentRoomId,
          name: playerName,
          lives_remaining: selectedLives,
          is_host: true
        }, { onConflict: 'id' });

      if (playerError) throw playerError;

      showWaitingModal();
      subscribeToPlayers();
      subscribeToRoomUpdates();
    } catch (err) {
      console.error('Create room error:', err);
      showStatus('Failed to create room. Try again.', true);
      createRoomBtn.disabled = false;
      createRoomBtn.textContent = 'CREATE ROOM';
    }
  });

  // ---- Join Room ----
  joinRoomBtn.addEventListener('click', async () => {
    const playerName = playerNameInput.value.trim();
    const code = roomCodeInput.value.trim().toUpperCase();
    if (!playerName || !code) {
      showStatus('Enter your name and room code.', true);
      return;
    }

    localStorage.setItem('pg_player_name', playerName);
    joinRoomBtn.disabled = true;
    joinRoomBtn.textContent = 'JOINING...';

    try {
      if (!db) db = await initSupabase();

      // Find room
      const { data: rooms, error: roomError } = await db
        .from('rooms')
        .select('*')
        .eq('code', code);

      if (roomError) throw roomError;
      if (!rooms || rooms.length === 0) {
        showStatus('Room not found.', true);
        joinRoomBtn.disabled = false;
        joinRoomBtn.textContent = 'JOIN';
        return;
      }

      const room = rooms[0];

      // Check if game already started
      if (room.status === 'in_progress') {
        showStatus('Game has already started!', true);
        joinRoomBtn.disabled = false;
        joinRoomBtn.textContent = 'JOIN';
        return;
      }

      if (room.status === 'finished') {
        showStatus('Game has already ended.', true);
        joinRoomBtn.disabled = false;
        joinRoomBtn.textContent = 'JOIN';
        return;
      }

      // Check for duplicate name
      const { data: existingPlayers } = await db
        .from('players')
        .select('*')
        .eq('room_id', room.id)
        .eq('name', playerName);

      if (existingPlayers && existingPlayers.length > 0) {
        // Check if it's the same player reconnecting
        const existing = existingPlayers[0];
        if (existing.id !== currentPlayerId) {
          showStatus('Name already taken in this room.', true);
          joinRoomBtn.disabled = false;
          joinRoomBtn.textContent = 'JOIN';
          return;
        }
        // Reconnecting same player
        currentRoomId = room.id;
        currentRoomCode = code;
        isHost = existing.is_host;
        showWaitingModal();
        subscribeToPlayers();
        subscribeToRoomUpdates();
        return;
      }

      // Join the room — FIXED: was missing the dot before from()
      const { error: playerError } = await db
        .from('players')
        .upsert({
          id: currentPlayerId,
          room_id: room.id,
          name: playerName,
          lives_remaining: room.max_lives,
          is_host: false
        }, { onConflict: 'id' });

      if (playerError) throw playerError;

      currentRoomId = room.id;
      currentRoomCode = code;
      isHost = false;

      showWaitingModal();
      subscribeToPlayers();
      subscribeToRoomUpdates();
    } catch (err) {
      console.error('Join room error:', err);
      showStatus('Failed to join room. Try again.', true);
      joinRoomBtn.disabled = false;
      joinRoomBtn.textContent = 'JOIN';
    }
  });

  // ---- Waiting Modal ----
  function showWaitingModal() {
    waitingModal.classList.remove('hidden');
    roomCodeDisplay.textContent = currentRoomCode;
    loadPlayerList();
    updateStartButton();
    // Polling fallback: refresh player list every 3s in case Realtime misses events
    if (playerListInterval) clearInterval(playerListInterval);
    playerListInterval = setInterval(loadPlayerList, 3000);
  }

  // ---- Copy Room Code ----
  const copyRoomCodeBtn = document.getElementById('copyRoomCodeBtn');
  const copyRoomCodeFeedback = document.getElementById('copyRoomCodeFeedback');

  if (copyRoomCodeBtn) {
    copyRoomCodeBtn.addEventListener('click', () => {
      const code = currentRoomCode || roomCodeDisplay.textContent;
      navigator.clipboard.writeText(code).then(() => {
        if (copyRoomCodeFeedback) {
          copyRoomCodeFeedback.classList.remove('hidden');
          setTimeout(() => copyRoomCodeFeedback.classList.add('hidden'), 1500);
        }
      }).catch(err => {
        console.error('Copy failed:', err);
      });
    });
  }

  async function loadPlayerList() {
    if (!db || !currentRoomId) return;
    try {
      const { data: players } = await db
        .from('players')
        .select('*')
        .eq('room_id', currentRoomId)
        .order('joined_at', { ascending: true });

      renderPlayerList(players || []);
    } catch (err) {
      console.error('Load player list error:', err);
    }
  }

  function renderPlayerList(players) {
    playerList.innerHTML = '';
    players.forEach(p => {
      const div = document.createElement('div');
      div.className = 'player-list-item';
      div.innerHTML = `
        <span>${escapeHtml(p.name)}</span>
        ${p.is_host ? '<span class="host-badge">HOST</span>' : ''}
      `;
      playerList.appendChild(div);
    });
  }

  function updateStartButton() {
    if (isHost) {
      startGameBtn.disabled = false;
      startGameBtn.textContent = 'START GAME';
      startGameBtn.classList.remove('hidden');
    } else {
      startGameBtn.disabled = true;
      startGameBtn.textContent = 'WAITING FOR HOST...';
    }
  }

  // ---- Realtime Subscriptions ----
  function subscribeToPlayers() {
    const channel = db
      .channel('players:' + currentRoomId)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'players',
        filter: `room_id=eq.${currentRoomId}`
      }, () => {
        loadPlayerList();
      })
      .subscribe();
    subscriptions.push(channel);
  }

  function subscribeToRoomUpdates() {
    const channel = db
      .channel('room:' + currentRoomId)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'rooms',
        filter: `id=eq.${currentRoomId}`
      }, (payload) => {
        const room = payload.new;
        if (room.status === 'in_progress') {
          // Game started! Navigate to game page
          navigateToGame();
        }
      })
      .subscribe();
    subscriptions.push(channel);
  }

  // ---- Start Game (Host only) ----
  startGameBtn.addEventListener('click', async () => {
    if (!isHost) return;

    startGameBtn.disabled = true;
    startGameBtn.textContent = 'STARTING...';

    try {
      // Pick random questions for the category
      const { data: questions } = await db
        .from('questions')
        .select('id')
        .eq('category', selectedCategory || 'java');

      if (!questions || questions.length === 0) {
        showStatus('No questions found for this category.', true);
        startGameBtn.disabled = false;
        startGameBtn.textContent = 'START GAME';
        return;
      }

      // Shuffle and pick needed count
      const shuffled = questions.sort(() => Math.random() - 0.5);
      const selectedQuestionsIds = shuffled.slice(0, Math.min(selectedQuestions || 10, shuffled.length));

      // Update room to in_progress with first question
      const { error } = await db
        .from('rooms')
        .update({
          status: 'in_progress',
          current_question_index: 0,
          current_question_id: selectedQuestionsIds[0].id,
          question_started_at: new Date().toISOString()
        })
        .eq('id', currentRoomId);

      if (error) throw error;

      // Store question order in localStorage for this room
      localStorage.setItem('pg_room_' + currentRoomId + '_questions', JSON.stringify(selectedQuestionsIds.map(q => q.id)));

      // Navigation happens via realtime subscription
    } catch (err) {
      console.error('Start game error:', err);
      showStatus('Failed to start game.', true);
      startGameBtn.disabled = false;
      startGameBtn.textContent = 'START GAME';
    }
  });

  // ---- Leave Room ----
  leaveRoomBtn.addEventListener('click', async () => {
    await leaveRoom();
  });

  async function leaveRoom() {
    try {
      if (db && currentRoomId) {
        await db.from('players').delete().eq('id', currentPlayerId).eq('room_id', currentRoomId);

        // Check if any players remain
        const { data: remaining } = await db
          .from('players')
          .select('id')
          .eq('room_id', currentRoomId);

        if (!remaining || remaining.length === 0) {
          // Clean up room
          await db.from('rooms').delete().eq('id', currentRoomId);
        }
      }

      // Cleanup subscriptions and polling
      subscriptions.forEach(ch => db && db.removeChannel(ch));
      subscriptions = [];
      if (playerListInterval) { clearInterval(playerListInterval); playerListInterval = null; }
      currentRoomId = null;
      currentRoomCode = null;
      isHost = false;

      waitingModal.classList.add('hidden');
      createRoomBtn.disabled = false;
      createRoomBtn.textContent = 'CREATE ROOM';
      joinRoomBtn.disabled = false;
      joinRoomBtn.textContent = 'JOIN';
    } catch (err) {
      console.error('Leave room error:', err);
    }
  }

  // ---- Navigate to Game ----
  function navigateToGame() {
    // Store room info in localStorage for game page
    localStorage.setItem('pg_current_room', currentRoomId);
    localStorage.setItem('pg_current_room_code', currentRoomCode);
    localStorage.setItem('pg_player_id', currentPlayerId);
    if (playerListInterval) { clearInterval(playerListInterval); playerListInterval = null; }
    window.location.href = 'game.html';
  }

  // ---- Utility ----
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---- Handle page unload ----
  window.addEventListener('beforeunload', () => {
    // Don't auto-leave on unload; player might refresh
    // Realtime will handle connection state
  });

  // ---- Check if returning to a room ----
  (async function checkExistingRoom() {
    const existingRoom = localStorage.getItem('pg_current_room');
    if (existingRoom) {
      try {
        if (!db) db = await initSupabase();
        const { data: room } = await db
          .from('rooms')
          .select('*')
          .eq('id', existingRoom)
          .single();

        if (room && room.status === 'in_progress') {
          // Game already in progress, go to game page
          navigateToGame();
        } else if (room && room.status === 'waiting') {
          // Still in lobby, rejoin
          currentRoomId = room.id;
          currentRoomCode = room.code;
          isHost = room.host_id === currentPlayerId;

          // Restore settings
          selectedCategory = room.category;
          selectedTimer = room.timer_difficulty;
          selectedQuestions = room.question_count;
          selectedLives = room.max_lives;

          showWaitingModal();
          subscribeToPlayers();
          subscribeToRoomUpdates();
        } else {
          // Room gone or finished
          localStorage.removeItem('pg_current_room');
          localStorage.removeItem('pg_current_room_code');
        }
      } catch (err) {
        console.error('Check existing room error:', err);
      }
    }
  })();
})();
