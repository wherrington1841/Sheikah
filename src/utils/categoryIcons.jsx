import { Cat, Clapperboard, Fuel, Handbag, Hamburger, Hospital, House, Martini, ScrollText, Scissors, TreePalm, Palette, Phone, Umbrella, Utensils, Wrench, Car, ShoppingCart, CarTaxiFront, BadgeDollarSign, Receipt, Landmark, Truck, Grid2X2, CircleEllipsis, Gift } from 'lucide-react'

// Keep the old SVG path data for later use
const baseIconPaths = [
  "M 31.42,10.71 C 27.18,10.72 19.49,10.74 15.33,10.75 13.61,10.76 12.50,11.94 12.51,13.76 12.53,18.02 12.58,25.80 12.60,30.06 12.61,31.88 13.66,33.06 15.29,33.06 19.45,33.06 27.45,33.06 31.71,33.06 33.43,33.06 34.52,31.72 34.51,29.71 34.49,25.46 34.45,18.17 34.42,13.96 34.41,11.99 33.23,10.70 31.42,10.71 Z M 19.73,32.93 C 19.73,32.93 19.73,18.19 19.73,18.19 19.73,18.19 26.97,18.19 26.97,18.19M 26.97,10.83 C 26.97,10.83 27.04,25.43 27.04,25.43 27.04,25.43 19.80,25.43 19.80,25.43",
  "M 31.42,10.71 C 27.18,10.72 19.49,10.74 15.33,10.75 13.61,10.76 12.50,11.94 12.51,13.76 12.53,18.02 12.58,25.80 12.60,30.06 12.61,31.88 13.66,33.06 15.29,33.06 19.45,33.06 27.45,33.06 31.71,33.06 33.43,33.06 34.52,31.72 34.51,29.71 34.49,25.46 34.45,18.17 34.42,13.96 34.41,11.99 33.23,10.70 31.42,10.71 Z M 26.97,10.83 C 26.97,10.83 26.99,18.51 27.00,22.89 27.01,24.63 25.72,25.86 23.91,25.87 19.64,25.88 12.46,25.91 12.46,25.91M 20.01,10.75 C 20.01,10.75 20.01,18.30 20.01,18.30 20.01,18.30 12.40,18.36 12.40,18.36",
  "M 34.07,10.84 C 29.83,10.85 22.14,10.87 17.98,10.88 16.26,10.89 15.15,12.07 15.16,13.89 15.18,18.15 15.23,25.93 15.25,30.19 15.26,32.01 16.31,33.19 17.94,33.19 22.10,33.19 30.10,33.19 34.36,33.19 36.08,33.19 37.17,31.85 37.16,29.84 37.14,25.59 37.10,18.30 37.07,14.09 37.06,12.12 35.88,10.83 34.07,10.84 Z M 15.17,19.46 C 15.13,22.23 16.68,25.72 26.35,25.66 35.83,25.47 36.92,22.51 37.10,19.46M 22.25,10.81 C 22.25,10.81 22.31,18.26 22.31,18.26 22.31,18.26 29.96,18.26 29.96,18.26 29.96,18.26 29.89,10.93 29.89,10.93"
];

// Create variants with transforms for the old SVG icons
const iconVariants = [
  { path: baseIconPaths[0], transform: "" },                    // Original 1
  { path: baseIconPaths[1], transform: "" },                    // Original 2
  { path: baseIconPaths[2], transform: "" },                    // Original 3 (yellow)
  { path: baseIconPaths[0], transform: "rotate(90 24 22)" },    // Path 1 rotated 90°
  { path: baseIconPaths[1], transform: "scale(-1 1) translate(-48 0)" }, // Path 2 horizontally mirrored
  { path: baseIconPaths[2], transform: "rotate(90 26 25)" },    // Path 3 rotated 90°
];

// Map iconId to Lucide React icon components
const iconMap = [
  Cat, Clapperboard, Fuel, Handbag, Hamburger, Hospital, 
  House, Martini, ScrollText, Scissors, TreePalm, Palette, 
  Phone, Umbrella, Utensils, Wrench, Car, ShoppingCart, 
  CarTaxiFront, BadgeDollarSign, Receipt, Landmark, Truck, 
  Grid2X2, CircleEllipsis, Gift
];

// Helper function to create a much brighter, almost-white version of the color for the stroke
const brightenColor = (hexColor) => {
  // Convert hex to RGB
  const r = parseInt(hexColor.slice(1, 3), 16)
  const g = parseInt(hexColor.slice(3, 5), 16)  
  const b = parseInt(hexColor.slice(5, 7), 16)
  
  // Push each channel much closer to white while maintaining color hint
  const brightness = 0.85 // How close to white (0.85 = 85% white + 15% color)
  const newR = Math.round(r + (255 - r) * brightness)
  const newG = Math.round(g + (255 - g) * brightness)
  const newB = Math.round(b + (255 - b) * brightness)
  
  return `rgb(${newR}, ${newG}, ${newB})`
}

// New CategoryIcon component that renders Lucide React icons with BotW-style glow effects
const CategoryIcon = ({ categoryName, color, iconId, size = 'w-8 h-8' }) => {
  // Get icon component by ID or fall back to hash-based selection
  const getIconComponent = (iconId, categoryName) => {
    if (iconId !== undefined && iconId !== null && iconMap[iconId]) {
      return iconMap[iconId]
    }
    // Fallback to hash-based selection for existing categories without iconId
    const hash = categoryName.split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0)
      return a & a
    }, 0)
    return iconMap[Math.abs(hash) % iconMap.length]
  }

  const IconComponent = getIconComponent(iconId, categoryName)
  const neonStrokeColor = brightenColor(color)

  // Extract numeric size from Tailwind classes for proper scaling
  const getSizeValue = (sizeClass) => {
    if (sizeClass.includes('w-')) {
      const match = sizeClass.match(/w-(\d+)/)
      if (match) {
        const sizeNum = parseInt(match[1])
        // Convert Tailwind size to pixels (w-8 = 32px, w-12 = 48px, etc.)
        return sizeNum * 4
      }
    }
    return 32 // Default fallback
  }

  const iconSize = getSizeValue(size)

  return (
    <div className={`${size} flex items-center justify-center relative`}>
      {/* Background shadow layer - colored glow */}
      <IconComponent 
        size={iconSize}
        style={{ 
          color: color,
          filter: `drop-shadow(0 0 8px ${color}) drop-shadow(0 0 4px ${color})`,
          opacity: 0.8,
          transform: 'scale(0.75)'
        }}
        className="absolute transition-all duration-300"
      />
      
      {/* Foreground bright layer - almost white with subtle glow */}
      <IconComponent 
        size={iconSize}
        style={{ 
          color: neonStrokeColor,
          filter: `drop-shadow(0 0 2px ${neonStrokeColor})`,
          opacity: 0.95,
          transform: 'scale(0.75)'
        }}
        className="relative transition-all duration-300"
      />
    </div>
  )
}

// BotW-style category icon component using inline SVG (kept for later use)
const BotWCategoryIcon = ({ categoryName, color, iconId, size = 'w-8 h-8' }) => {
  // Get icon variant by ID or fall back to hash-based selection
  const getIconVariant = (iconId, categoryName) => {
    if (iconId !== undefined && iconId !== null && iconVariants[iconId]) {
      return iconVariants[iconId];
    }
    // Fallback to hash-based selection for existing categories without iconId
    const hash = categoryName.split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0);
      return a & a;
    }, 0);
    return iconVariants[Math.abs(hash) % iconVariants.length];
  };

  const selectedIcon = getIconVariant(iconId, categoryName);
  const neonStrokeColor = brightenColor(color)

  // Extract numeric size from Tailwind classes for proper scaling
  const getSizeValue = (sizeClass) => {
    if (sizeClass.includes('w-')) {
      const match = sizeClass.match(/w-(\d+)/)
      if (match) {
        const sizeNum = parseInt(match[1])
        // Convert Tailwind size to pixels (w-8 = 32px, w-12 = 48px, etc.)
        return sizeNum * 4
      }
    }
    return 32 // Default fallback
  }

  const iconSize = getSizeValue(size)

  return (
    <div className={`${size} flex items-center justify-center`}>
      <svg 
        viewBox="-10 -10 72 70" 
        width={iconSize}
        height={iconSize}
        className="transition-all duration-300"
        style={{ 
          transform: 'translateZ(0)',
          willChange: 'transform'
        }}
      >
        <defs>
          {/* Mobile-optimized SVG filter for smooth animations */}
          <filter id={`glow-${categoryName.replace(/\s+/g, '-')}`} x="-150%" y="-150%" width="400%" height="400%" filterUnits="userSpaceOnUse">
            <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
            <feGaussianBlur stdDeviation="6" result="coloredBlur2"/>
            <feGaussianBlur stdDeviation="1.5" result="coloredBlur3"/>
            <feColorMatrix in="coloredBlur2" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.7 0" result="softenedBlur2"/>
            <feColorMatrix in="coloredBlur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.8 0" result="softenedBlur"/>
            <feMerge> 
              <feMergeNode in="softenedBlur2"/>
              <feMergeNode in="softenedBlur"/>
              <feMergeNode in="coloredBlur3"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        {/* Background shadow layer - colored */}
        <path
          d={selectedIcon.path}
          fill="none"
          stroke={color}
          strokeWidth="9"
          opacity="0.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={selectedIcon.transform}
          filter={`url(#glow-${categoryName.replace(/\s+/g, '-')})`}
        />
        
        {/* Foreground bright layer - almost white */}
        <path
          d={selectedIcon.path}
          fill="none"
          stroke={neonStrokeColor}
          strokeWidth="3"
          opacity="0.95"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={selectedIcon.transform}
        />
      </svg>
    </div>
  )
}

export { CategoryIcon, BotWCategoryIcon, iconVariants, iconMap }
