// =============================================
// PROMPTGRAMMERS - Supabase Client Configuration
// =============================================

const SUPABASE_URL = 'https://gmmrcwchcjnbvngurabg.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdtbXJjd2NoY2puYnZuZ3VyYWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwNDkwNzYsImV4cCI6MjA5MTYyNTA3Nn0.uRNFwKBmhdZvOIQnYOLAjgLIuyI8Ka2i6EalqRm-DjA';

// Renamed from `supabase` to avoid clash with window.supabase from CDN
let _supabaseClient;

function initSupabase() {
  if (_supabaseClient) {
    return Promise.resolve(_supabaseClient);
  }

  return new Promise((resolve, reject) => {
    if (window.supabase) {
      _supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      resolve(_supabaseClient);
    } else {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      script.onload = () => {
        _supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        resolve(_supabaseClient);
      };
      script.onerror = () => reject(new Error('Failed to load Supabase client'));
      document.head.appendChild(script);
    }
  });
}

// Generate or retrieve a persistent player ID
function getPlayerId() {
  let id = localStorage.getItem('pg_player_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('pg_player_id', id);
  }
  return id;
}

// Generate a random room code
function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}
