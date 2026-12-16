import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Code2,
  FileText,
  HeartHandshake,
  ImageIcon,
  Languages,
  Paperclip,
  Plus,
  Sparkles,
  Square,
  X,
} from 'lucide-react';

const MAX_FILE_SIZE_MB = 8;

const QUICK_VIBES = [
  {
    id: 'bestie',
    label: 'Bestie Vibe',
    icon: HeartHandshake,
    prefix: 'Act like my supportive bestie and reply warmly: ',
  },
  {
    id: 'hinglish',
    label: 'Hinglish',
    icon: Languages,
    prefix: 'Reply in natural, casual Hinglish: ',
  },
  {
    id: 'code',
    label: 'Code Pro',
    icon: Code2,
    prefix: 'Give me clean, production-ready code for: ',
  },
];

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        id: `${file.name}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || 'text/plain',
        data: base64,
        previewUrl: file.type.startsWith('image/') ? result : null,
      });
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export default function ChatInput({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  imageMode,
  onToggleImageMode,
  onSend,
  onStop,
  onOpenVoiceAssistant,
  isGenerating,
  disabled,
  onError,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const menuWrapRef = useRef(null);

  const [isDragging, setIsDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    return () => document.removeEventListener('pointerdown', handleOutsideClick);
  }, [menuOpen]);

  const processFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const validFiles = [];
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        onError?.(`"${file.name}" is larger than ${MAX_FILE_SIZE_MB}MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    try {
      const parsed = await Promise.all(validFiles.map(readFileAsBase64));
      onAddAttachments(parsed);
    } catch (err) {
      onError?.(err.message || 'Could not read selected file.');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && (value.trim() || attachments.length > 0)) {
        setMenuOpen(false);
        onSend();
      }
    }
  };

  const handleFileChange = async (e) => {
    const files = e.target.files;
    await processFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (isGenerating || imageMode) return;
    if (e.dataTransfer?.files?.length) {
      await processFiles(e.dataTransfer.files);
    }
  };

  const handlePaste = async (e) => {
    if (isGenerating || imageMode) return;
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);

    if (imageFiles.length > 0) {
      e.preventDefault();
      await processFiles(imageFiles);
    }
  };

  const applyVibePrefix = (prefix) => {
    if (imageMode) onToggleImageMode();
    const current = value.trim();
    const nextVal = current.startsWith(prefix.trim()) ? current : `${prefix}${current}`;
    onChange(nextVal);
    textareaRef.current?.focus();
  };

  const hasTextOrFiles = Boolean(value.trim()) || (!imageMode && attachments.length > 0);
  const canSend = hasTextOrFiles && !isGenerating && !disabled;

  return (
    <section
      className="input-section"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isGenerating && !imageMode) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <div className="input-container">
        {!isGenerating && (
          <div className="quick-vibe-bar" role="toolbar" aria-label="Quick styles">
            {QUICK_VIBES.map((vibe) => {
              const Icon = vibe.icon;
              return (
                <button
                  key={vibe.id}
                  type="button"
                  className="vibe-chip"
                  onClick={() => applyVibePrefix(vibe.prefix)}
                >
                  <Icon size={13} />
                  <span>{vibe.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {imageMode && (
          <div className="image-mode-banner">
            <Sparkles size={14} />
            <span>Create Image Mode — describe what you want Wednesday to generate</span>
            <button
              type="button"
              className="banner-close-btn"
              onClick={onToggleImageMode}
              aria-label="Exit image mode"
            >
              <X size={13} />
            </button>
          </div>
        )}

        {attachments.length > 0 && !imageMode && (
          <div className="attachment-preview-bar">
            {attachments.map((file) => (
              <div key={file.id} className="attachment-chip">
                {file.previewUrl ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="attachment-thumb"
                  />
                ) : (
                  <FileText size={16} />
                )}
                <span className="attachment-name" title={file.name}>
                  {file.name}
                </span>
                <button
                  type="button"
                  className="attachment-remove"
                  onClick={() => onRemoveAttachment(file.id)}
                  aria-label={`Remove ${file.name}`}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className={`input-box ${isDragging ? 'dragging' : ''}`}>
          <input
            ref={imageInputRef}
            type="file"
            multiple
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.md,.js,.jsx,.ts,.py,.json,.csv"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          <div className="plus-menu-wrapper" ref={menuWrapRef}>
            {menuOpen && (
              <div className="plus-popover-menu" role="menu">
                <button
                  type="button"
                  className="plus-menu-item"
                  role="menuitem"
                  disabled={imageMode}
                  onClick={() => {
                    setMenuOpen(false);
                    imageInputRef.current?.click();
                  }}
                >
                  <span className="plus-menu-icon">
                    <ImageIcon size={16} />
                  </span>
                  <div className="plus-menu-text">
                    <span className="plus-menu-title">Photos</span>
                    <span className="plus-menu-sub">Upload from gallery</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="plus-menu-item"
                  role="menuitem"
                  disabled={imageMode}
                  onClick={() => {
                    setMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                >
                  <span className="plus-menu-icon">
                    <Paperclip size={16} />
                  </span>
                  <div className="plus-menu-text">
                    <span className="plus-menu-title">Files</span>
                    <span className="plus-menu-sub">PDF, code, or docs</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`plus-menu-item ${imageMode ? 'active' : ''}`}
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleImageMode();
                    textareaRef.current?.focus();
                  }}
                >
                  <span className="plus-menu-icon accent">
                    <Sparkles size={16} />
                  </span>
                  <div className="plus-menu-text">
                    <span className="plus-menu-title">
                      {imageMode ? 'Exit Image Mode' : 'Create Image'}
                    </span>
                    <span className="plus-menu-sub">Generate AI artwork</span>
                  </div>
                </button>
              </div>
            )}

            <button
              type="button"
              className={`plus-trigger-btn ${menuOpen ? 'open' : ''} ${imageMode ? 'image-active' : ''}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              disabled={isGenerating}
              title="Add attachments or tools"
              aria-label="Add attachments or tools"
              aria-expanded={menuOpen}
            >
              <Plus size={20} strokeWidth={2.2} />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            className="chat-textarea"
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={
              isDragging
                ? 'Drop files here to attach...'
                : imageMode
                  ? 'Describe the image to create...'
                  : 'Ask Wednesday'
            }
            aria-label="Ask Wednesday"
            disabled={disabled}
          />

          {/* JARVIS Voice Assistant Trigger Button */}
          {!isGenerating && (
            <button
              type="button"
              className="assistant-trigger-btn"
              onClick={() => {
                setMenuOpen(false);
                onOpenVoiceAssistant?.();
              }}
              title="Open Wednesday Voice Assistant"
              aria-label="Open Wednesday Voice Assistant"
            >
              <AudioLines size={16} />
              <span>Assistant</span>
            </button>
          )}

          {isGenerating ? (
            <button
              type="button"
              className="stop-btn"
              onClick={onStop}
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              className="send-btn"
              onClick={() => {
                setMenuOpen(false);
                onSend();
              }}
              disabled={!canSend}
              title={imageMode ? 'Generate image' : 'Send message'}
              aria-label="Send message"
            >
              <ArrowUp size={18} strokeWidth={2.4} />
            </button>
          )}
        </div>

        <p className="input-hint">
          Press <strong>Enter</strong> to send, <strong>Shift + Enter</strong> for a new line.
        </p>
      </div>
    </section>
  );
                  }
