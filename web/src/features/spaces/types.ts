export type SpaceSortOption = "last_updated" | "name" | "recently_created" | "favorites" | "custom";

export const SORT_OPTIONS: { value: SpaceSortOption; label: string }[] = [
  { value: "last_updated", label: "Last updated" },
  { value: "name", label: "Name (A-Z)" },
  { value: "recently_created", label: "Recently created" },
  { value: "favorites", label: "Favorites" },
  { value: "custom", label: "Custom order" },
];
