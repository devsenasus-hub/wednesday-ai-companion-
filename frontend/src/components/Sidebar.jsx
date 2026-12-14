import { useRef, useState } from 'react';
import {
  Check,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';

export default function Sidebar({
  isOpen,
  onClose,
  conversations,
  activeChatId,
  onSelectChat,
  onNewChat,
  onRenameChat,
  onDeleteChat,
  onClearAll,
  theme,
  onToggleTheme,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Touch swipe-to-close support for Android/Mobile
  const touchStartX = useRef(null);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    if (deltaX < -65 && window.innerWidth <= 768) {
      onClose();
    }
    touchStartX.current = null;
  };

  const filteredConversations = conversations.filter((chat) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const titleMatch = (chat.title || '').toLowerCase().includes(q);
    const contentMatch = chat.messages?.some((m) =>
      m.content?.toLowerCase().includes(q)
    );
    return titleMatch || contentMatch;
  });

  const startRename = (e, chat) => {
    e.stopPropagation();
    setEditingId(chat.id);
    setEditingTitle(chat.title || '');
  };

  const submitRename = (e, id) => {
    e?.preventDefault();
    e?.stopPropagation();
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameChat(id, trimmed);
    }
    setEditingId(null);
  };

  const handleRenameKeyDown = (e, id) => {
    if (e.key === 'Escape') {
      setEditingId(null);
    } else if (e.key === 'Enter') {
      submitRename(e, id);
    }
  };

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} aria-hidden="true" />}

      <aside
        className={`sidebar ${isOpen ? '' : 'collapsed'}`}
        aria-label="Chat history"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="sidebar-top">
          <div className="brand-row">
            <div className="brand-logo">
              <div className="brand-icon" aria-hidden="true">
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M3.5 6.5L7.8 18L12 9.5L16.2 18L20.5 6.5"
                    stroke="url(#wednesdaySilver)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <defs>
                    <linearGradient id="wednesdaySilver" x1="3.5" y1="6.5" x2="20.5" y2="18" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#FFFFFF" />
                      <stop offset="0.55" stopColor="#E9D5FF" />
                      <stop offset="1" stopColor="#CBD5E1" />
                    </linearGradient>
                  </defs>
                </svg>
              </div>
              <div className="brand-text">
                <span className="brand-name">WEDNESDAY</span>
                <span className="brand-badge">AI</span>
              </div>
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose size={18} />
            </button>
          </div>

          <button type="button" className="new-chat-btn" onClick={onNewChat}>
            <Plus size={17} strokeWidth={2.4} />
            <span>New Chat</span>
          </button>

          <div className="search-box">
            <Search size={14} className="search-icon" />
            <input
              type="text"
              className="search-input"
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search conversations"
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="sidebar-section-label">
          <span>Recent Threads</span>
          {conversations.length > 0 && (
            <span className="thread-count-pill">{conversations.length}</span>
          )}
        </div>

        <div className="sidebar-list">
          {filteredConversations.length === 0 ? (
            <div className="sidebar-empty">
              {searchQuery
                ? 'No matching conversations found.'
                : 'No saved chats yet. Say hi to Wednesday!'}
            </div>
          ) : (
            filteredConversations.map((chat, index) => {
              const isActive = chat.id === activeChatId;
              const isEditing = editingId === chat.id;

              return (
                <div
                  key={chat.id}
                  style={{ '--stagger': `${Math.min(index * 28, 220)}ms` }}
                  className={`chat-item ${isActive ? 'active' : ''}`}
                  onClick={() => !isEditing && onSelectChat(chat.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isEditing) onSelectChat(chat.id);
                  }}
                >
                  <MessageSquare size={15} className="chat-item-icon" />

                  {isEditing ? (
                    <form
                      className="rename-form"
                      onSubmit={(e) => submitRename(e, chat.id)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        className="rename-input"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => handleRenameKeyDown(e, chat.id)}
                        autoFocus
                        maxLength={80}
                      />
                      <button
                        type="submit"
                        className="chat-action-btn"
                        aria-label="Save name"
                      >
                        <Check size={14} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="chat-item-title" title={chat.title}>
                        {chat.title || 'New Chat'}
                      </span>

                      <div className="chat-item-actions">
                        <button
                          type="button"
                          className="chat-action-btn"
                          onClick={(e) => startRename(e, chat)}
                          title="Rename chat"
                          aria-label="Rename chat"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="chat-action-btn delete"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteChat(chat.id);
                          }}
                          title="Delete chat"
                          aria-label="Delete chat"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="sidebar-footer">
          <button type="button" className="footer-btn" onClick={onToggleTheme}>
            <span className="footer-btn-left">
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
            </span>
          </button>

          {conversations.length > 0 &&
            (confirmClear ? (
              <div className="confirm-clear-box">
                <span>Clear all saved chats?</span>
                <div className="confirm-clear-actions">
                  <button
                    type="button"
                    className="confirm-btn yes"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                  >
                    Clear All
                  </button>
                  <button
                    type="button"
                    className="confirm-btn no"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="footer-btn danger"
                onClick={() => setConfirmClear(true)}
              >
                <span className="footer-btn-left">
                  <Trash2 size={15} />
                  <span>Clear All Chats</span>
                </span>
              </button>
            ))}
        </div>
      </aside>
    </>
  );
                }
