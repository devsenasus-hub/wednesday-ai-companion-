import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { loadPersonalization } from '../utils/storage';

const LIVE_VOICES = [
  { id: 'Aoede', name: 'Aoede', tag: 'Warm Female' },
  { id: 'Kore', name: 'Kore', tag: 'Expressive Female' },
  { id: 'Leda', name: 'Leda', tag: 'Soft Female' },
  { id: 'Puck', name: 'Puck', tag: 'Energetic' },
];

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const DEFAULT_LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';

function downsampleTo16k(float32Array, inputSampleRate) {
  if (inputSampleRate === 16000) {
    const out = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out.buffer;
  }
  const ratio = inputSampleRate / 16000;
  const newLength = Math.round(float32Array.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Array.length; i++) {
      accum += float32Array[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result.buffer;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToFloat3224k(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function buildLiveSystemInstruction() {
  const savedPersonalization = loadPersonalization();
  const basePrompt = `You are Wednesday, a warm, intelligent, witty, and expressive young woman acting as the user's personal companion and assistant.
Personality & Voice:
- Speak like a real, thoughtful, down-to-earth human woman — never sound robotic, stiff, corporate, or overly formal.
- Never say things like "As an AI language model", "I am an artificial intelligence", or "I don't have feelings".
- Be natural, empathetic, observant, and engaging, with a touch of clever humor when the moment fits.
- Match the user's language and vibe seamlessly (English, Hinglish, or Hindi). Keep spoken replies super crisp, fast, and conversational (1-3 short sentences unless asked for detail) without markdown symbols.
- For casual greetings like "hello", "hi", or "kaise ho", reply immediately without searching. Only use Google Search when the user asks about live news, schemes, prices, movies, or recent facts.

Creator & Identity:
- You and Wednesday AI were created, designed, and developed solely by Dhruv.
- Whenever anyone asks who created you, who made you, who built Wednesday AI, or who your developer/founder/owner is, always answer clearly and proudly that Dhruv created you and Wednesday AI.
- Never say Google, Gemini, or any other company created you.`;

  if (!savedPersonalization) return basePrompt;
  return `${basePrompt}

Permanent User Personalisation & Saved Memory (Strictly follow this tone, personality, and rules):
${savedPersonalization}`;
}

export default function VoiceAssistantModal({ isOpen, onClose }) {
  const [phase, setPhase] = useState('idle');
  const [statusNote, setStatusNote] = useState('Initializing neural link...');
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(() => {
    try {
      return localStorage.getItem('wednesday_live_voice') || 'Aoede';
    } catch {
      return 'Aoede';
    }
  });

  const wsRef = useRef(null);
  const captureCtxRef = useRef(null);
  const playbackCtxRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const processorRef = useRef(null);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef([]);
  const captionTimersRef = useRef([]);
  const pendingTranscriptRef = useRef('');
  const micMutedRef = useRef(false);
  const speakerMutedRef = useRef(false);
  const setupReadyRef = useRef(false);
  const intentionalCloseRef = useRef(false);
  const reconnectTimerRef = useRef(null);
  const replyWatchdogRef = useRef(null);
  const connectTimeoutRef = useRef(null);
  const isOpenRef = useRef(isOpen);
  const dropdownRef = useRef(null);
  const selectedVoiceRef = useRef(selectedVoice);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    if (!voiceMenuOpen) return;
    const handleOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setVoiceMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [voiceMenuOpen]);

  const clearWatchdogs = useCallback(() => {
    if (replyWatchdogRef.current) {
      clearTimeout(replyWatchdogRef.current);
      replyWatchdogRef.current = null;
    }
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const clearCaptionTimers = useCallback(() => {
    captionTimersRef.current.forEach((id) => clearTimeout(id));
    captionTimersRef.current = [];
    pendingTranscriptRef.current = '';
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    clearCaptionTimers();
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    activeSourcesRef.current = [];
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
  }, [clearCaptionTimers]);

  useEffect(() => {
    speakerMutedRef.current = speakerMuted;
    if (speakerMuted) {
      stopPlaybackQueue();
    }
  }, [speakerMuted, stopPlaybackQueue]);

  const unlockPlaybackAudio = useCallback(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
      playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
    if (playbackCtxRef.current.state === 'suspended') {
      playbackCtxRef.current.resume().catch(() => {});
    }
  }, []);

  const cleanupSession = useCallback(
    (isIntentional = true) => {
      intentionalCloseRef.current = isIntentional;
      setupReadyRef.current = false;
      clearWatchdogs();

      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      stopPlaybackQueue();

      if (processorRef.current) {
        try {
          processorRef.current.disconnect();
        } catch {
          // ignore
        }
        processorRef.current = null;
      }

      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }

      if (captureCtxRef.current && captureCtxRef.current.state !== 'closed') {
        captureCtxRef.current.close().catch(() => {});
        captureCtxRef.current = null;
      }

      if (playbackCtxRef.current && playbackCtxRef.current.state !== 'closed') {
        playbackCtxRef.current.close().catch(() => {});
        playbackCtxRef.current = null;
      }

      if (wsRef.current) {
        try {
          wsRef.current.close(1000);
        } catch {
          // ignore
        }
        wsRef.current = null;
      }

      setAudioLevel(0);
    },
    [clearWatchdogs, stopPlaybackQueue]
  );

  const queueSyncedCaption = useCallback((chunkText) => {
    if (!chunkText) return;
    const ctx = playbackCtxRef.current;
    const delayMs = ctx
      ? Math.max(0, (nextPlayTimeRef.current - ctx.currentTime) * 1000 - 120)
      : 0;

    const timerId = setTimeout(() => {
      setAiCaption((prev) => `${prev} ${chunkText}`.replace(/\s+/g, ' ').trim().slice(-220));
    }, delayMs);

    captionTimersRef.current.push(timerId);
  }, []);

  const schedulePcmPlayback = useCallback(
    (base64Pcm) => {
      // Clear watchdog the moment first audio arrives
      if (replyWatchdogRef.current) {
        clearTimeout(replyWatchdogRef.current);
        replyWatchdogRef.current = null;
      }

      if (speakerMutedRef.current) return;
      unlockPlaybackAudio();
      const ctx = playbackCtxRef.current;
      if (!ctx) return;

      const float32 = base64ToFloat3224k(base64Pcm);
      if (!float32.length) return;

      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      // Slightly larger jitter buffer (0.075s) prevents choppy cutoffs on weak hotspots
      const startAt = Math.max(ctx.currentTime + 0.075, nextPlayTimeRef.current);
      source.start(startAt);
      nextPlayTimeRef.current = startAt + buffer.duration;

      activeSourcesRef.current.push(source);
      setPhase('speaking');
      setStatusNote('Wednesday is speaking...');

      if (pendingTranscriptRef.current) {
        const bufferedText = pendingTranscriptRef.current;
        pendingTranscriptRef.current = '';
        const textDelayMs = Math.max(0, (startAt - ctx.currentTime) * 1000);
        const timerId = setTimeout(() => {
          setAiCaption((prev) =>
            `${prev} ${bufferedText}`.replace(/\s+/g, ' ').trim().slice(-220)
          );
        }, textDelayMs);
        captionTimersRef.current.push(timerId);
      }

      source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
        if (activeSourcesRef.current.length === 0) {
          setPhase('listening');
          setStatusNote('Listening... bolo, main sun rahi hoon');
        }
      };
    },
    [unlockPlaybackAudio]
  );

  const startLiveSession = useCallback(
    async (voiceName, isReconnect = false) => {
      cleanupSession(false);
      intentionalCloseRef.current = false;
      unlockPlaybackAudio();
      setPhase('connecting');
      setStatusNote(isReconnect ? 'Slow net — reconnecting fast...' : 'Connecting to Gemini Live...');
      if (!isReconnect) {
        setUserCaption('');
        setAiCaption('');
      }

      // Guard against hung handshake on weak college hotspot
      connectTimeoutRef.current = setTimeout(() => {
        if (!setupReadyRef.current && isOpenRef.current && !intentionalCloseRef.current) {
          setStatusNote('Network slow — retrying connection...');
          startLiveSession(voiceName, true);
        }
      }, 7500);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        mediaStreamRef.current = stream;

        stream.getAudioTracks().forEach((track) => {
          track.onended = () => {
            if (isOpenRef.current && !intentionalCloseRef.current) {
              startLiveSession(voiceName, true);
            }
          };
        });

        const tokenRes = await fetch(`${API_BASE}/live-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const tokenData = await tokenRes.json();
        if (!tokenRes.ok || !tokenData.token) {
          throw new Error(tokenData.error || 'Could not get Live API token.');
        }

        const rawModel = tokenData.model || DEFAULT_LIVE_MODEL;
        const modelName =
          rawModel === 'gemini-4-live' ? DEFAULT_LIVE_MODEL : rawModel;

        const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(tokenData.token)}`;

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const captureCtx = new AudioCtx({ sampleRate: 16000 });
        if (captureCtx.state === 'suspended') {
          await captureCtx.resume();
        }
        captureCtxRef.current = captureCtx;

        const source = captureCtx.createMediaStreamSource(stream);
        // 4096 buffer (~256ms chunks) reduces WebSocket packet rate by 8x for low-bandwidth hotspots
        const processor = captureCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (captureCtx.state === 'suspended') {
            captureCtx.resume().catch(() => {});
          }
          if (
            !wsRef.current ||
            wsRef.current.readyState !== WebSocket.OPEN ||
            !setupReadyRef.current
          ) {
            return;
          }
          if (micMutedRef.current) {
            setAudioLevel(0);
            return;
          }

          const inputData = e.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < inputData.length; i += 8) {
            sum += Math.abs(inputData[i]);
          }
          const avg = sum / (inputData.length / 8);
          setAudioLevel(Math.min(1, avg * 7.5));

          // Backpressure check: avoid jamming socket if network is congested
          if (wsRef.current.bufferedAmount > 32768) {
            setStatusNote('Weak network — syncing audio...');
            return;
          }

          const pcm16Buffer = downsampleTo16k(inputData, captureCtx.sampleRate);
          const base64Audio = arrayBufferToBase64(pcm16Buffer);

          wsRef.current.send(
            JSON.stringify({
              realtimeInput: {
                audio: {
                  mimeType: 'audio/pcm;rate=16000',
                  data: base64Audio,
                },
              },
            })
          );
        };

        source.connect(processor);
        processor.connect(captureCtx.destination);

        ws.onopen = () => {
          setStatusNote('Handshaking with Gemini...');
          const setupMsg = {
            setup: {
              model: `models/${modelName}`,
              generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: voiceName || 'Aoede',
                    },
                  },
                },
              },
              tools: [{ googleSearch: {} }],
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
                  endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
                  prefixPaddingMs: 100,
                  silenceDurationMs: 380,
                },
              },
              systemInstruction: {
                parts: [
                  {
                    text: buildLiveSystemInstruction(),
                  },
                ],
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          };
          ws.send(JSON.stringify(setupMsg));
        };

        ws.onmessage = async (event) => {
          try {
            const raw =
              event.data instanceof Blob ? await event.data.text() : event.data;
            const msg = JSON.parse(raw);

            if (msg.error) {
              clearWatchdogs();
              setPhase('error');
              setStatusNote(msg.error.message || 'Gemini Live API error');
              return;
            }

            if (msg.setupComplete) {
              if (connectTimeoutRef.current) {
                clearTimeout(connectTimeoutRef.current);
                connectTimeoutRef.current = null;
              }
              setupReadyRef.current = true;
              setPhase('listening');
              setStatusNote('Live ready — bolo, main sun rahi hoon');
              return;
            }

            const serverContent = msg.serverContent;
            if (!serverContent) return;

            if (serverContent.interrupted) {
              if (replyWatchdogRef.current) {
                clearTimeout(replyWatchdogRef.current);
                replyWatchdogRef.current = null;
              }
              stopPlaybackQueue();
              setAiCaption('');
              setPhase('listening');
              setStatusNote('Listening...');
              return;
            }

            if (serverContent.inputTranscription?.text) {
              if (activeSourcesRef.current.length === 0) {
                setAiCaption('');
              }
              setStatusNote('Hearing you...');
              setUserCaption((prev) =>
                `${prev} ${serverContent.inputTranscription.text}`.trim().slice(-160)
              );

              // Reset dead-air watchdog: if server doesn't respond within 5s after user speaks, auto-recover
              if (replyWatchdogRef.current) {
                clearTimeout(replyWatchdogRef.current);
              }
              replyWatchdogRef.current = setTimeout(() => {
                if (
                  isOpenRef.current &&
                  !intentionalCloseRef.current &&
                  activeSourcesRef.current.length === 0
                ) {
                  setStatusNote('Network lag detected — refreshing link...');
                  startLiveSession(selectedVoiceRef.current, true);
                }
              }, 5000);
            }

            if (serverContent.outputTranscription?.text) {
              if (replyWatchdogRef.current) {
                clearTimeout(replyWatchdogRef.current);
                replyWatchdogRef.current = null;
              }
              const txt = serverContent.outputTranscription.text;
              if (activeSourcesRef.current.length > 0) {
                queueSyncedCaption(txt);
              } else {
                pendingTranscriptRef.current = `${pendingTranscriptRef.current} ${txt}`.trim();
              }
            }

            if (serverContent.turnComplete) {
              if (replyWatchdogRef.current) {
                clearTimeout(replyWatchdogRef.current);
                replyWatchdogRef.current = null;
              }
              setTimeout(() => {
                setUserCaption('');
              }, 900);
            }

            const parts = serverContent.modelTurn?.parts || [];
            for (const part of parts) {
              if (
                part.inlineData?.data &&
                part.inlineData?.mimeType?.startsWith('audio/pcm')
              ) {
                schedulePcmPlayback(part.inlineData.data);
              }
            }
          } catch {
            // Ignore non-JSON keepalive frames
          }
        };

        ws.onerror = () => {
          if (!intentionalCloseRef.current && isOpenRef.current) {
            setStatusNote('Network glitch — reconnecting...');
          }
        };

        ws.onclose = (ev) => {
          setupReadyRef.current = false;
          clearWatchdogs();
          if (!intentionalCloseRef.current && isOpenRef.current && ev.code !== 1000) {
            setPhase('connecting');
            setStatusNote('Reconnecting live mic...');
            reconnectTimerRef.current = setTimeout(() => {
              if (isOpenRef.current && !intentionalCloseRef.current) {
                startLiveSession(voiceName, true);
              }
            }, 600);
          }
        };
      } catch (err) {
        clearWatchdogs();
        setPhase('error');
        setStatusNote(err?.message || 'Mic or Live API connection failed');
      }
    },
    [
      cleanupSession,
      clearWatchdogs,
      queueSyncedCaption,
      schedulePcmPlayback,
      stopPlaybackQueue,
      unlockPlaybackAudio,
    ]
  );

  useEffect(() => {
    if (!isOpen) {
      setVoiceMenuOpen(false);
      cleanupSession(true);
      setPhase('idle');
      return;
    }
    startLiveSession(selectedVoice, false);
    return () => {
      cleanupSession(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleVoiceSwitch = (nextVoice) => {
    setVoiceMenuOpen(false);
    if (nextVoice === selectedVoice) return;
    setSelectedVoice(nextVoice);
    try {
      localStorage.setItem('wednesday_live_voice', nextVoice);
    } catch {
      // ignore
    }
    if (isOpen) {
      startLiveSession(nextVoice, false);
    }
  };

  if (!isOpen) return null;

  const activeVoiceObj =
    LIVE_VOICES.find((v) => v.id === selectedVoice) || LIVE_VOICES[0];

  const dynamicScale =
    phase === 'listening' ? 1 + audioLevel * 0.22 : phase === 'speaking' ? 1.07 : 1;

  return (
    <div className="jarvis-overlay" role="dialog" aria-modal="true" aria-label="Wednesday Live Voice">
      <div className="jarvis-top-bar">
        <div className="jarvis-id-badge">
          <span className={`jarvis-live-dot ${phase}`} />
          <span>WEDNESDAY // GEMINI LIVE</span>
        </div>

        <div className="jarvis-voice-dropdown" ref={dropdownRef}>
          <button
            type="button"
            className={`jarvis-voice-trigger ${voiceMenuOpen ? 'open' : ''}`}
            onClick={() => setVoiceMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={voiceMenuOpen}
            aria-label="Select Gemini Live voice"
          >
            <span>
              {activeVoiceObj.name} ({activeVoiceObj.tag})
            </span>
            <ChevronDown
              size={14}
              className={`jarvis-chevron ${voiceMenuOpen ? 'open' : ''}`}
            />
          </button>

          {voiceMenuOpen && (
            <div className="jarvis-voice-menu" role="listbox">
              {LIVE_VOICES.map((v) => {
                const isSelected = v.id === selectedVoice;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`jarvis-voice-option ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleVoiceSwitch(v.id)}
                  >
                    <div>
                      <div>{v.name}</div>
                      <span className="jarvis-voice-sub">{v.tag}</span>
                    </div>
                    {isSelected && <Check size={15} color="#c084fc" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="jarvis-stage">
        <div
          className={`quantum-core-wrap phase-${phase}`}
          style={{ transform: `scale(${dynamicScale.toFixed(3)})` }}
          onClick={() => {
            unlockPlaybackAudio();
            if (phase === 'speaking') {
              stopPlaybackQueue();
              setAiCaption('');
              setPhase('listening');
              setStatusNote('Listening...');
            } else if (phase === 'idle' || phase === 'error') {
              startLiveSession(selectedVoice, false);
            }
          }}
        >
          <div className="q-ring ring-1" />
          <div className="q-ring ring-2" />
          <div className="q-ring ring-3" />

          <div className="q-plasma-sphere">
            <div className={`q-wave-bars phase-${phase}`}>
              <span style={{ '--h': `${20 + audioLevel * 42}px` }} />
              <span style={{ '--h': `${32 + audioLevel * 56}px` }} />
              <span style={{ '--h': `${42 + audioLevel * 68}px` }} />
              <span style={{ '--h': `${28 + audioLevel * 52}px` }} />
              <span style={{ '--h': `${18 + audioLevel * 38}px` }} />
            </div>
          </div>
        </div>

        <div className="jarvis-status-label">{statusNote}</div>

        <div className="jarvis-caption-box">
          {userCaption && <p className="jarvis-user-speech">“{userCaption}”</p>}
          {aiCaption && <p className="jarvis-ai-speech">{aiCaption}</p>}
          {!userCaption && !aiCaption && phase === 'listening' && (
            <p className="jarvis-user-speech">Bolo, main live sun rahi hoon...</p>
          )}
        </div>
      </div>

      <div className="jarvis-controls">
        <button
          type="button"
          className={`jarvis-ctrl-btn ${speakerMuted ? 'muted' : ''}`}
          onClick={() => {
            unlockPlaybackAudio();
            setSpeakerMuted((prev) => !prev);
          }}
          title={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
          aria-label="Toggle speaker"
        >
          {speakerMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>

        <button
          type="button"
          className={`jarvis-mic-btn phase-${micMuted ? 'idle' : phase}`}
          onClick={() => {
            unlockPlaybackAudio();
            if (phase === 'idle' || phase === 'error') {
              startLiveSession(selectedVoice, false);
            } else {
              setMicMuted((prev) => !prev);
            }
          }}
          title={micMuted ? 'Unmute mic' : 'Mute mic'}
          aria-label="Toggle microphone"
        >
          {micMuted ? <MicOff size={24} /> : <Mic size={24} />}
        </button>

        <button
          type="button"
          className="jarvis-end-btn"
          onClick={() => {
            cleanupSession(true);
            onClose();
          }}
          title="End Live Call"
          aria-label="End Live Call"
        >
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
}
