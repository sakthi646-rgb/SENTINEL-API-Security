import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import axios from 'axios';
import { API_BASE_URL } from '../services/api';
import ShieldLogo from './ShieldLogo';

const INTRO_STORAGE_KEY = 'sentinel_intro_shown_v1';

export default function IntroSequence({ onComplete }) {
  const [visible, setVisible] = useState(() => {
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return false;
    return sessionStorage.getItem(INTRO_STORAGE_KEY) !== '1';
  });
  const [stage, setStage] = useState(0); // 0 black, 1 particles, 2 horizontal laser, 3 3D shield, 4 SENTINEL + tagline, 5 health
  const [healthText, setHealthText] = useState('Initializing Emerald Core...');
  const [backendHealthy, setBackendHealthy] = useState(false);
  const canvasRef = useRef(null);

  const finishIntro = () => {
    sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    setVisible(false);
    if (onComplete) onComplete();
  };

  useEffect(() => {
    if (!visible) {
      if (onComplete) onComplete();
      return undefined;
    }

    let mounted = true;
    axios
      .get(`${API_BASE_URL}/health`, { timeout: 3000 })
      .then((res) => {
        if (!mounted) return;
        setBackendHealthy(true);
        setHealthText(res.data?.status || 'Security System Initialized');
      })
      .catch(() => {
        if (!mounted) return;
        setBackendHealthy(false);
        setHealthText('Gateway Perimeter Standby');
      });

    const t1 = setTimeout(() => mounted && setStage(1), 220);
    const t2 = setTimeout(() => mounted && setStage(2), 900);
    const t3 = setTimeout(() => mounted && setStage(3), 1750);
    const t4 = setTimeout(() => mounted && setStage(4), 2650);
    const t5 = setTimeout(() => mounted && setStage(5), 3400);
    const tEnd = setTimeout(() => mounted && finishIntro(), 4650);

    return () => {
      mounted = false;
      [t1, t2, t3, t4, t5, tEnd].forEach(clearTimeout);
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const w = (canvas.width = window.innerWidth);
    const h = (canvas.height = window.innerHeight);
    const cx = w / 2;
    const cy = h / 2 - 24;

    const particles = Array.from({ length: 110 }, (_, i) => {
      const angle = (i / 110) * Math.PI * 2;
      const rx = Math.sin(angle) * 68;
      const ry = Math.cos(angle) * 78 + (Math.cos(angle) > 0 ? 12 : -10);
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        tx: cx + rx,
        ty: cy + ry,
        size: Math.random() * 2.1 + 1.1,
      };
    });

    let raf;
    const render = () => {
      ctx.fillStyle = 'rgba(2, 6, 4, 0.36)';
      ctx.fillRect(0, 0, w, h);
      const converge = stage >= 3 ? 0.14 : 0.015;
      particles.forEach((p, idx) => {
        p.x += (p.tx - p.x) * converge;
        p.y += (p.ty - p.y) * converge;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = idx % 4 === 0 ? '#64FFDA' : stage >= 3 ? '#00FF88' : '#39FF14';
        ctx.fill();
      });
      raf = requestAnimationFrame(render);
    };
    render();
    return () => cancelAnimationFrame(raf);
  }, [visible, stage]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.6 } }}
          className="fixed inset-0 z-[100] bg-[#020604] flex flex-col items-center justify-center overflow-hidden select-none"
        >
          <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />

          {/* Horizontal Screen-Wide Green Laser Scan */}
          {stage >= 2 && (
            <motion.div
              initial={{ top: '12%', opacity: 0 }}
              animate={{ top: ['12%', '86%', '50%'], opacity: [0, 0.95, 0] }}
              transition={{ duration: 1.45, ease: 'easeInOut' }}
              className="absolute inset-x-0 h-[2px] z-20 pointer-events-none bg-gradient-to-r from-transparent via-[#00FF88] to-transparent shadow-[0_0_24px_#00FF88]"
            />
          )}

          <button
            type="button"
            onClick={finishIntro}
            className="absolute top-6 right-6 z-30 px-4 py-1.5 rounded-md border border-[#123D29] bg-[#050D09]/90 text-xs font-mono uppercase tracking-wider text-[#8FAF9D] hover:border-[#00FF88] hover:text-[#00FF88] transition-colors"
          >
            Skip Intro →
          </button>

          <div className="relative z-10 flex flex-col items-center text-center px-6">
            {/* 3D Emerald Shield Assembly */}
            <motion.div
              initial={{ scale: 0.45, opacity: 0 }}
              animate={stage >= 3 ? { scale: 1, opacity: 1 } : { scale: 0.45, opacity: 0 }}
              transition={{ duration: 0.75, ease: 'easeOut' }}
              className="relative mb-6 flex items-center justify-center"
            >
              <div className="absolute w-40 h-40 rounded-full bg-[#00FF88]/10 blur-2xl" />
              <ShieldLogo size={116} pulse={false} threeD />
            </motion.div>

            {/* Brand Title Reveal */}
            <motion.div
              initial={{ opacity: 0, y: 12, letterSpacing: '0.45em' }}
              animate={stage >= 4 ? { opacity: 1, y: 0, letterSpacing: '0.26em' } : { opacity: 0 }}
              transition={{ duration: 0.65 }}
              className="font-brand text-4xl sm:text-5xl font-extrabold text-[#F0FFF5] sentinel-brand-glow"
            >
              SENTINEL
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={stage >= 4 ? { opacity: 1 } : { opacity: 0 }}
              transition={{ delay: 0.12, duration: 0.5 }}
              className="mt-2.5 text-xs font-mono uppercase tracking-[0.26em] text-[#64FFDA]"
            >
              Secure. Monitor. Protect.
            </motion.p>

            {/* Health Indicator */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={stage >= 5 ? { opacity: 1, y: 0 } : { opacity: 0 }}
              className="mt-6 inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-[#123D29] bg-[#091710]/90 text-xs font-mono"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  backendHealthy
                    ? 'bg-[#00FF88] shadow-[0_0_8px_#00FF88]'
                    : 'bg-[#FFB020] shadow-[0_0_8px_#FFB020]'
                }`}
              />
              <span className={backendHealthy ? 'text-[#00FF88]' : 'text-[#FFB020]'}>{healthText}</span>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
