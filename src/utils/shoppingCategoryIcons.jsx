import React from 'react'
import {
  Apple,
  Egg,
  Beef,
  Croissant,
  Package,
  IceCream,
  CupSoda,
  Cookie,
  Sparkles,
  Heart,
  Home,
  Baby,
  Dog,
  Cat,
  Gift,
  Shirt,
  Flower,
  BookOpen,
  Flame,
  Tag,
  ShoppingBag,
  Coffee,
  Wine,
  BrushCleaning
} from 'lucide-react'

export const ICON_MAP = {
  Apple,
  Egg,
  Beef,
  Croissant,
  Package,
  IceCream,
  CupSoda,
  Cookie,
  Sparkles,
  Heart,
  Home,
  Baby,
  Dog,
  Cat,
  Gift,
  Shirt,
  Flower,
  BookOpen,
  Flame,
  Tag,
  ShoppingBag,
  Coffee,
  Wine,
  BrushCleaning
}

export const AVAILABLE_ICONS = Object.keys(ICON_MAP)

export function ShoppingCategoryIcon({ name, className = 'h-4 w-4', style }) {
  const IconComponent = ICON_MAP[name] || Tag
  return <IconComponent className={className} style={style} />
}
