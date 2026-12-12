<template>
  <Teleport to="body">
    <Transition name="nf-drawer-fade">
      <div
        v-if="visible && item"
        class="nf-drawer-backdrop"
        role="dialog"
        aria-modal="true"
        @click.self="emit('close')"
      >
        <div class="nf-drawer-card">
          <button
            type="button"
            class="drawer-close"
            aria-label="关闭详情"
            @click="emit('close')"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
              <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" />
            </svg>
          </button>

          <div class="drawer-hero">
            <div
              v-if="posterSrc"
              class="drawer-hero-bg"
              :style="{ backgroundImage: `url(${posterSrc})` }"
            ></div>
            <div class="drawer-hero-vignette"></div>

            <div class="drawer-hero-inner">
              <img
                v-if="posterSrc"
                :src="posterSrc"
                :alt="item.title"
                class="drawer-poster"
              />

              <div class="drawer-title-col">
                <div class="drawer-kicker">
                  <span class="n-mark">N</span>
                  <span>DOUBAN · MEDIA DETAIL</span>
                  <template v-if="channel">
                    <span class="sep">·</span>
                    <span>{{ channel }}</span>
                  </template>
                </div>

                <h2 class="drawer-title">{{ item.title }}</h2>

                <div class="drawer-badges">
                  <span v-if="item.rate" class="badge-score">豆瓣 {{ item.rate }} 分</span>
                  <span v-if="jellyfinItem" class="badge-in-lib">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
                      <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <span>已在片库</span>
                  </span>
                  <span v-if="jellyfinItem?.resolution" class="badge-spec">
                    {{ jellyfinItem.resolution }}
                  </span>
                  <span v-if="jellyfinSizeText" class="badge-spec">
                    {{ jellyfinSizeText }}
                  </span>
                  <span v-if="jellyfinItem?.played" class="badge-played">已看完</span>
                </div>
              </div>
            </div>
          </div>

          <div class="drawer-body">
            <div v-if="directorsText || castsText || infoText" class="drawer-meta-list">
              <p v-if="directorsText">
                <span class="meta-k">导演</span>
                <span class="meta-v">{{ directorsText }}</span>
              </p>
              <p v-if="castsText">
                <span class="meta-k">主演</span>
                <span class="meta-v">{{ castsText }}</span>
              </p>
              <p v-if="infoText">
                <span class="meta-k">信息</span>
                <span class="meta-v">{{ infoText }}</span>
              </p>
            </div>

            <!-- Primary Actions -->
            <div class="drawer-actions">
              <a
                v-if="jellyfinItem"
                :href="resolveJellyfinUrl(jellyfinItem.playUrl)"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-jf-primary"
              >
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
                <span>在 Jellyfin 播放</span>
              </a>

              <button
                type="button"
                class="btn-primary-white"
                @click="emit('search', item.title)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" stroke-linecap="round" />
                </svg>
                <span>搜索百度片源</span>
              </button>

              <button
                v-if="jellyfinItem"
                type="button"
                class="btn-upgrade"
                @click="emit('search', `${item.title} 4K`)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="17 11 12 6 7 11" stroke-linecap="round" stroke-linejoin="round" />
                  <polyline points="17 18 12 13 7 18" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span>洗版 4K</span>
              </button>

              <button
                type="button"
                class="btn-muted"
                :class="{ watched: inWatchlist }"
                @click="emit('toggle-watchlist', item)"
              >
                <svg
                  v-if="inWatchlist"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                >
                  <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
                  <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
                </svg>
                <span>{{ inWatchlist ? "已想看" : "想看" }}</span>
              </button>

              <a
                v-if="item.url"
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-muted"
              >
                <span>豆瓣详情</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" stroke-linecap="round" />
                  <polyline points="15 3 21 3 21 9" stroke-linecap="round" stroke-linejoin="round" />
                  <line x1="10" y1="14" x2="21" y2="3" stroke-linecap="round" />
                </svg>
              </a>
            </div>

            <!-- External Players Quick-Launch (when in Jellyfin) -->
            <div v-if="jellyfinItem && absoluteStreamUrl" class="ext-players">
              <span class="ext-label">外部播放器直连</span>
              <div class="ext-links">
                <a :href="infuseUrl" class="ext-pill">Infuse</a>
                <a :href="senPlayerUrl" class="ext-pill">SenPlayer</a>
                <a :href="vlcUrl" class="ext-pill">VLC</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from "vue";
import type { DiscoverItem } from "@/api/douban";
import { resolveJellyfinUrl, type JellyfinLibraryItem } from "@/api/jellyfin";

const props = defineProps<{
  visible: boolean;
  item: DiscoverItem | null;
  jellyfinItem: JellyfinLibraryItem | null;
  inWatchlist: boolean;
  channel?: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "search", query: string): void;
  (e: "toggle-watchlist", item: DiscoverItem): void;
}>();

const posterSrc = computed(() =>
  props.item?.cover ? `/api/douban/image?url=${encodeURIComponent(props.item.cover)}` : ""
);

const directorsText = computed(() =>
  props.item?.directors?.length ? props.item.directors.slice(0, 3).join(" / ") : ""
);

const castsText = computed(() =>
  props.item?.casts?.length ? props.item.casts.slice(0, 6).join(" / ") : ""
);

const infoText = computed(() => {
  const parts: string[] = [];
  if (props.jellyfinItem?.year) {
    parts.push(String(props.jellyfinItem.year));
  }
  if (props.jellyfinItem?.type) {
    parts.push(props.jellyfinItem.type === "Series" ? "剧集" : "电影");
  }
  return parts.join(" · ");
});

const jellyfinSizeText = computed(() => {
  const bytes = props.jellyfinItem?.sizeBytes;
  if (!bytes || bytes <= 0) return "";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(gb >= 10 ? 1 : 2)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(0)} MB`;
});

const absoluteStreamUrl = computed(() => {
  const jf = props.jellyfinItem;
  if (!jf) return "";
  const raw = jf.streamUrl || `/jellyfin/Videos/${encodeURIComponent(jf.id)}/stream?static=true`;
  if (/^https?:\/\//i.test(raw)) return raw;
  const resolved = resolveJellyfinUrl(raw);
  if (/^https?:\/\//i.test(resolved)) return resolved;
  return `${window.location.origin}${resolved.startsWith("/") ? resolved : `/${resolved}`}`;
});

const infuseUrl = computed(
  () => `infuse://x-callback-url/play?url=${encodeURIComponent(absoluteStreamUrl.value)}`
);
const senPlayerUrl = computed(
  () => `senplayer://x-callback-url/play?url=${encodeURIComponent(absoluteStreamUrl.value)}`
);
const vlcUrl = computed(() => `vlc://${absoluteStreamUrl.value}`);

const onKeydown = (e: KeyboardEvent) => {
  if (props.visible && e.key === "Escape") {
    emit("close");
  }
};

onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<style scoped lang="scss">
.nf-drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.nf-drawer-card {
  position: relative;
  width: 100%;
  max-width: 720px;
  max-height: 90vh;
  overflow-y: auto;
  border-radius: 10px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 32px 84px rgba(0, 0, 0, 0.9);
  color: #ffffff;
}

.drawer-close {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 10;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(20, 20, 20, 0.8);
  color: #e5e5e5;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  svg {
    width: 16px;
    height: 16px;
  }

  &:hover {
    background: #ffffff;
    color: #000000;
  }
}

.drawer-hero {
  position: relative;
  overflow: hidden;
  padding: 28px 28px 24px;
  background: #0d0d0d;
}

.drawer-hero-bg {
  position: absolute;
  inset: -20px;
  background-size: cover;
  background-position: center 22%;
  filter: blur(20px) brightness(0.38);
  transform: scale(1.06);
}

.drawer-hero-vignette {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    0deg,
    #181818 0%,
    rgba(24, 24, 24, 0.65) 45%,
    rgba(24, 24, 24, 0.25) 100%
  );
}

.drawer-hero-inner {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: flex-end;
  gap: 22px;
}

.drawer-poster {
  width: 126px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.8);
  flex-shrink: 0;
}

.drawer-title-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.drawer-kicker {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #b3b3b3;

  .n-mark {
    color: var(--nf-red);
    font-size: 15px;
    font-weight: 900;
    letter-spacing: 0;
  }
  .sep {
    opacity: 0.45;
  }
}

.drawer-title {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  line-height: 1.15;
  color: #ffffff;
}

.drawer-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.badge-score {
  color: var(--nf-green);
  font-size: 14px;
  font-weight: 700;
}

.badge-in-lib {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 3px;
  background: rgba(70, 211, 105, 0.16);
  border: 1px solid rgba(70, 211, 105, 0.55);
  color: var(--nf-green);
  font-size: 11px;
  font-weight: 700;

  svg {
    width: 12px;
    height: 12px;
  }
}

.badge-spec {
  padding: 1px 7px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  font-size: 11px;
  font-weight: 600;
  color: #e5e5e5;
}

.badge-played {
  padding: 1px 7px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.1);
  color: #d4d4d4;
  font-size: 11px;
  font-weight: 600;
}

.drawer-body {
  padding: 18px 28px 26px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.drawer-meta-list {
  display: flex;
  flex-direction: column;
  gap: 6px;

  p {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    display: flex;
    gap: 10px;
  }

  .meta-k {
    color: #737373;
    flex-shrink: 0;
    width: 34px;
  }

  .meta-v {
    color: #d4d4d4;
  }
}

.drawer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.btn-jf-primary {
  height: 40px;
  padding: 0 20px;
  border-radius: 4px;
  background: var(--nf-green);
  color: #09130b;
  font-size: 14px;
  font-weight: 800;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;

  svg {
    width: 15px;
    height: 15px;
  }
  &:hover {
    filter: brightness(1.08);
  }
}

.btn-primary-white {
  height: 40px;
  padding: 0 18px;
  border: none;
  border-radius: 4px;
  background: #ffffff;
  color: #000000;
  font-size: 14px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;

  svg {
    width: 15px;
    height: 15px;
  }
  &:hover {
    background: rgba(255, 255, 255, 0.85);
  }
}

.btn-upgrade {
  height: 40px;
  padding: 0 16px;
  border: 1px solid rgba(229, 9, 20, 0.6);
  border-radius: 4px;
  background: rgba(229, 9, 20, 0.16);
  color: #fecaca;
  font-size: 13px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;

  svg {
    width: 15px;
    height: 15px;
  }
  &:hover {
    background: var(--nf-red);
    color: #ffffff;
  }
}

.btn-muted {
  height: 40px;
  padding: 0 16px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.06);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;

  svg {
    width: 14px;
    height: 14px;
  }
  &:hover {
    background: rgba(255, 255, 255, 0.14);
  }
  &.watched {
    border-color: rgba(70, 211, 105, 0.55);
    background: rgba(70, 211, 105, 0.14);
    color: var(--nf-green);
  }
}

.ext-players {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.ext-label {
  font-size: 12px;
  color: #8c8c8c;
  font-weight: 600;
}

.ext-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ext-pill {
  height: 28px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #121212;
  color: #e5e5e5;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  transition: all 0.15s ease;

  &:hover {
    border-color: #ffffff;
    background: #ffffff;
    color: #000000;
  }
}

.nf-drawer-fade-enter-active,
.nf-drawer-fade-leave-active {
  transition: opacity 0.18s ease;
}
.nf-drawer-fade-enter-from,
.nf-drawer-fade-leave-to {
  opacity: 0;
}

@media (max-width: 640px) {
  .drawer-hero {
    padding: 20px 18px 18px;
  }
  .drawer-hero-inner {
    flex-direction: column;
    align-items: flex-start;
  }
  .drawer-poster {
    width: 96px;
  }
  .drawer-title {
    font-size: 22px;
  }
  .drawer-body {
    padding: 16px 18px 22px;
  }
}
</style>
