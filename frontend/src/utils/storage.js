const CONVERSATIONS_KEY = 'nova_ai_conversations_v1';
const ACTIVE_CHAT_KEY = 'nova_ai_active_chat_v1';
const THEME_KEY = 'nova_ai_theme_v1';
const PERSONALIZATION_KEY = 'wednesday_personalization_v1';

export function loadConversations() {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to load conversations from LocalStorage:', err);
    return [];
  }
}

export function saveConversations(conversations) {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
  } catch (err) {
    console.error('Failed to save conversations to LocalStorage:', err);
  }
}

export function loadActiveChatId() {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY) || null;
  } catch {
    return null;
  }
}

export function saveActiveChatId(id) {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_CHAT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadPersonalization() {
  try {
    return localStorage.getItem(PERSONALIZATION_KEY) || '';
  } catch {
    return '';
  }
}

export function savePersonalization(text) {
  try {
    const trimmed = (text || '').trim();
    if (trimmed) {
      localStorage.setItem(PERSONALIZATION_KEY, trimmed);
    } else {
      localStorage.removeItem(PERSONALIZATION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `chat_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function generateTitleFromPrompt(text) {
  const cleaned = text.trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'New Chat';
  return cleaned.length > 38 ? `${cleaned.slice(0, 38)}...` : cleaned;
}
