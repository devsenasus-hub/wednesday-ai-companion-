import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Code2,
  FileText,
  HeartHandshake,
  ImageIcon,
  Languages,
  Paperclip,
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
  isGenerating,
  disabled,
  onError,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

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

  const canSend =
    (Boolean(value.trim()) || (!imageMode && attachments.length > 0)) &&
    !isGenerating &&
    !disabled;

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
        {/* Interactive Quick-Vibe Pills */}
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
            <button
              type="button"
              className={`vibe-chip imagine ${imageMode ? 'active' : ''}`}
              onClick={onToggleImageMode}
            >
              <Sparkles size={13} />
              <span>{imageMode ? 'Image Studio: ON' : 'Imagine Art'}</span>
            </button>
          </div>
        )}

        {imageMode && (
          <div className="image-mode-banner">
            <ImageIcon size={14} />
            <span>Image Generation Mode — describe what you want Wednesday to create</span>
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
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.md,.js,.jsx,.ts,.py,.json,.csv"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          <button
            type="button"
            className="input-tool-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isGenerating || imageMode}
            title={imageMode ? 'Disabled in Image Mode' : 'Attach image, PDF, or text file'}
            aria-label="Attach file"
          >
            <Paperclip size={18} />
          </button>

          <button
            type="button"
            className={`input-tool-btn ${imageMode ? 'active' : ''}`}
            onClick={onToggleImageMode}
            disabled={isGenerating}
            title={imageMode ? 'Switch back to chat mode' : 'Generate an image from text'}
            aria-label="Toggle image generation mode"
          >
            <ImageIcon size={18} />
          </button>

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
                  ? 'Describe an image to generate...'
                  : 'Message Wednesday (or type /imagine ...)'
            }
            aria-label="Message Wednesday"
            disabled={disabled}
          />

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
              onClick={onSend}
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
