import MessageBubble from './MessageBubble';

export default function MessageList({
  messages,
  isGenerating,
  streamingMessageId,
  onRegenerate,
  onRetry,
  theme,
}) {
  // Find the last assistant message index to enable Regenerate cleanly
  const lastAssistantIndex = messages.reduce(
    (acc, msg, idx) => (msg.role === 'assistant' ? idx : acc),
    -1
  );

  return (
    <>
      {messages.map((msg, index) => {
        const isStreaming = isGenerating && msg.id === streamingMessageId;
        const canRegenerate = !isGenerating && index === lastAssistantIndex;

        return (
          <MessageBubble
            key={msg.id}
            message={msg}
            isStreaming={isStreaming}
            canRegenerate={canRegenerate}
            onRegenerate={onRegenerate}
            onRetry={onRetry}
            theme={theme}
          />
        );
      })}
    </>
  );
}
