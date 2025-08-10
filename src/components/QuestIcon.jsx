import React from 'react'

function QuestIcon({ className = "w-4 h-4" }) {
  return (
    <svg 
      viewBox="0 0 118 106" 
      className={`quest-icon-svg ${className} transition-all duration-300`}
      style={{ 
        transform: 'translateZ(0)',
        willChange: 'transform',
        animation: 'questPulse 2s ease-in-out infinite'
      }}
    >
      <defs>
        {/* Mobile-optimized SVG filter for smooth animations */}
        <filter id="quest-glow" x="-150%" y="-150%" width="400%" height="400%" filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
          <feGaussianBlur stdDeviation="8" result="coloredBlur2"/>
          <feGaussianBlur stdDeviation="2" result="coloredBlur3"/>
          <feColorMatrix in="coloredBlur2" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.7 0" result="softenedBlur2"/>
          <feColorMatrix in="coloredBlur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.8 0" result="softenedBlur"/>
          <feMerge> 
            <feMergeNode in="softenedBlur2"/>
            <feMergeNode in="softenedBlur"/>
            <feMergeNode in="SourceGraphic"/>
          </feMerge>
        </filter>
      </defs>
      
      {/* Background shadow layer - colored */}
      <path
        d="M 50.84,49.40 C 50.84,57.21 61.99,56.58 62.15,49.40 61.68,41.60 50.84,41.60 50.84,49.40 Z M 56.58,20.24 C 75.38,20.24 87.49,35.86 87.17,48.61 87.17,60.24 77.29,77.93 56.74,78.41 37.29,78.73 28.69,63.27 28.21,49.24 28.21,35.06 41.75,20.40 56.58,20.24 Z"
        fill="none"
        stroke="#fbbf24"
        strokeWidth="11"
        opacity="0.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#quest-glow)"
      />
      
      {/* Foreground bright layer - almost white */}
      <path
        d="M 50.84,49.40 C 50.84,57.21 61.99,56.58 62.15,49.40 61.68,41.60 50.84,41.60 50.84,49.40 Z M 56.58,20.24 C 75.38,20.24 87.49,35.86 87.17,48.61 87.17,60.24 77.29,77.93 56.74,78.41 37.29,78.73 28.69,63.27 28.21,49.24 28.21,35.06 41.75,20.40 56.58,20.24 Z"
        fill="none"
        stroke="rgb(254, 243, 199)"
        strokeWidth="4"
        opacity="0.95"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default QuestIcon
