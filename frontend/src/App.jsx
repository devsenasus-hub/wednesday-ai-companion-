import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown } from 'lucide-react';
import BootSequence from './components/BootSequence';
import Sidebar from './components/Sidebar';
import ChatHeader from './components/ChatHeader';
import WelcomeScreen from './components/WelcomeScreen';
import MessageList from './components/MessageList';
import ChatInput from './components/ChatInput';
import Toast from './components/Toast';
import { checkBackendHealth, generateImage, streamChat } from './services/api';
import { stopSpeech } from './utils/speech';
import {
  generateId,
  generateTitleFromPrompt,
  loadActiveChatId,
  loadConversations,
  loadTheme,
  saveActiveChatId,
  saveConversations,
  saveTheme,
} from './utils/storage';

export default function App() {
  const [bootDone, setBootDone] = useState(false);
  const [conversations, setConversations] = useState(() => loadConversations());
  const [activeChatId, setActiveChatId] = useState(() => {
    const savedId = loadActiveChatId();
    const savedChats = loadConversations();
    if (savedId && savedChats.some((c) => c.id === savedId)) {
      return savedId;
    }
    return savedChats.length > 0 ? savedChats[0].id : null;
  });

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
  const [isTyping, setIsTyping] = useState(false);
  const [launchFlare, setLaunchFlare] = useState(false);
  const [ripples, setRipples] = useState([]);

  const abortControllerRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const userScrolledUpRef = useRef(false);
  const typingTimeoutRef = useRef(null);

  const activeChat = useMemo(
    () => conversations.find((c) => c.id === activeChatId) || null,
    [conversations, activeChatId]
  );

  const wednesdayState = useMemo(() => {
    if (isGenerating && imageMode) return 'state-imagine';
    if (isGenerating) return 'state-generating';
    if (imageMode) return 'state-imagine-ready';
    if (isTyping) return 'state-typing';
    return 'state-idle';
  }, [isGenerating, imageMode, isTyping]);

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
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  // Interactive Touch/Click Holographic Ripple
  const handlePointerRipple = useCallback((e) => {
    const x = e.clientX;
    const y = e.clientY;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    const id = `${Date.now()}_${Math.random()}`;
    setRipples((prev) => [...prev.slice(-4), { id, x, y }]);
    setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 650);
  }, []);

  const handleInputChange = useCallback((val) => {
    setInputValue(val);
    setIsTyping(true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
    }, 900);
  }, []);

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
    async (chatId, promptText, assistantMsgId) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsGenerating(true);
      setStreamingMessageId(assistantMsgId);
      userScrolledUpRef.current = false;

      try {
        const result = await generateImage(promptText, controller.signal);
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
    async (chatId, historyForApi, assistantMsgId) => {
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
    [showToast]
  );

  const handleSendMessage = useCallback(
    async (overrideText) => {
      const rawText = (typeof overrideText === 'string' ? overrideText : inputValue).trim();
      const currentAttachments = typeof overrideText === 'string' ? [] : attachments;
      const isImagineCommand = rawText.toLowerCase().startsWith('/imagine ');
      const wantsImage = imageMode || isImagineCommand;
      const cleanPrompt = isImagineCommand ? rawText.slice(9).trim() : rawText;

      if ((!cleanPrompt && currentAttachments.length === 0) || isGenerating) return;
      if (wantsImage && !cleanPrompt) {
        showToast('Please describe the image you want Wednesday to create.', 'error');
        return;
      }

      // Trigger quantum launch flare animation
      setLaunchFlare(true);
      setTimeout(() => setLaunchFlare(false), 550);

      setIsTyping(false);
      if (typeof overrideText !== 'string') {
        setInputValue('');
        setAttachments([]);
      }
      if (imageMode) setImageMode(false);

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
        const currentChat = conversations.find((c) => c.id === targetChatId);
        const validPriorMessages = (currentChat?.messages || []).filter(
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
        await runImageGeneration(targetChatId, cleanPrompt, assistantMsgId);
      } else {
        await runStreamForChat(targetChatId, historyForApi, assistantMsgId);
      }
    },
    [
      activeChatId,
      attachments,
      conversations,
      imageMode,
      inputValue,
      isGenerating,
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
      const historyBeforeAssistant = activeChat.messages
        .slice(0, msgIndex)
        .filter((m) => !m.error && (m.content?.trim() || m.attachments?.length > 0));

      const lastUserMsg = historyBeforeAssistant[historyBeforeAssistant.length - 1];
      if (!lastUserMsg || lastUserMsg.role !== 'user') {
        showToast('No preceding user prompt found to retry.', 'error');
        return;
      }

      const freshAssistantId = generateId();
      const freshPlaceholder = {
        id: freshAssistantId,
        role: 'assistant',
        content: '',
        isImageRequest: Boolean(targetAssistantMsg.isImageRequest),
        createdAt: Date.now(),
      };

      setConversations((prev) =>
        prev.map((chat) => {
          if (chat.id !== activeChat.id) return chat;
          return {
            ...chat,
            updatedAt: Date.now(),
            messages: [...chat.messages.slice(0, msgIndex), freshPlaceholder],
          };
        })
      );

      if (targetAssistantMsg.isImageRequest) {
        const prompt = lastUserMsg.content.replace(/^🎨\s*/, '').trim();
        await runImageGeneration(activeChat.id, prompt, freshAssistantId);
      } else {
        await runStreamForChat(activeChat.id, historyBeforeAssistant, freshAssistantId);
      }
    },
    [activeChat, isGenerating, runImageGeneration, runStreamForChat, showToast]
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
    <div
      className={`app-layout ${wednesdayState} ${launchFlare ? 'launch-flare' : ''}`}
      onPointerDown={handlePointerRipple}
    >
      {/* Hi-Tech Boot Sequence on Open */}
      {!bootDone && <BootSequence onComplete={() => setBootDone(true)} />}

      {/* Interactive Pointer Ripples */}
      <div className="ripple-layer" aria-hidden="true">
        {ripples.map((r) => (
          <span
            key={r.id}
            className="touch-ripple"
            style={{ left: r.x, top: r.y }}
          />
        ))}
      </div>

      {/* Living Ambient Aura & Cyber HUD Brackets */}
      <div className="ambient-backdrop" aria-hidden="true">
        <div className="ambient-orb orb-primary" />
        <div className="ambient-orb orb-silver" />
        <div className="ambient-grid" />
        <div className="hud-corner-overlay">
          <span className="hud-corner c-tl" />
          <span className="hud-corner c-tr" />
          <span className="hud-corner c-bl" />
          <span className="hud-corner c-br" />
        </div>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />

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
          wednesdayState={wednesdayState}
        />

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
          onChange={handleInputChange}
          attachments={attachments}
          onAddAttachments={handleAddAttachments}
          onRemoveAttachment={handleRemoveAttachment}
          imageMode={imageMode}
          onToggleImageMode={() => setImageMode((prev) => !prev)}
          onSend={() => handleSendMessage()}
          onStop={handleStop}
          isGenerating={isGenerating}
          disabled={false}
          onError={(msg) => showToast(msg, 'error')}
        />
      </main>
    </div>
  );
} 
