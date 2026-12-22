import React, { useEffect, useRef, useState } from 'react';

export default function CursorEffects() {
  const [enabled, setEnabled] = useState(false);
  const auraRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const isTouch =
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      navigator.maxTouchPoints > 0;
    const reduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isTouch || reduced) {
      setEnabled(false);
      return undefined;
    }
    setEnabled(true);

    const particles = [];
    let pointerX = window.innerWidth / 2;
    let pointerY = window.innerHeight / 2;
    let auraX = pointerX;
    let auraY = pointerY;
    let activeMagnet = null;
    let rafId = null;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas) {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    const onResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };

    const onMove = (e) => {
      pointerX = e.clientX;
      pointerY = e.clientY;

      // Update soft illumination coordinates on hovered panel
      const panel = e.target?.closest?.('.sentinel-panel');
      if (panel) {
        const rect = panel.getBoundingClientRect();
        panel.style.setProperty('--card-mx', `${e.clientX - rect.left}px`);
        panel.style.setProperty('--card-my', `${e.clientY - rect.top}px`);
      }

      // Magnetic button micro-pull
      const btn = e.target?.closest?.('.sentinel-btn-primary, [data-magnetic]');
      if (activeMagnet && activeMagnet !== btn) {
        activeMagnet.style.transform = '';
      }
      if (btn) {
        activeMagnet = btn;
        const rect = btn.getBoundingClientRect();
        const dx = ((e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width)) * 8;
        const dy = ((e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height)) * 6;
        btn.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
      } else if (activeMagnet) {
        activeMagnet.style.transform = '';
        activeMagnet = null;
      }

      // Spawn subtle emerald trail particle
      if (particles.length < 28) {
        particles.push({
          x: pointerX + (Math.random() - 0.5) * 4,
          y: pointerY + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 0.5,
          vy: (Math.random() - 0.5) * 0.5 - 0.15,
          life: 1.0,
          r: Math.random() * 1.6 + 0.9,
        });
      }
    };

    const render = () => {
      if (!document.hidden) {
        auraX += (pointerX - auraX) * 0.22;
        auraY += (pointerY - auraY) * 0.22;

        if (auraRef.current) {
          auraRef.current.style.transform = `translate3d(${auraX - 18}px, ${auraY - 18}px, 0)`;
        }

        if (ctx && canvasRef.current) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          for (let i = particles.length - 1; i >= 0; i -= 1) {
            const p = particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.045;
            if (p.life <= 0) {
              particles.splice(i, 1);
              continue;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(0, 255, 136, ${(p.life * 0.48).toFixed(3)})`;
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('resize', onResize);
    rafId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', onResize);
      if (activeMagnet) activeMagnet.style.transform = '';
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  if (!enabled) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-40"
      />
      <div
        ref={auraRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-9 h-9 rounded-full pointer-events-none z-40 border border-[#00FF88]/30 bg-[#00FF88]/[0.07] shadow-[0_0_20px_rgba(0,255,136,0.22)]"
        style={{ willChange: 'transform' }}
      />
    </>
  );
}
