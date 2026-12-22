import React, { useEffect, useRef } from 'react';

const MATRIX_CHARS = '01ABCDEF9X7$#';

export default function NetworkParticlesBg({ intensity = 1 }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const isMobile = width < 768;
    const nodeCount = Math.round((isMobile ? 22 : 44) * intensity);

    const nodes = Array.from({ length: nodeCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.34,
      vy: (Math.random() - 0.5) * 0.34,
      r: Math.random() * 1.5 + 0.85,
    }));

    // Subtle Matrix digital rain columns
    const colSpacing = isMobile ? 42 : 30;
    const cols = Math.floor(width / colSpacing);
    const drops = Array.from({ length: cols }, () => Math.random() * -50);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    let lastTs = performance.now();
    const draw = (now) => {
      if (document.hidden) {
        lastTs = now;
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      ctx.clearRect(0, 0, width, height);

      // 1. Subtle Matrix-inspired emerald digital rain (kept understated for high contrast readability)
      ctx.font = '11px "JetBrains Mono", monospace';
      for (let c = 0; c < drops.length; c += 1) {
        if (c % 2 !== 0) continue; // Keep sparse and non-distracting
        const x = c * colSpacing;
        const y = drops[c] * 18;
        if (y > 0 && y < height) {
          const ch = MATRIX_CHARS[(c + Math.floor(drops[c])) % MATRIX_CHARS.length];
          ctx.fillStyle = 'rgba(0, 255, 136, 0.08)';
          ctx.fillText(ch, x, y);
        }
        drops[c] += dt * 5.2;
        if (y > height + 40 && Math.random() > 0.96) {
          drops[c] = -Math.random() * 18;
        }
      }

      // 2. Network particles & edges normalized by frame delta for high-refresh displays (60Hz-240Hz)
      const stepScale = dt * 60;
      for (let i = 0; i < nodes.length; i += 1) {
        const n = nodes[i];
        n.x += n.vx * stepScale;
        n.y += n.vy * stepScale;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 255, 136, 0.34)';
        ctx.fill();

        for (let j = i + 1; j < nodes.length; j += 1) {
          const m = nodes[j];
          const dist = Math.hypot(n.x - m.x, n.y - m.y);
          if (dist < 135) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.strokeStyle = `rgba(0, 255, 136, ${0.1 * (1 - dist / 135)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 opacity-75"
    />
  );
}
