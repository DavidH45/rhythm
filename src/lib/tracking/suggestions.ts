import type { TrackingType } from "./schemas";

export type Suggestion = {
  name: string;
  icon: string;
  trackingType?: TrackingType;
  unit?: string;
  defaultValue?: number;
};

export type SuggestionGroup = { name: string; icon: string; color: string; isPrivate?: boolean; items: Suggestion[] };

/** Offered, never seeded. */
export const SUGGESTIONS: SuggestionGroup[] = [
  {
    name: "Personal hygiene",
    icon: "🧼",
    color: "#38bdf8",
    items: [
      { name: "Brush teeth", icon: "🪥" },
      { name: "Floss", icon: "🦷" },
      { name: "Shower", icon: "🚿" },
      { name: "Wash hair", icon: "🧴" },
      { name: "Shave", icon: "🪒" },
      { name: "Skincare", icon: "✨" },
      { name: "Trim nails", icon: "💅" },
      { name: "Haircut", icon: "💇" },
      { name: "Clean ears", icon: "👂" },
    ],
  },
  {
    name: "Household",
    icon: "🏠",
    color: "#f59e0b",
    items: [
      { name: "Laundry", icon: "🧺" },
      { name: "Change bedsheets", icon: "🛏️" },
      { name: "Vacuum", icon: "🧹" },
      { name: "Clean bathroom", icon: "🚽" },
      { name: "Take out trash", icon: "🗑️" },
      { name: "Wash dishes", icon: "🍽️" },
      { name: "Wash towels", icon: "🛁" },
      { name: "Grocery shopping", icon: "🛒" },
      { name: "Clean car", icon: "🚗" },
    ],
  },
  {
    name: "Health & fitness",
    icon: "💪",
    color: "#22c55e",
    items: [
      { name: "Workout", icon: "💪", trackingType: "DURATION", defaultValue: 1800 },
      { name: "Walk", icon: "🚶", trackingType: "DURATION", defaultValue: 1800 },
      { name: "Drink water", icon: "💧", trackingType: "COUNTER", unit: "ml", defaultValue: 250 },
      { name: "Take vitamins", icon: "💊" },
      { name: "Take medication", icon: "💊" },
      { name: "Weigh yourself", icon: "⚖️", trackingType: "COUNTER", unit: "kg" },
      { name: "Eat fast food", icon: "🍔" },
      { name: "Drink soda", icon: "🥤" },
      { name: "Caffeine", icon: "☕" },
      { name: "Sleep", icon: "😴", trackingType: "DURATION", defaultValue: 28800 },
    ],
  },
  {
    name: "Mental & spiritual",
    icon: "🧠",
    color: "#a78bfa",
    items: [
      { name: "Pray", icon: "🙏" },
      { name: "Read Bible", icon: "📖" },
      { name: "Attend church", icon: "⛪" },
      { name: "Journal", icon: "📓" },
      { name: "Read a book", icon: "📚", trackingType: "DURATION", defaultValue: 1800 },
      { name: "Screen-free time", icon: "📵", trackingType: "DURATION", defaultValue: 3600 },
      { name: "Mood check-in", icon: "🙂", trackingType: "RATING" },
    ],
  },
  {
    name: "Lifestyle",
    icon: "🎮",
    color: "#f472b6",
    items: [
      { name: "Gaming", icon: "🎮", trackingType: "DURATION", defaultValue: 3600 },
      { name: "Coding project", icon: "💻", trackingType: "DURATION", defaultValue: 3600 },
      { name: "Date night", icon: "🌹" },
      { name: "Call family", icon: "📞" },
      { name: "Time outside", icon: "🌳" },
      { name: "Eat out", icon: "🍜" },
      { name: "Make a purchase", icon: "🛍️" },
    ],
  },
  {
    name: "Intimacy & sexual health",
    icon: "❤️",
    color: "#fb7185",
    isPrivate: true,
    items: [
      { name: "Masturbation", icon: "🍆" },
      { name: "Sexual intercourse", icon: "❤️" },
      { name: "Oral sex", icon: "💋" },
      { name: "Other sexual activity", icon: "🔥" },
      { name: "Porn consumption", icon: "🔞" },
      { name: "Intimacy with partner", icon: "💞" },
    ],
  },
];
