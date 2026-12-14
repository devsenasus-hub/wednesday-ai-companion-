import { Menu, Moon, PanelLeft, Sun } from 'lucide-react';

export default function ChatHeader({
  title,
  sidebarOpen,
  onToggleSidebar,
  theme,
  onToggleTheme,
  backendStatus,
  wednesdayState = 'state-idle',
}) {
  const stateLabel =
    wednesdayState === 'state-imagine'
      ? 'RENDERING ART'
      : wednesdayState === 'state-generating'
        ? 'SYNTHESIZING'
        : wednesdayState === 'state-typing'
          ? 'LISTENING'
          : backendStatus.online
            ? backendStatus.model || 'ONLINE'
            : 'OFFLINE';

  return (
    <header className="chat-header">
      <div className="header-left">
        {!sidebarOpen && (
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSidebar}
            title="Open sidebar"
            aria-label="Open sidebar"
          >
            <PanelLeft size={19} />
          </button>
        )}
        <button
          type="button"
          className="icon-btn mobile-only-btn"
          onClick={onToggleSidebar}
          title="Toggle menu"
          aria-label="Toggle menu"
          style={{ display: sidebarOpen ? 'none' : undefined }}
        >
          <Menu size={19} style={{ display: 'none' }} />
        </button>

        {/* Live Neural Equalizer */}
        <div className={`neural-eq ${wednesdayState}`} aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>

        <span className="header-title">{title || 'New Chat'}</span>
      </div>

      <div className="header-right">
        <div
          className={`status-pill ${wednesdayState}`}
          title={
            backendStatus.online
              ? `Connected (${backendStatus.model || 'Gemini'})`
              : 'Backend offline'
          }
        >
          <span className={`status-dot ${backendStatus.online ? '' : 'offline'}`} />
          <span className="status-code-text">{stateLabel}</span>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}
