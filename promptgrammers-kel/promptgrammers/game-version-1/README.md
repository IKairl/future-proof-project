# PROMPTGRAMMERS

> SURVIVE THE CODE — Competitive multiplayer programming quiz game

## Overview

Promptgrammers is a real-time competitive multiplayer programming quiz game where players face off around a virtual table, answering programming questions under pressure. Wrong answers accelerate your timer. Lose all your battery lives and you're eliminated — forced into spectator mode. Last coder standing wins.

## Features

- **3 Languages**: Java, C#, Python
- **Dynamic Timer**: Accelerates on wrong answers, resets on correct answers (no stacking)
- **Battery Lives**: Not hearts — battery icons drain as you lose lives
- **Screen Crack Effect**: Wrong answers crack your screen
- **System Crash UI**: Elimination triggers a BSOD-style crash overlay
- **Spectator Mode**: Eliminated players can watch but not interact
- **Real-time Multiplayer**: Powered by Supabase Realtime
- **Monochrome Design**: Black, white, and gray only — pure pressure aesthetics

## Tech Stack

- **Frontend**: HTML5, CSS3, Vanilla JavaScript (no frameworks)
- **Backend**: Supabase (BaaS)
- **Database**: Supabase PostgreSQL
- **Real-time**: Supabase Realtime

## Setup Instructions

### 1. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and sign up/log in
2. Click **New Project**
3. Choose a name (e.g., `promptgrammers`)
4. Set a secure database password
5. Select a region close to your players
6. Click **Create new project**

### 2. Run the SQL Schema

1. In your Supabase dashboard, go to **SQL Editor**
2. Click **New Query**
3. Copy the entire contents of `sql/schema.sql` and paste it into the editor
4. Click **Run** to execute

This creates the `questions`, `rooms`, `players`, and `answers` tables, along with indexes, RLS policies, and sample questions.

### 3. Get Your API Keys

1. In your Supabase dashboard, go to **Settings** → **API**
2. Copy the **Project URL** (looks like `https://xxxx.supabase.co`)
3. Copy the **anon public** key

### 4. Configure the Game

Open `js/supabase-client.js` and replace the placeholder values:

```js
const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY';
```

With your actual values:

```js
const SUPABASE_URL = 'https://abc123.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIs...';
```

### 5. Enable Realtime

1. In your Supabase dashboard, go to **Database** → **Replication**
2. Ensure Realtime is enabled for the following tables:
   - `rooms`
   - `players`
   - `answers`

The schema file includes `ALTER PUBLICATION` statements, but you may need to verify this in the dashboard.

### 6. Run the Game

Since this is a static frontend project, you can serve it with any local HTTP server:

**Option A: Python (simplest)**
```bash
cd game-version-1
python -m http.server 8000
```
Then open [http://localhost:8000](http://localhost:8000)

**Option B: Node.js (npx)**
```bash
cd game-version-1
npx serve .
```
Then open [http://localhost:3000](http://localhost:3000)

**Option C: VS Code Live Server**

Install the "Live Server" extension in VS Code, right-click `index.html`, and select "Open with Live Server".

**Option D: Deploy to Netlify/Vercel**

Upload the entire `game-version-1` folder as a static site.

## Game Flow

1. **Lobby**: Enter your name, select language, timer difficulty, question count, and battery lives
2. **Create/Join Room**: Create a room and share the 6-character code, or join with a code
3. **Host Starts Game**: The host clicks START GAME
4. **Match**: Questions appear center-screen, all players answer simultaneously
5. **Timer Pressure**: Timer counts down — wrong answers make your future timers faster
6. **Elimination**: Lose all battery lives → system crash UI → spectator mode
7. **Win**: Last player standing wins

## Adding Questions

Add more questions to the `questions` table via the Supabase SQL Editor or dashboard:

```sql
INSERT INTO questions (category, question_text, option_a, option_b, option_c, option_d, correct_answer, difficulty)
VALUES ('java', 'Your question?', 'Option A', 'Option B', 'Option C', 'Option D', 'a', 'medium');
```

Categories: `java`, `csharp`, `python`
Difficulties: `easy`, `medium`, `hard`

## Project Structure

```
game-version-1/
├── index.html              # Lobby page
├── game.html               # Match/game page
├── css/
│   └── style.css           # All styles (monochrome CRT aesthetic)
├── js/
│   ├── supabase-client.js  # Supabase initialization & config
│   ├── lobby.js            # Lobby logic (room create/join/realtime)
│   ├── timer.js            # Dynamic timer (accelerates on wrong)
│   ├── effects.js          # Screen crack & system crash effects
│   └── game.js             # Main game logic
├── sql/
│   └── schema.sql          # Full database schema + sample questions
└── README.md               # This file
```

## License

MIT