import React, { useState, useEffect } from 'react';

export function SplashScreen({ onFinish }: { onFinish?: () => void }) {
  const [phase, setPhase] = useState<'locked' | 'spin' | 'unlock' | 'exit'>('locked');

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('spin'), 60);
    const t2 = setTimeout(() => setPhase('unlock'), 800);
    const t3 = setTimeout(() => setPhase('exit'), 2000);
    const t4 = setTimeout(() => onFinish?.(), 2500);
    return () => [t1, t2, t3, t4].forEach(clearTimeout);
  }, [onFinish]);

  const spinning = phase !== 'locked';
  const unlocked = phase === 'unlock' || phase === 'exit';

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#171a21] transition-opacity duration-500 ease-out select-none ${
        phase === 'exit' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative w-36 h-36 flex items-center justify-center">
        {/* Soft Sky-Blue Radial Glow Pulse */}
        <div
          className={`absolute inset-2 rounded-full bg-[#38bdf8] blur-2xl transition-all duration-500 pointer-events-none ${
            unlocked ? 'opacity-40 scale-125' : 'opacity-10 scale-75'
          }`}
        />
        <svg viewBox="0 0 200 220" className="w-full h-full overflow-visible drop-shadow-[0_6px_20px_rgba(26,159,255,0.35)]">
          <defs>
            <linearGradient id="samBlue" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#66c0f4" />
              <stop offset="55%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#1a9fff" />
            </linearGradient>
          </defs>
          {/* Shackle */}
          <g
            style={{
              transformOrigin: '72px 78px',
              transform: unlocked
                ? 'translate(4px, -16px) rotate(22deg)'
                : 'translate(0px, 14px) rotate(0deg)',
              transition: 'transform 520ms cubic-bezier(0.34, 1.56, 0.64, 1)',
            }}
          >
            <path
              d="M 68 85 L 68 55 C 68 28, 132 28, 132 55 L 132 76 L 122 81 L 122 88 L 146 88 L 146 55 C 146 10, 54 10, 54 55 L 54 85 Z"
              fill="url(#samBlue)"
              stroke="#0f2942"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          </g>
          {/* Padlock Body */}
          <circle cx="100" cy="132" r="62" fill="#131c27" stroke="url(#samBlue)" strokeWidth="10" />
          <circle cx="100" cy="132" r="56" fill="none" stroke="#0f2942" strokeWidth="2.5" />
          {/* Gear Ring */}
          <g
            style={{
              transformOrigin: '100px 132px',
              transform: spinning ? 'rotate(135deg)' : 'rotate(0deg)',
              transition: 'transform 800ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <circle cx="100" cy="132" r="38" fill="none" stroke="url(#samBlue)" strokeWidth="8" strokeDasharray="16 12" />
            <circle cx="100" cy="132" r="33" fill="none" stroke="url(#samBlue)" strokeWidth="3" />
          </g>
          {/* Steam Piston */}
          <g
            style={{
              transformOrigin: '119px 115px',
              transform: spinning ? 'rotate(0deg)' : 'rotate(-14deg)',
              transition: 'transform 750ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <circle cx="119" cy="115" r="17" fill="url(#samBlue)" stroke="#0f2942" strokeWidth="3" />
            <circle cx="119" cy="115" r="9.5" fill="#131c27" stroke="url(#samBlue)" strokeWidth="3" />
            <polygon points="107,104 128,125 92,155 77,140" fill="url(#samBlue)" stroke="#0f2942" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="84" cy="147" r="12.5" fill="url(#samBlue)" stroke="#0f2942" strokeWidth="3" />
            <polygon points="40,127 86,143 81,153 40,141" fill="url(#samBlue)" stroke="#0f2942" strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="84" cy="147" r="5.5" fill="#131c27" />
          </g>
        </svg>
      </div>
    </div>
  );
}
