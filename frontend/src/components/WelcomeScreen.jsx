import { Code2, ImageIcon, Lightbulb, PenLine } from 'lucide-react';

const SUGGESTED_PROMPTS = [
  {
    icon: Code2,
    title: 'Explain a concept',
    description: 'Break down async/await and the JavaScript event loop with clear examples.',
    prompt: 'Hey Wednesday! Can you explain how async/await and the JavaScript event loop work with a simple example?',
  },
  {
    icon: ImageIcon,
    title: 'Generate an image',
    description: 'Create a cozy neon-lit Tokyo coffee shop in anime style.',
    prompt: '/imagine A cozy neon-lit Tokyo coffee shop at night in warm rain, cinematic anime art style',
  },
  {
    icon: Lightbulb,
    title: 'Brainstorm ideas',
    description: 'Suggest 5 standout full-stack college projects for my portfolio.',
    prompt: 'Suggest 5 practical, impressive full-stack web development projects for a computer science college student.',
  },
  {
    icon: PenLine,
    title: 'Write something natural',
    description: 'Draft a polite, confident email to my professor about my project.',
    prompt: 'Help me write a concise, polite email to my professor asking for feedback on my final-year project proposal.',
  },
];

export default function WelcomeScreen({ onSelectPrompt }) {
  return (
    <div className="welcome-screen">
      <div className="welcome-logo" aria-hidden="true">
        <div className="welcome-logo">
  <img
    src="/logo.png"
    alt="Wednesday AI"
    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }}
  />
</div>
      </div>
      <h1 className="welcome-title">Hey, I&apos;m Wednesday</h1>
      <p className="welcome-subtitle">
        Ask me anything, attach files, or switch on image mode to create artwork.
      </p>

      <div className="prompt-grid">
        {SUGGESTED_PROMPTS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.title}
              type="button"
              className="prompt-card"
              onClick={() => onSelectPrompt(item.prompt)}
            >
              <div className="prompt-card-header">
                <Icon size={16} className="prompt-card-icon" />
                <span>{item.title}</span>
              </div>
              <p className="prompt-card-desc">{item.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
