export type WordEntry = {
  word: string;
  emoji: string;
};

// Curated for ages 4–6: short (3–4 letters), mostly CVC,
// every letter exists in letterData (A–Z), each pairs with a recognizable emoji.
// Pick words a child would say on seeing the picture: 🐰 reads as "bunny", not HOP.
export const wordList: WordEntry[] = [
  { word: "CAT", emoji: "🐱" },
  { word: "DOG", emoji: "🐶" },
  { word: "HAT", emoji: "🎩" },
  { word: "SUN", emoji: "☀️" },
  { word: "ANT", emoji: "🐜" },
  { word: "PIG", emoji: "🐷" },
  { word: "HEN", emoji: "🐔" },
  { word: "BED", emoji: "🛏️" },
  { word: "FOX", emoji: "🦊" },
  { word: "BUG", emoji: "🐛" },
  { word: "MAP", emoji: "🗺️" },
  { word: "CAR", emoji: "🚗" },
  { word: "COW", emoji: "🐄" },
  { word: "LOG", emoji: "🪵" },
  { word: "BOX", emoji: "📦" },
  { word: "BUS", emoji: "🚌" },
  { word: "BAT", emoji: "🦇" },
  { word: "WEB", emoji: "🕸️" },
  { word: "BEE", emoji: "🐝" },
  { word: "OWL", emoji: "🦉" },
  { word: "EGG", emoji: "🥚" },
  { word: "FROG", emoji: "🐸" },
  { word: "FISH", emoji: "🐟" },
  { word: "DUCK", emoji: "🦆" },
  { word: "BIRD", emoji: "🐦" },
  { word: "STAR", emoji: "⭐" },
  { word: "MOON", emoji: "🌙" },
  { word: "TREE", emoji: "🌳" },
  { word: "CAKE", emoji: "🍰" },
  { word: "BALL", emoji: "⚽" },
];
