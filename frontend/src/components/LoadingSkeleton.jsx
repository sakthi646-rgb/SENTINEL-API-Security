import React from 'react';

export default function LoadingSkeleton({ cards = 4 }) {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="sentinel-panel rounded-xl p-5 h-28 bg-[#091710]/70 border border-[#123D29]" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="sentinel-panel rounded-xl h-72 bg-[#091710]/70 border border-[#123D29]" />
        <div className="sentinel-panel rounded-xl h-72 bg-[#091710]/70 border border-[#123D29]" />
      </div>
    </div>
  );
}
