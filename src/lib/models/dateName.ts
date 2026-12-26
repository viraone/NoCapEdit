export function formatDateProjectName(d: Date = new Date()): string {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const year = d.getFullYear();
  const hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");

  const period = hours >= 12 ? "PM" : "AM";
  let hour12 = hours % 12;
  if (hour12 === 0) {
    hour12 = 12;
  }

  return `${month}-${day}-${year} ${hour12}.${minutes} ${period}`;
}

export function isDateProjectName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) {
    return false;
  }

  const datePattern = "(?:(?:0?[1-9]|1[0-2])([-\\/])(?:0?[1-9]|[12]\\d|3[01])\\1(?:\\d{4})|(?:\\d{4})-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\\d|3[01]))";
  const timePattern = "(?:\\s+(?:(?:0?[1-9]|1[0-2])[.:][0-5]\\d\\s*(?:AM|PM)|(?:[01]?\\d|2[0-3])[.:][0-5]\\d))";
  const fullPattern = new RegExp(`^${datePattern}${timePattern}?$`, "i");

  return fullPattern.test(trimmed);
}

export function renamedDateProjectName(name: string, now: Date = new Date()): string | null {
  if (!isDateProjectName(name)) {
    return null;
  }
  const next = formatDateProjectName(now);
  return next === name.trim() ? null : next;
}
