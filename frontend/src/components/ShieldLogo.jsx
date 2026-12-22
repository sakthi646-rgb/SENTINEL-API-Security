import React from 'react';

export default function ShieldLogo({ size = 34, pulse = true, threeD = false }) {
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${
        threeD ? 'sentinel-shield-3d' : ''
      }`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full drop-shadow-[0_0_14px_rgba(0,255,136,0.35)]"
      >
        <defs>
          <linearGradient id="sentinelEmeraldGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#64FFDA" />
            <stop offset="45%" stopColor="#00FF88" />
            <stop offset="100%" stopColor="#006B40" />
          </linearGradient>
          <linearGradient id="sentinelMetalFace" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#091710" />
            <stop offset="55%" stopColor="#050D09" />
            <stop offset="100%" stopColor="#003D25" />
          </linearGradient>
        </defs>

        {/* Outer metallic bevel */}
        <path
          d="M32 4L10 13.5v17c0 13.8 9.5 26.2 22 30 12.5-3.8 22-16.2 22-30v-17L32 4z"
          fill="url(#sentinelMetalFace)"
          stroke="url(#sentinelEmeraldGrad)"
          strokeWidth="2.4"
        />

        {/* 3D faceted central ridge & wireframe rings */}
        <path
          d="M32 10.5L16 17.5v12.2c0 10.2 6.8 19.6 16 22.8 9.2-3.2 16-12.6 16-22.8V17.5L32 10.5z"
          fill="#003D25"
          fillOpacity="0.4"
          stroke="#00FF88"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        <line x1="32" y1="10.5" x2="32" y2="52.5" stroke="#64FFDA" strokeOpacity="0.25" strokeWidth="1" />
        <line x1="16" y1="26" x2="48" y2="26" stroke="#00FF88" strokeOpacity="0.25" strokeWidth="1" />

        {/* Core energy mark */}
        <path
          d="M25.5 31.5l4.4 4.5 9-9.5"
          fill="none"
          stroke="#39FF14"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {pulse && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full border border-[#00FF88]/25 animate-ping"
          style={{ animationDuration: '3.6s' }}
        />
      )}
    </div>
  );
}
