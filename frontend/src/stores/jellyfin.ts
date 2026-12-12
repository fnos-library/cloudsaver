import { defineStore } from "pinia";
import { jellyfinApi, type JellyfinLibraryItem } from "@/api/jellyfin";

const CACHE_TTL_MS = 60_000;

export function normalizeMediaTitle(raw?: string): string {
  if (!raw) return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s·・:：\-—–_,.，。!！?？'"“”‘’()（）[\]【】《》/\\]+/g, "");
}

function stripTrailingYear(raw?: string): string {
  if (!raw) return "";
  return raw.replace(/\s*[(\[（【]?(?:19|20)\d{2}[)\]）】]?\s*$/, "").trim();
}

interface JellyfinState {
  items: JellyfinLibraryItem[];
  loaded: boolean;
  loading: boolean;
  lastFetchedAt: number;
  titleMap: Record<string, JellyfinLibraryItem>;
}

let inflightPromise: Promise<void> | null = null;

export const useJellyfinStore = defineStore("jellyfin", {
  state: (): JellyfinState => ({
    items: [],
    loaded: false,
    loading: false,
    lastFetchedAt: 0,
    titleMap: {},
  }),

  actions: {
    rebuildIndex(items: JellyfinLibraryItem[]) {
      const map: Record<string, JellyfinLibraryItem> = {};
      for (const item of items) {
        const candidates = [
          item.name,
          stripTrailingYear(item.name),
          item.originalTitle,
          stripTrailingYear(item.originalTitle),
        ];
        for (const c of candidates) {
          const key = normalizeMediaTitle(c);
          if (key && !map[key]) {
            map[key] = item;
          }
        }
      }
      this.titleMap = map;
    },

    async ensureLoaded(force = false): Promise<void> {
      const now = Date.now();
      if (!force && this.loaded && now - this.lastFetchedAt < CACHE_TTL_MS) {
        return;
      }
      if (inflightPromise) {
        return inflightPromise;
      }
      this.loading = true;
      inflightPromise = jellyfinApi
        .getLibrary(force)
        .then((list) => {
          this.items = list;
          this.rebuildIndex(list);
          this.loaded = true;
          this.lastFetchedAt = Date.now();
        })
        .catch(() => {
          // keep previous cache on transient failure
        })
        .finally(() => {
          this.loading = false;
          inflightPromise = null;
        });
      return inflightPromise;
    },

    matchTitle(title?: string): JellyfinLibraryItem | null {
      if (!title || !this.loaded) return null;
      const directKey = normalizeMediaTitle(title);
      if (directKey && this.titleMap[directKey]) {
        return this.titleMap[directKey];
      }
      const noYearKey = normalizeMediaTitle(stripTrailingYear(title));
      if (noYearKey && this.titleMap[noYearKey]) {
        return this.titleMap[noYearKey];
      }
      return null;
    },
  },
});
