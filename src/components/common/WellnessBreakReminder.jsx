import React, { useState, useEffect, useRef } from 'react';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000; // 2 continuous active hours (7,200,000 ms)

export default function WellnessBreakReminder() {
  const [isRunning, setIsRunning] = useState(false);
  const [waterCount, setWaterCount] = useState(() => {
    try {
      return parseInt(localStorage.getItem('abc_wellness_water_count') || '0', 10);
    } catch {
      return 0;
    }
  });

  const lastActivityTimeRef = useRef(Date.now());
  const continuousActiveTimeRef = useRef(0);
  const checkIntervalRef = useRef(null);

  // Trigger the running avatar animation across the bottom
  const triggerRunner = () => {
    setIsRunning(false);
    // Use requestAnimationFrame to reset animation cleanly
    requestAnimationFrame(() => {
      setIsRunning(true);
      // Run duration is 11s, then hide
      setTimeout(() => {
        setIsRunning(false);
      }, 11200);
    });
  };

  useEffect(() => {
    const handleUserInteraction = () => {
      lastActivityTimeRef.current = Date.now();
    };

    window.addEventListener('mousemove', handleUserInteraction);
    window.addEventListener('keydown', handleUserInteraction);
    window.addEventListener('click', handleUserInteraction);
    window.addEventListener('scroll', handleUserInteraction);

    // Custom event to preview or test immediately from UI
    const handlePreview = () => {
      triggerRunner();
    };
    window.addEventListener('trigger_wellness_break_preview', handlePreview);

    // Activity check every 5 seconds
    checkIntervalRef.current = setInterval(() => {
      const now = Date.now();
      const timeSinceLastInteraction = now - lastActivityTimeRef.current;

      // User has been active in the last 60 seconds -> count towards continuous work
      if (timeSinceLastInteraction < 60 * 1000) {
        continuousActiveTimeRef.current += 5 * 1000;
        if (continuousActiveTimeRef.current >= TWO_HOURS_MS) {
          triggerRunner();
          continuousActiveTimeRef.current = 0; // reset for next 2-hour cycle
        }
      } else {
        // Paused/idle for more than 60s, reset continuous count
        continuousActiveTimeRef.current = 0;
      }
    }, 5000);

    return () => {
      window.removeEventListener('mousemove', handleUserInteraction);
      window.removeEventListener('keydown', handleUserInteraction);
      window.removeEventListener('click', handleUserInteraction);
      window.removeEventListener('scroll', handleUserInteraction);
      window.removeEventListener('trigger_wellness_break_preview', handlePreview);
      if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
    };
  }, []);

  const handleDrinkWater = (e) => {
    e.stopPropagation();
    const updated = waterCount + 1;
    setWaterCount(updated);
    try {
      localStorage.setItem('abc_wellness_water_count', String(updated));
    } catch { }
  };

  if (!isRunning) return null;

  return (
    <div className="fixed top-1/2 -translate-y-1/2 left-0 w-full overflow-hidden pointer-events-none z-[9999] select-none">
      <div className="animate-run-across flex items-center gap-4 py-2">
        {/* Animated Avatar Mascot Character */}
        <div className="relative w-20 h-20 filter drop-shadow-2xl shrink-0">
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {/* Sparkles / Water Droplets */}
            <circle cx="78" cy="22" r="3" fill="#38bdf8" className="animate-ping" />
            <circle cx="86" cy="32" r="2.5" fill="#38bdf8" />
            <circle cx="20" cy="30" r="2" fill="#60a5fa" />

            {/* Left Running Leg */}
            <path
              d="M48 65 L26 82 L16 78"
              stroke="#047857"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              className="animate-pulse"
            />

            {/* Right Running Leg */}
            <path
              d="M52 65 L72 80 L84 74"
              stroke="#047857"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />

            {/* Torso */}
            <rect x="36" y="38" width="28" height="30" rx="8" fill="#10b981" />
            {/* Running Belt / Band */}
            <rect x="36" y="52" width="28" height="4" fill="#064e3b" />
            <circle cx="50" cy="54" r="2.5" fill="#fbbf24" />

            {/* Back Arm */}
            <path
              d="M38 46 L20 54 L24 66"
              stroke="#059669"
              strokeWidth="5.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Front Arm with Water Bottle */}
            <path
              d="M62 46 L76 50 L72 62"
              stroke="#10b981"
              strokeWidth="5.5"
              strokeLinecap="round"
              fill="none"
            />
            {/* Water Bottle Body */}
            <rect x="72" y="42" width="10" height="20" rx="3.5" fill="#38bdf8" stroke="#0284c7" strokeWidth="1" />
            {/* Bottle Cap */}
            <rect x="74.5" y="38.5" width="5" height="4" rx="1" fill="#0284c7" />
            {/* Water Level inside bottle */}
            <rect x="73.5" y="47" width="7" height="13" rx="2" fill="#bae6fd" opacity="0.8" />

            {/* Smiling Head */}
            <circle cx="50" cy="24" r="15" fill="#fde047" stroke="#ca8a04" strokeWidth="1" />
            {/* Athletic Headband */}
            <path d="M35 21 Q50 9 65 21 Z" fill="#047857" />
            <rect x="35" y="19" width="30" height="4" fill="#059669" rx="1" />

            {/* Joyful Eyes */}
            <circle cx="44" cy="24" r="2.5" fill="#1e293b" />
            <circle cx="56" cy="24" r="2.5" fill="#1e293b" />
            {/* Happy Smile */}
            <path
              d="M44 29 Q50 36 56 29"
              stroke="#1e293b"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        </div>

        {/* Floating Health Reminder Speech Bubble */}
        <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border-2 border-emerald-500/90 dark:border-emerald-500 rounded-2xl px-5 py-3 shadow-2xl text-neutral-900 dark:text-neutral-100 flex items-center gap-3.5 max-w-xl pointer-events-auto">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center text-xl shrink-0 shadow-sm animate-bounce">
            💧
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 rounded">
                2-Hour Active Work Streak!
              </span>
              <span className="text-xs text-neutral-500 font-mono">Stand Up & Hydrate</span>
            </div>
            <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-100 leading-snug">
              You've worked continuously for <strong>2 hours</strong>! Just <strong>stand up</strong>, look around to refresh your eyes, stretch, and drink some water!
            </p>
          </div>

          {/* Quick Water Drink Counter Action */}
          <button
            type="button"
            onClick={handleDrinkWater}
            className="ml-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 shadow-sm transition-transform hover:scale-105 active:scale-95 cursor-pointer"
            title="Log a glass of water"
          >
            <span>🥤</span>
            <span>Drank ({waterCount})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
