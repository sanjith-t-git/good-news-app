// Fixed lists shared by the app and the database. The database enums in
// supabase/migrations must match these exactly; tests/db/schema.test.ts checks.

export const STORY_CATEGORIES = [
  { slug: "animals_wildlife", label: "Animals and wildlife" },
  { slug: "environment_climate", label: "Environment and climate" },
  { slug: "health_medicine", label: "Health and medicine" },
  { slug: "science_space", label: "Science and space" },
  { slug: "community", label: "Community" },
  { slug: "education", label: "Education" },
  { slug: "innovation_technology", label: "Innovation and technology" },
  { slug: "rescue_recovery", label: "Rescue and recovery" },
  { slug: "culture_heritage", label: "Culture and heritage" },
  { slug: "human_rights_peace", label: "Human rights and peace" },
] as const;

export const WORLD_REGIONS = [
  { slug: "africa", label: "Africa" },
  { slug: "asia", label: "Asia" },
  { slug: "europe", label: "Europe" },
  { slug: "latin_america_caribbean", label: "Latin America and Caribbean" },
  { slug: "middle_east", label: "Middle East" },
  { slug: "north_america", label: "North America" },
  { slug: "oceania", label: "Oceania" },
] as const;

export const STORY_STATUSES = [
  "new",
  "developing",
  "resolved",
  "quiet",
  "ended_differently",
  "closed",
] as const;

export const SOUVENIR_TYPES = [
  "dog",
  "cat",
  "bird",
  "big_animal",
  "sea_life",
  "plant",
  "building",
  "medicine",
  "science",
  "nature",
  "community",
] as const;

export const EVENT_TYPES = [
  "app_open",
  "story_view",
  "follow",
  "unfollow",
  "prediction_made",
  "notification_sent",
  "notification_opened",
  "souvenir_received",
  "house_opened",
  "stamp_earned",
  "support_link_clicked",
  "install",
  "push_enabled",
  "push_disabled",
] as const;

/** The five-step confidence scale for predictions. */
export const PREDICTION_PROBABILITIES = [0.55, 0.65, 0.75, 0.85, 0.95] as const;

export type StoryCategory = (typeof STORY_CATEGORIES)[number]["slug"];
export type WorldRegion = (typeof WORLD_REGIONS)[number]["slug"];
export type StoryStatus = (typeof STORY_STATUSES)[number];
export type SouvenirType = (typeof SOUVENIR_TYPES)[number];
export type EventType = (typeof EVENT_TYPES)[number];
