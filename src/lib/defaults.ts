/** Стартові дані нового простору. Користувач далі редагує їх сам. */
export const DEFAULT_LOCATIONS = [
  { name: 'Склад', icon: 'warehouse', color: '#8a6a3f' },
  { name: 'Дім', icon: 'house', color: '#1f7d59' },
] as const;

export const DEFAULT_CATEGORIES = [
  { name: 'Продукти', emoji: '🍎', color: '#d9534f' },
  { name: 'Крупи', emoji: '🌾', color: '#c9932c' },
  { name: 'Закрутки', emoji: '🫙', color: '#5d8f3a' },
  { name: 'Побутова хімія', emoji: '🧴', color: '#3b82c4' },
  { name: 'Предмети', emoji: '📦', color: '#8a6a3f' },
  { name: 'Інше', emoji: '✨', color: '#7a6fb0' },
] as const;
