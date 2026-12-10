const FEMALE_VOICE_HINTS = [
  'neerja',
  'heera',
  'raveena',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'zira',
  'hazel',
  'susan',
  'aria',
  'jenny',
  'natasha',
  'google uk english female',
  'google us english',
  'female',
];

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

function stripMarkdownForSpeech(text) {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\(.*?\)/g, '$1')
    .replace(/[#>*_~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickFemaleVoice() {
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  for (const hint of FEMALE_VOICE_HINTS) {
    const match = voices.find((v) => v.name.toLowerCase().includes(hint));
    if (match) return match;
  }

  return voices.find((v) => v.lang.startsWith('en')) || voices[0];
}

export function stopSpeech() {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

export function speakText(rawText, { onStart, onEnd, onError } = {}) {
  if (!isSpeechSupported()) {
    onError?.('Text-to-speech is not supported in this browser.');
    return;
  }

  const cleanText = stripMarkdownForSpeech(rawText);
  if (!cleanText) {
    onEnd?.();
    return;
  }

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const voice = pickFemaleVoice();
  if (voice) utterance.voice = voice;
  utterance.rate = 1.02;
  utterance.pitch = 1.08;

  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  window.speechSynthesis.speak(utterance);
}
