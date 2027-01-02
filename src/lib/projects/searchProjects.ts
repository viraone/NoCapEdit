// Filters a list of items by checking if their name contains every word from the query, case-insensitively.
export function searchProjects<T extends { name: string }>(list: T[], query: string): T[] {
  const trimmedQuery = query.trim();
  if (trimmedQuery === "") {
    return list;
  }

  const words = trimmedQuery.toLowerCase().split(/\s+/);

  return list.filter((item) => {
    const lowerName = item.name.toLowerCase();
    return words.every((word) => lowerName.includes(word));
  });
}

// Returns a human-readable label for the number of projects shown, handling singular/plural and search context.
export function projectCountLabel(shown: number, total: number, searching: boolean): string {
  const word = total === 1 ? "project" : "projects";

  if (searching) {
    return `${shown} of ${total} ${word}`;
  }

  return `${shown} ${word}`;
}
