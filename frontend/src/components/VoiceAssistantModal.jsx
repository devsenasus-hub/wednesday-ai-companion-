import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';

const VOICE_MODELS = [
  { id: 'en-IN-NeerjaNeural', label: 'Neerja (Hinglish)' },
  { id: 'hi-IN-SwaraNeural', label: 'Swara (Hindi)' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US English)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (British)' },
];

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' Code snippet screen par hai. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*#_~>]/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function VoiceAssistantModal({
  isOpen,
  onClose,
  onSendVoiceMessage,
  isGenerating,
  latestAssistantMessage,
}) {
  const [phase, setPhase] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [muted, setMuted] = useState(false);
  const [statusNote, setStatusNote] = useState('Tap mic or start speaking');
  const [selectedVoice, setSelectedVoice] = useState(() => {
    try {
      return localStorage.getItem('wednesday_voice_model') || 'en-IN-NeerjaNeural';
    } catch {
      return 'en-IN-NeerjaNeural';
    }
  });

  const recognitionRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const micStreamRef = useRef(null);
  const rafRef = useRef(null);
  const lastSpokenIdRef = useRef(null);
  const wasGeneratingRef = useRef(false);
  const audioPlayerRef = useRef(null);
  const audioUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);

  const handleVoiceChange = (nextVoice) => {
    setSelectedVoice(nextVoice);
    try {
      localStorage.setItem('wednesday_voice_model', nextVoice);
    } catch {
      // ignore
    }
  };

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    stopAudioMeter();
  }, [stopAudioMeter]);

  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.src = '';
      } catch {
        // ignore
      }
      audioPlayerRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const startAudioMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length;
        setAudioLevel(Math.min(1, avg / 95));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Fallback if mic visualizer blocked
    }
  }, []);

  const startListening = useCallback(() => {
    stopSpeaking();
    stopRecognition();

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setStatusNote('Voice input not supported on this browser. Try Android Chrome.');
      setPhase('idle');
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = selectedVoice === 'hi-IN-SwaraNeural' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalHeard = '';

    recognition.onstart = () => {
      setPhase('listening');
      setTranscript('');
      setStatusNote('Listening... speak in Hindi, English or Hinglish');
      startAudioMeter();
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalHeard += chunk;
        } else {
          interim += chunk;
        }
      }
      setTranscript((finalHeard || interim).trim());
    };

    recognition.onerror = (event) => {
      stopAudioMeter();
      if (event.error === 'no-speech') {
        setStatusNote('Kuch sunai nahi diya — tap mic to speak');
      } else if (event.error === 'not-allowed') {
        setStatusNote('Mic permission denied — allow mic in browser settings');
      } else {
        setStatusNote('Tap mic to speak again');
      }
      setPhase('idle');
    };

    recognition.onend = () => {
      stopAudioMeter();
      const cleaned = finalHeard.trim();
      if (cleaned) {
        setPhase('thinking');
        setStatusNote('Wednesday is thinking...');
        onSendVoiceMessage(cleaned);
      } else {
        setPhase((prev) => (prev === 'listening' ? 'idle' : prev));
      }
    };

    try {
      recognition.start();
    } catch {
      setPhase('idle');
    }
  }, [onSendVoiceMessage, selectedVoice, startAudioMeter, stopRecognition, stopSpeaking]);

  const speakWithBrowserFallback = useCallback((text) => {
    if (!('speechSynthesis' in window)) {
      setPhase('idle');
      setStatusNote('Tap mic to reply');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.includes('en-IN') || v.lang.includes('hi-IN')) ||
      voices[0];

    if (preferred) utterance.voice = preferred;
    utterance.rate = 1.03;
    utterance.pitch = 1.06;

    utterance.onstart = () => {
      setPhase('speaking');
      setStatusNote('Wednesday is speaking...');
    };
    utterance.onend = () => {
      setPhase('idle');
      setStatusNote('Tap mic to continue');
    };
    utterance.onerror = () => {
      setPhase('idle');
      setStatusNote('Tap mic to continue');
    };

    window.speechSynthesis.speak(utterance);
  }, []);

  const speakResponse = useCallback(
    async (rawText) => {
      const text = cleanTextForSpeech(rawText);
      if (!text || muted) {
        setPhase('idle');
        setStatusNote('Tap mic to reply');
        return;
      }

      stopSpeaking();
      setPhase('thinking');
      setStatusNote('Generating neural voice...');

      const controller = new AbortController();
      ttsAbortRef.current = controller;

      try {
        const res = await fetch(`${API_BASE}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: selectedVoice }),
          signal: controller.signal,
        });

        if (!res.ok) throw new Error('Neural TTS unavailable');

        const blob = await res.blob();
        if (!blob || blob.size === 0) throw new Error('Empty audio stream');

        const url = URL.createObjectURL(blob);
        audioUrlRef.current = url;

        const audio = new Audio(url);
        audioPlayerRef.current = audio;

        audio.onplay = () => {
          setPhase('speaking');
          setStatusNote('Wednesday is speaking...');
        };

        audio.onended = () => {
          stopSpeaking();
          setPhase('idle');
          setStatusNote('Tap mic to continue');
        };

        audio.onerror = () => {
          stopSpeaking();
          speakWithBrowserFallback(text);
        };

        await audio.play();
      } catch (err) {
        if (err?.name === 'AbortError') return;
        speakWithBrowserFallback(text);
      }
    },
    [muted, selectedVoice, speakWithBrowserFallback, stopSpeaking]
  );

  useEffect(() => {
    if (!isOpen) {
      stopRecognition();
      stopSpeaking();
      setPhase('idle');
      setTranscript('');
      return;
    }
    if (latestAssistantMessage?.id) {
      lastSpokenIdRef.current = latestAssistantMessage.id;
    }
    const timer = setTimeout(() => {
      startListening();
    }, 280);
    return () => {
      clearTimeout(timer);
      stopRecognition();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (isGenerating) {
      wasGeneratingRef.current = true;
      setPhase('thinking');
      setStatusNote('Synthesizing response...');
      return;
    }

    if (
      wasGeneratingRef.current &&
      !isGenerating &&
      latestAssistantMessage &&
      latestAssistantMessage.id !== lastSpokenIdRef.current &&
      latestAssistantMessage.content
    ) {
      wasGeneratingRef.current = false;
      lastSpokenIdRef.current = latestAssistantMessage.id;
      speakResponse(latestAssistantMessage.content);
    }
  }, [isGenerating, isOpen, latestAssistantMessage, speakResponse]);

  if (!isOpen) return null;

  const dynamicScale =
    phase === 'listening' ? 1 + audioLevel * 0.24 : phase === 'speaking' ? 1.06 : 1;

  return (
    <div className="jarvis-overlay" role="dialog" aria-modal="true" aria-label="Wednesday Voice Assistant">
      <div className="jarvis-top-bar">
        <div className="jarvis-id-badge">
          <span className={`jarvis-live-dot ${phase}`} />
          <span>WEDNESDAY // NEURAL</span>
        </div>

        <select
          className="jarvis-voice-select"
          value={selectedVoice}
          onChange={(e) => handleVoiceChange(e.target.value)}
          aria-label="Select voice model"
        >
          {VOICE_MODELS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </div>

      <div className="jarvis-stage">
        <div
          className={`quantum-core-wrap phase-${phase}`}
          style={{ transform: `scale(${dynamicScale.toFixed(3)})` }}
          onClick={() => {
            if (phase === 'listening') {
              stopRecognition();
              setPhase('idle');
              setStatusNote('Paused — tap mic to speak');
            } else if (phase === 'speaking') {
              stopSpeaking();
              startListening();
            } else if (phase === 'idle') {
              startListening();
            }
          }}
        >
          <div className="q-ring ring-1" />
          <div className="q-ring ring-2" />
          <div className="q-ring ring-3" />

          <div className="q-plasma-sphere">
            <div className={`q-wave-bars phase-${phase}`}>
              <span style={{ '--h': `${22 + audioLevel * 45}px` }} />
              <span style={{ '--h': `${34 + audioLevel * 60}px` }} />
              <span style={{ '--h': `${44 + audioLevel * 72}px` }} />
              <span style={{ '--h': `${30 + audioLevel * 55}px` }} />
              <span style={{ '--h': `${20 + audioLevel * 42}px` }} />
            </div>
          </div>
        </div>

        <div className="jarvis-status-label">{statusNote}</div>

        <div className="jarvis-caption-box">
          {phase === 'listening' && (
            <p className="jarvis-user-speech">
              {transcript || 'Bolo, main sun rahi hoon...'}
            </p>
          )}
          {phase === 'thinking' && (
            <p className="jarvis-user-speech">{transcript || 'Processing...'}</p>
          )}
          {(phase === 'speaking' || phase === 'idle') && latestAssistantMessage?.content && (
            <p className="jarvis-ai-speech">
              {cleanTextForSpeech(latestAssistantMessage.content).slice(0, 220)}
              {cleanTextForSpeech(latestAssistantMessage.content).length > 220 ? '...' : ''}
            </p>
          )}
        </div>
      </div>

      <div className="jarvis-controls">
        <button
          type="button"
          className={`jarvis-ctrl-btn ${muted ? 'muted' : ''}`}
          onClick={() => {
            if (!muted) stopSpeaking();
            setMuted((prev) => !prev);
          }}
          title={muted ? 'Unmute voice' : 'Mute voice'}
          aria-label={muted ? 'Unmute voice' : 'Mute voice'}
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>

        <button
          type="button"
          className={`jarvis-mic-btn phase-${phase}`}
          onClick={() => {
            if (phase === 'listening') {
              stopRecognition();
              setPhase('idle');
            } else {
              startListening();
            }
          }}
          title={phase === 'listening' ? 'Stop listening' : 'Tap to speak'}
          aria-label="Toggle microphone"
        >
          {phase === 'listening' ? <MicOff size={24} /> : <Mic size={24} />}
        </button>

        <button
          type="button"
          className="jarvis-end-btn"
          onClick={() => {
            stopRecognition();
            stopSpeaking();
            onClose();
          }}
          title="End voice session"
          aria-label="End voice session"
        >
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
}
