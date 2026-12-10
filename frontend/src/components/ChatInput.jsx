import { useEffect, useRef } from 'react';
import { ArrowUp, FileText, ImageIcon, Paperclip, Square, X } from 'lucide-react';

const MAX_FILE_SIZE_MB = 8;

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

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isGenerating && (value.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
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

  const canSend =
    (Boolean(value.trim()) || (!imageMode && attachments.length > 0)) &&
    !isGenerating &&
    !disabled;

  return (
    <section className="input-section">
      <div className="input-container">
        {imageMode && (
          <div className="image-mode-banner">
            <ImageIcon size={14} />
            <span>Image Generation Mode — describe what you want Wednesday to create</span>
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

        <div className="input-box">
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
            placeholder={
              imageMode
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
              <ArrowUp size={18} />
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
