import { STORAGE_KEYS } from "@/constants/storage";

const MAX_HISTORY = 8;

export function getSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SEARCH_HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function addSearchHistory(query: string): string[] {
  const clean = query.trim();
  if (!clean) return getSearchHistory();
  const prev = getSearchHistory();
  const next = [
    clean,
    ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_HISTORY);
  try {
    localStorage.setItem(STORAGE_KEYS.SEARCH_HISTORY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function removeSearchHistory(query: string): string[] {
  const next = getSearchHistory().filter((item) => item !== query);
  try {
    localStorage.setItem(STORAGE_KEYS.SEARCH_HISTORY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearSearchHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.SEARCH_HISTORY);
  } catch {
    // ignore
  }
}
