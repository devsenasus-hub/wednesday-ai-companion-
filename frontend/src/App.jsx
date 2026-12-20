import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import Sidebar from './components/Sidebar';
import ChatHeader from './components/ChatHeader';
import WelcomeScreen from './components/WelcomeScreen';
import MessageList from './components/MessageList';
import ChatInput from './components/ChatInput';
import VoiceAssistantModal from './components/VoiceAssistantModal';
import Toast from './components/Toast';
import { checkBackendHealth, generateImage, streamChat } from './services/api';
import { stopSpeech } from './utils/speech';
import {
  generateId,
  generateTitleFromPrompt,
  loadConversations,
  loadPersonalization,
  loadTheme,
  saveActiveChatId,
  saveConversations,
  savePersonalization,
  saveTheme,
} from './utils/storage';

function detectImageIntent(text, hasRecentImage) {
  const t = text.trim().toLowerCase();
  if (!t) return false;

  // Explicit image creation / generation commands without pressing the button
  const explicitCreate =
    /\b(generate|create|make|draw|design|paint|render)\s+(an?\s+)?(image|photo|picture|pic|poster|banner|logo|illustration|graphic|wallpaper|list image|infographic)\b/.test(
      t
    ) ||
    /\b(image|photo|picture|poster|banner|logo)\s+(generate|banao|bana|banakar|create)\b/.test(t) ||
    /^(generate image|image generate|create image|make image|ek photo bana|ek image bana)/.test(t);

  if (explicitCreate) return true;

  // Follow-up edit commands when a recent generated/attached image exists in the chat
  if (hasRecentImage) {
    const editFollowUp =
      /\b(is image|is photo|is pic|this image|this photo|that image|edit|change|modify|update|fix|correct|remove|add|replace|text|spelling|font|color|background|regenerate|dobara bana|phir se bana|ismein|is mein)\b/.test(
        t
      ) &&
      /\b(image|photo|pic|generate|bana|banao|edit|change|fix|correct|update|remove|add|replace|spelling|text|color|background|dobara|phir se)\b/.test(
        t
      );
    if (editFollowUp) return true;
  }

  return false;
}

function findLatestImageInMessages(messages) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.generatedImage?.data && m?.generatedImage?.mimeType) {
      return m.generatedImage;
    }
    if (Array.isArray(m?.attachments)) {
      const imgAtt = [...m.attachments]
        .reverse()
        .find((a) => a?.data && a?.mimeType?.startsWith('image/'));
      if (imgAtt) {
        return { mimeType: imgAtt.mimeType, data: imgAtt.data };
      }
    }
  }
  return null;
}

export default function App() {
  const [showSplash, setShowSplash] = useState(() => {
    try {
      return !sessionStorage.getItem('wednesday_booted');
    } catch {
      return true;
    }
  });
  const [splashHiding, setSplashHiding] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const [conversations, setConversations] = useState(() => loadConversations());
  const [activeChatId, setActiveChatId] = useState(null);

  const [personalization, setPersonalization] = useState(() => loadPersonalization());
  const [personalizeOpen, setPersonalizeOpen] = useState(false);

  const [theme, setTheme] = useState(() => loadTheme());
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 768);
  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [imageMode, setImageMode] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState(null);
  const [toast, setToast] = useState(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [backendStatus, setBackendStatus] = useState({ online: false, model: '' });

  const abortControllerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const userScrolledUpRef = useRef(false);

  useEffect(() => {
    if (!showSplash) return;
    const t1 = setTimeout(() => setSplashHiding(true), 1250);
    const t2 = setTimeout(() => {
      setShowSplash(false);
      try {
        sessionStorage.setItem('wednesday_booted', '1');
      } catch {
        // Ignore storage errors
      }
    }, 1650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [showSplash]);

  const activeChat = useMemo(
    () => conversations.find((c) => c.id === activeChatId) || null,
    [conversations, activeChatId]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveActiveChatId(activeChatId);
  }, [activeChatId]);

  useEffect(() => {
    savePersonalization(personalization);
  }, [personalization]);

  const showToast = useCallback((message, type = 'error') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    checkBackendHealth()
      .then((data) => {
        setBackendStatus({
          online: data?.status === 'ok',
          model: data?.model || '',
        });
        if (data && data.apiKeyConfigured === false) {
          showToast(
            'Backend is running, but GEMINI_API_KEY is not set in backend/.env.',
            'error'
          );
        }
      })
      .catch(() => {
        setBackendStatus({ online: false, model: '' });
      });
  }, [showToast]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    userScrolledUpRef.current = false;
    setShowScrollBtn(false);
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 80;
    userScrolledUpRef.current = !isNearBottom;
    setShowScrollBtn(!isNearBottom && (activeChat?.messages?.length || 0) > 0);
  };

  useEffect(() => {
    if (!userScrolledUpRef.current) {
      scrollToBottom('auto');
    }
  }, [activeChat?.messages, scrollToBottom]);

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
    setStreamingMessageId(null);
  }, []);

  const handleAddAttachments = useCallback(
    (newFiles) => {
      setAttachments((prev) => {
        const combined = [...prev, ...newFiles];
        if (combined.length > 4) {
          showToast('Maximum 4 attachments per message.', 'error');
          return combined.slice(0, 4);
        }
        return combined;
      });
    },
    [showToast]
  );

  const handleRemoveAttachment = useCallback((id) => {
    setAttachments((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const runImageGeneration = useCallback(
    async (chatId, promptText, assistantMsgId, referenceImage = null) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsGenerating(true);
      setStreamingMessageId(assistantMsgId);
      userScrolledUpRef.current = false;

      try {
        const result = await generateImage(promptText, controller.signal, referenceImage);
        setConversations((prev) =>
          prev.map((chat) => {
            if (chat.id !== chatId) return chat;
            return {
              ...chat,
              updatedAt: Date.now(),
              messages: chat.messages.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      content: result.caption || 'Here is what I made for you!',
                      generatedImage: result.image,
                    }
                  : m
              ),
            };
          })
        );
      } catch (err) {
        if (err?.name !== 'AbortError') {
          const errMsg = err?.message || 'Could not generate image.';
          setConversations((prev) =>
            prev.map((chat) => {
              if (chat.id !== chatId) return chat;
              return {
                ...chat,
                messages: chat.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, error: errMsg } : m
                ),
              };
            })
          );
          showToast(errMsg, 'error');
        }
      } finally {
        setIsGenerating(false);
        setStreamingMessageId(null);
        abortControllerRef.current = null;
      }
    },
    [showToast]
  );

  const runStreamForChat = useCallback(
    async (chatId, historyForApi, assistantMsgId, activePersonalization = personalization) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsGenerating(true);
      setStreamingMessageId(assistantMsgId);
      userScrolledUpRef.current = false;

      await streamChat({
        messages: historyForApi,
        personalization: activePersonalization,
        signal: controller.signal,
        onChunk: (textChunk) => {
          setConversations((prev) =>
            prev.map((chat) => {
              if (chat.id !== chatId) return chat;
              return {
                ...chat,
                updatedAt: Date.now(),
                messages: chat.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: m.content + textChunk } : m
                ),
              };
            })
          );
        },
        onDone: () => {
          setIsGenerating(false);
          setStreamingMessageId(null);
          abortControllerRef.current = null;
        },
        onError: (errMsg) => {
          setIsGenerating(false);
          setStreamingMessageId(null);
          abortControllerRef.current = null;

          setConversations((prev) =>
            prev.map((chat) => {
              if (chat.id !== chatId) return chat;
              return {
                ...chat,
                messages: chat.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, error: errMsg } : m
                ),
              };
            })
          );
          showToast(errMsg, 'error');
        },
      });
    },
    [personalization, showToast]
  );

  const handleSendMessage = useCallback(
    async (overrideText) => {
      const rawText = (typeof overrideText === 'string' ? overrideText : inputValue).trim();
      const currentAttachments = typeof overrideText === 'string' ? [] : attachments;
      const isImagineCommand = rawText.toLowerCase().startsWith('/imagine ');
      const cleanPrompt = isImagineCommand ? rawText.slice(9).trim() : rawText;

      const currentChatObj = activeChatId
        ? conversations.find((c) => c.id === activeChatId)
        : null;
      const priorMessages = currentChatObj?.messages || [];
      const attachedImage = currentAttachments.find(
        (a) => a?.data && a?.mimeType?.startsWith('image/')
      );
      const lastImageInChat = attachedImage
        ? { mimeType: attachedImage.mimeType, data: attachedImage.data }
        : findLatestImageInMessages(priorMessages);

      const wantsImage =
        imageMode ||
        isImagineCommand ||
        detectImageIntent(cleanPrompt, Boolean(lastImageInChat));

      if ((!cleanPrompt && currentAttachments.length === 0) || isGenerating) return;
      if (wantsImage && !cleanPrompt) {
        showToast('Please describe the image you want Wednesday to create.', 'error');
        return;
      }

      if (typeof overrideText !== 'string') {
        setInputValue('');
        setAttachments([]);
      }
      if (imageMode) setImageMode(false);

      // Auto-detect permanent personality / memory instructions in chat
      let nextPersonalization = personalization;
      const lowerText = cleanPrompt.toLowerCase();
      const isMemoryRule =
        !wantsImage &&
        /\b(hamesha|always|yaad rakh|remember|behave|personality|is way mein|mere saath|talk to me like|act like)\b/.test(
          lowerText
        );

      if (isMemoryRule && cleanPrompt.length >= 12) {
        const lines = personalization ? personalization.split('\n').filter(Boolean) : [];
        if (!lines.includes(cleanPrompt)) {
          lines.push(cleanPrompt);
        }
        nextPersonalization = lines.slice(-15).join('\n');
        setPersonalization(nextPersonalization);
        showToast('Personalisation saved permanently ✨', 'success');
      }

      const userMsg = {
        id: generateId(),
        role: 'user',
        content: wantsImage ? `🎨 ${cleanPrompt}` : cleanPrompt,
        attachments: wantsImage ? [] : currentAttachments,
        createdAt: Date.now(),
      };

      const assistantMsgId = generateId();
      const assistantPlaceholder = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        isImageRequest: wantsImage,
        referenceImage: wantsImage ? lastImageInChat : null,
        createdAt: Date.now(),
      };

      let targetChatId = activeChatId;
      let historyForApi = [];
      const titleSeed = cleanPrompt || currentAttachments[0]?.name || 'New Chat';

      if (!targetChatId || !conversations.some((c) => c.id === targetChatId)) {
        targetChatId = generateId();
        const newChat = {
          id: targetChatId,
          title: generateTitleFromPrompt(titleSeed),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [userMsg, assistantPlaceholder],
        };
        historyForApi = [userMsg];
        setConversations((prev) => [newChat, ...prev]);
        setActiveChatId(targetChatId);
      } else {
        const validPriorMessages = priorMessages.filter(
          (m) => !m.error && (m.content?.trim() || m.attachments?.length > 0)
        );
        historyForApi = [...validPriorMessages, userMsg];

        setConversations((prev) => {
          const updated = prev.map((chat) => {
            if (chat.id !== targetChatId) return chat;
            const shouldUpdateTitle =
              chat.messages.length === 0 || chat.title === 'New Chat';
            return {
              ...chat,
              title: shouldUpdateTitle ? generateTitleFromPrompt(titleSeed) : chat.title,
              updatedAt: Date.now(),
              messages: [...chat.messages, userMsg, assistantPlaceholder],
            };
          });
          return updated.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        });
      }

      if (wantsImage) {
        await runImageGeneration(targetChatId, cleanPrompt, assistantMsgId, lastImageInChat);
      } else {
        await runStreamForChat(targetChatId, historyForApi, assistantMsgId, nextPersonalization);
      }
    },
    [
      activeChatId,
      attachments,
      conversations,
      imageMode,
      inputValue,
      isGenerating,
      personalization,
      runImageGeneration,
      runStreamForChat,
      showToast,
    ]
  );

  const handleRegenerateOrRetry = useCallback(
    async (assistantMsgId) => {
      if (isGenerating || !activeChat) return;

      const msgIndex = activeChat.messages.findIndex((m) => m.id === assistantMsgId);
      if (msgIndex === -1) return;

      const targetAssistantMsg = activeChat.messages[msgIndex];
      const priorSlice = activeChat.messages.slice(0, msgIndex);
      const historyBeforeAssistant = priorSlice.filter(
        (m) => !m.error && (m.content?.trim() || m.attachments?.length > 0)
      );

      const lastUserMsg = historyBeforeAssistant[historyBeforeAssistant.length - 1];
      if (!lastUserMsg || lastUserMsg.role !== 'user') {
        showToast('No preceding user prompt found to retry.', 'error');
        return;
      }

      const refImg =
        targetAssistantMsg.referenceImage || findLatestImageInMessages(priorSlice);

      const freshAssistantId = generateId();
      const freshPlaceholder = {
        id: freshAssistantId,
        role: 'assistant',
        content: '',
        isImageRequest: Boolean(targetAssistantMsg.isImageRequest),
        referenceImage: targetAssistantMsg.isImageRequest ? refImg : null,
        createdAt: Date.now(),
      };

      setConversations((prev) =>
        prev.map((chat) => {
          if (chat.id !== activeChat.id) return chat;
          return {
            ...chat,
            updatedAt: Date.now(),
            messages: [...priorSlice, freshPlaceholder],
          };
        })
      );

      if (targetAssistantMsg.isImageRequest) {
        const prompt = lastUserMsg.content.replace(/^🎨\s*/, '').trim();
        await runImageGeneration(activeChat.id, prompt, freshAssistantId, refImg);
      } else {
        await runStreamForChat(activeChat.id, historyBeforeAssistant, freshAssistantId, personalization);
      }
    },
    [activeChat, isGenerating, personalization, runImageGeneration, runStreamForChat, showToast]
  );

  const handleNewChat = () => {
    if (isGenerating) handleStop();
    stopSpeech();
    setActiveChatId(null);
    setInputValue('');
    setAttachments([]);
    setImageMode(false);
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  };

  const handleSelectChat = (id) => {
    if (isGenerating) handleStop();
    stopSpeech();
    setActiveChatId(id);
    userScrolledUpRef.current = false;
    if (window.innerWidth <= 768) {
      setSidebarOpen(false);
    }
  };

  const handleRenameChat = (id, newTitle) => {
    setConversations((prev) =>
      prev.map((chat) => (chat.id === id ? { ...chat, title: newTitle } : chat))
    );
  };

  const handleDeleteChat = (id) => {
    if (id === activeChatId) {
      if (isGenerating) handleStop();
      stopSpeech();
    }
    setConversations((prev) => {
      const remaining = prev.filter((chat) => chat.id !== id);
      if (id === activeChatId) {
        setActiveChatId(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });
  };

  const handleClearAll = () => {
    if (isGenerating) handleStop();
    stopSpeech();
    setConversations([]);
    setActiveChatId(null);
    showToast('All conversations cleared.', 'success');
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const messages = activeChat?.messages || [];

  return (
    <div className={`app-layout ${isGenerating ? 'is-busy' : ''} ${imageMode ? 'is-imagine' : ''}`}>
      {showSplash && (
        <div className={`wednesday-splash ${splashHiding ? 'hide' : ''}`} aria-hidden="true">
          <div className="splash-ring-wrap">
            <div className="splash-ring" />
            <div className="splash-emblem">
              <img
                src="/logo.png"
                alt="Wednesday"
                style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
              />
            </div>
          </div>
          <div className="splash-wordmark">WEDNESDAY</div>
          <div className="splash-bar">
            <div className="splash-bar-fill" />
          </div>
        </div>
      )}

      {/* JARVIS Voice Assistant HUD Overlay */}
      <VoiceAssistantModal
        isOpen={voiceOpen}
        onClose={() => setVoiceOpen(false)}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Personalisation Modal */}
      {personalizeOpen && (
        <div
          onClick={() => setPersonalizeOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(0,0,0,0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              background: '#13131f',
              border: '1px solid rgba(168,85,247,0.35)',
              borderRadius: '18px',
              padding: '20px',
              color: '#fff',
            }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '17px' }}>✨ Personalise Wednesday</h3>
            <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#a1a1aa' }}>
              Jo bhi yahan likhoge (ya chat mein "hamesha / yaad rakhna" bolkar kahoge), Wednesday har nayi chat aur voice call mein waisi hi personality aur rules follow karegi.
            </p>
            <textarea
              rows={5}
              value={personalization}
              onChange={(e) => setPersonalization(e.target.value)}
              placeholder="Example: Mere saath ek close bestie ki tarah casual Hinglish mein baat karna, short aur witty replies dena..."
              style={{
                width: '100%',
                borderRadius: '12px',
                padding: '10px 12px',
                background: '#0b0b12',
                border: '1px solid rgba(255,255,255,0.12)',
                color: '#fff',
                fontSize: '13px',
                resize: 'vertical',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '14px' }}>
              <button
                type="button"
                onClick={() => {
                  setPersonalization('');
                  showToast('Personalisation cleared.', 'success');
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(239,68,68,0.4)',
                  background: 'transparent',
                  color: '#f87171',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setPersonalizeOpen(false);
                  showToast('Wednesday personality updated!', 'success');
                }}
                style={{
                  padding: '8px 18px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={conversations}
        activeChatId={activeChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onRenameChat={handleRenameChat}
        onDeleteChat={handleDeleteChat}
        onClearAll={handleClearAll}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="main-area">
        <ChatHeader
          title={activeChat?.title || 'New Chat'}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          theme={theme}
          onToggleTheme={toggleTheme}
          backendStatus={backendStatus}
        />

        <button
          type="button"
          onClick={() => setPersonalizeOpen(true)}
          title="Personalise Wednesday"
          style={{
            position: 'fixed',
            top: '56px',
            right: '16px',
            zIndex: 40,
            padding: '6px 12px',
            borderRadius: '999px',
            border: '1px solid rgba(168, 85, 247, 0.4)',
            background: 'rgba(24, 24, 36, 0.85)',
            color: '#e9d5ff',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            backdropFilter: 'blur(10px)',
          }}
        >
          ✨ Personalise{personalization ? ' • Active' : ''}
        </button>

        <div
          className="chat-scroll"
          ref={scrollContainerRef}
          onScroll={handleScroll}
        >
          <div className="chat-container">
            {messages.length === 0 ? (
              <WelcomeScreen onSelectPrompt={(prompt) => handleSendMessage(prompt)} />
            ) : (
              <MessageList
                messages={messages}
                isGenerating={isGenerating}
                streamingMessageId={streamingMessageId}
                onRegenerate={handleRegenerateOrRetry}
                onRetry={handleRegenerateOrRetry}
                theme={theme}
              />
            )}
          </div>
        </div>

        {showScrollBtn && (
          <button
            type="button"
            className="scroll-bottom-btn"
            onClick={() => scrollToBottom('smooth')}
            title="Scroll to bottom"
            aria-label="Scroll to bottom"
          >
            <ArrowDown size={17} />
          </button>
        )}

        <ChatInput
          value={inputValue}
          onChange={setInputValue}
          attachments={attachments}
          onAddAttachments={handleAddAttachments}
          onRemoveAttachment={handleRemoveAttachment}
          imageMode={imageMode}
          onToggleImageMode={() => setImageMode((prev) => !prev)}
          onSend={() => handleSendMessage()}
          onStop={handleStop}
          onOpenVoiceAssistant={() => {
            stopSpeech();
            setVoiceOpen(true);
          }}
          isGenerating={isGenerating}
          disabled={false}
          onError={(msg) => showToast(msg, 'error')}
        />
      </main>
    </div>
  );
}
