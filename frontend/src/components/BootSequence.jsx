import { useEffect, useState } from 'react';

const BOOT_LOGS = [
  'INITIALIZING NEURAL CORE v4.2...',
  'SYNCING PERSONA & HINGLISH MATRIX...',
  'MOUNTING VISION & FLUX IMAGE ENGINE...',
  'WEDNESDAY ONLINE // READY',
];

export default function BootSequence({ onComplete }) {
  const [step, setStep] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setStep(1), 420);
    const t2 = setTimeout(() => setStep(2), 880);
    const t3 = setTimeout(() => setStep(3), 1350);
    const t4 = setTimeout(() => setExiting(true), 1850);
    const t5 = setTimeout(() => onComplete?.(), 2300);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(t5);
    };
  }, [onComplete]);

  const handleSkip = () => {
    setExiting(true);
    setTimeout(() => onComplete?.(), 320);
  };

  return (
    <div className={`boot-overlay ${exiting ? 'boot-exit' : ''}`} role="status" aria-live="polite">
      <div className="boot-scanlines" aria-hidden="true" />
      <div className="boot-hud-frame" aria-hidden="true">
        <span className="hud-bracket tl" />
        <span className="hud-bracket tr" />
        <span className="hud-bracket bl" />
        <span className="hud-bracket br" />
      </div>

      <div className="boot-center">
        {/* Multi-ring Gyroscope Reactor */}
        <div className="boot-reactor">
          <div className="reactor-ring ring-outer" />
          <div className="reactor-ring ring-mid" />
          <div className="reactor-ring ring-inner" />
          <div className="reactor-core">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
              <path
                d="M3.5 6.5L7.8 18L12 9.5L16.2 18L20.5 6.5"
                stroke="url(#bootSilverGrad)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="bootSilverGrad" x1="3.5" y1="6.5" x2="20.5" y2="18" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#FFFFFF" />
                  <stop offset="0.5" stopColor="#E9D5FF" />
                  <stop offset="1" stopColor="#94A3B8" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>

        <div className="boot-title-glitch" data-text="WEDNESDAY">
          WEDNESDAY
        </div>
        <div className="boot-subtitle">NEURAL INTERFACE // CYBER-CORE</div>

        {/* Progress Telemetry Bar */}
        <div className="boot-progress-wrap">
          <div
            className="boot-progress-fill"
            style={{ width: `${((step + 1) / BOOT_LOGS.length) * 100}%` }}
          />
        </div>

        <div className="boot-telemetry-line">
          <span className="telemetry-dot" />
          <span>{BOOT_LOGS[step]}</span>
        </div>
      </div>

      <button type="button" className="boot-skip-btn" onClick={handleSkip}>
        SKIP &gt;&gt;
      </button>
    </div>
  );
} 
