import { useRef, useState } from 'react';
import { Code2, ImageIcon, Lightbulb, PenLine, Zap } from 'lucide-react';

const SUGGESTED_PROMPTS = [
  {
    icon: Code2,
    tag: 'CODE.SYS',
    title: 'Explain a concept',
    description: 'Break down async/await and the JavaScript event loop with clear examples.',
    prompt: 'Hey Wednesday! Can you explain how async/await and the JavaScript event loop work with a simple example?',
  },
  {
    icon: ImageIcon,
    tag: 'FLUX.GEN',
    title: 'Generate an image',
    description: 'Create a cozy neon-lit Tokyo coffee shop in anime style.',
    prompt: '/imagine A cozy neon-lit Tokyo coffee shop at night in warm rain, cinematic anime art style',
  },
  {
    icon: Lightbulb,
    tag: 'IDEA.LAB',
    title: 'Brainstorm ideas',
    description: 'Suggest 5 standout full-stack college projects for my portfolio.',
    prompt: 'Suggest 5 practical, impressive full-stack web development projects for a computer science college student.',
  },
  {
    icon: PenLine,
    tag: 'COMM.AI',
    title: 'Write something natural',
    description: 'Draft a polite, confident email to my professor about my project.',
    prompt: 'Help me write a concise, polite email to my professor asking for feedback on my final-year project proposal.',
  },
];

export default function WelcomeScreen({ onSelectPrompt }) {
  const coreRef = useRef(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [pulseWave, setPulseWave] = useState(0);
  const [launchingTitle, setLaunchingTitle] = useState(null);

  const handlePointerMove = (e) => {
    const el = coreRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const relX = (clientX - rect.left) / rect.width - 0.5;
    const relY = (clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -relY * 26, y: relX * 26 });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  const triggerCorePulse = () => {
    setPulseWave((prev) => prev + 1);
  };

  const handleCardLaunch = (item) => {
    setLaunchingTitle(item.title);
    setTimeout(() => {
      onSelectPrompt(item.prompt);
    }, 180);
  };

  return (
    <div className="welcome-screen">
      {/* Interactive 3D Gyroscope Core */}
      <div
        ref={coreRef}
        className="holo-core-stage"
        onMouseMove={handlePointerMove}
        onMouseLeave={resetTilt}
        onTouchMove={handlePointerMove}
        onTouchEnd={resetTilt}
        onClick={triggerCorePulse}
        role="button"
        tabIndex={0}
        aria-label="Interactive Wednesday Core — tap to pulse"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') triggerCorePulse();
        }}
      >
        {pulseWave > 0 && <span key={pulseWave} className="core-shockwave" />}
        <div
          className="holo-gyroscope"
          style={{
            transform: `perspective(600px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          }}
        >
          <div className="gyro-ring outer" />
          <div className="gyro-ring middle" />
          <div className="gyro-ring inner" />
          <div className="gyro-nucleus">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
              <path
                d="M3.5 6.5L7.8 18L12 9.5L16.2 18L20.5 6.5"
                stroke="url(#coreSilver)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="coreSilver" x1="3.5" y1="6.5" x2="20.5" y2="18" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#FFFFFF" />
                  <stop offset="0.5" stopColor="#E9D5FF" />
                  <stop offset="1" stopColor="#CBD5E1" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>
        <span className="core-tap-hint">TAP CORE TO PULSE</span>
      </div>

      <div className="welcome-badge-row">
        <Zap size={12} />
        <span>NEURAL MATRIX ACTIVE</span>
      </div>

      <h1 className="welcome-title">Hey, I&apos;m Wednesday</h1>
      <p className="welcome-subtitle">
        Your personal companion for coding, creative writing, analyzing files, and generating images. Ask me anything or attach a file below.
      </p>

      <div className="prompt-grid">
        {SUGGESTED_PROMPTS.map((item) => {
          const Icon = item.icon;
          const isLaunching = launchingTitle === item.title;
          return (
            <button
              key={item.title}
              type="button"
              className={`prompt-card ${isLaunching ? 'launching' : ''}`}
              onClick={() => handleCardLaunch(item)}
            >
              <span className="card-corner-tick" aria-hidden="true" />
              <div className="prompt-card-top">
                <div className="prompt-card-header">
                  <Icon size={16} className="prompt-card-icon" />
                  <span>{item.title}</span>
                </div>
                <span className="prompt-card-tag">{item.tag}</span>
              </div>
              <p className="prompt-card-desc">{item.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
