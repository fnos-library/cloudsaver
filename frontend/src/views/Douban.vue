<template>
  <div class="nf-home">
    <!-- Full-Bleed Netflix Hero Billboard -->
    <section v-if="heroItem" class="nf-billboard">
      <div
        class="billboard-backdrop"
        :style="{ backgroundImage: `url(${posterUrl(heroItem.cover)})` }"
      ></div>
      <div class="billboard-vignette-left"></div>
      <div class="billboard-vignette-bottom"></div>

      <div class="billboard-content">
        <div class="billboard-kicker">
          <span class="n-mark">N</span>
          <span>DOUBAN {{ activeTab.label.toUpperCase() }}</span>
        </div>

        <h1 class="billboard-title">{{ heroItem.title }}</h1>

        <div class="billboard-meta">
          <span v-if="heroItem.rate" class="match-score">豆瓣 {{ heroItem.rate }} 分</span>
          <span class="meta-box">4K / HDR</span>
          <span class="meta-box">百度网盘直下</span>
          <span v-if="heroItem.is_new" class="meta-box new">NEW</span>
        </div>

        <p class="billboard-desc">
          通过本地 PanSou 聚合引擎实时检索百度网盘片源，一键验活转存，容器内 BaiduPCS-Go 高速直落飞牛 NAS 媒体库。
        </p>

        <div class="billboard-actions">
          <button class="btn-play" @click="searchMovie(heroItem)">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
            <span>搜索百度片源</span>
          </button>

          <a
            v-if="heroItem.url"
            :href="heroItem.url"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-info"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>豆瓣详情</span>
          </a>
        </div>
      </div>

      <!-- Subtle Poster Card on Right for crisp visual anchor -->
      <div class="billboard-poster-stage" @click="searchMovie(heroItem)">
        <img :src="posterUrl(heroItem.cover)" :alt="heroItem.title" />
      </div>
    </section>

    <!-- Category Selector + Poster Wall -->
    <div class="nf-browse">
      <div class="browse-head">
        <h2 class="browse-title">{{ activeTab.label }}</h2>
        <div class="genre-tabs">
          <button
            v-for="tab in categories"
            :key="tab.key"
            class="genre-tab"
            :class="{ active: activeTab.key === tab.key }"
            @click="selectCategory(tab)"
          >
            {{ tab.label }}
          </button>
        </div>
      </div>

      <!-- Loading Skeletons -->
      <div v-if="loading" class="poster-grid">
        <div v-for="n in 14" :key="n" class="poster-skeleton"></div>
      </div>

      <!-- Empty -->
      <div v-else-if="items.length === 0" class="nf-empty">
        <p>暂时未能加载豆瓣片单</p>
        <button class="btn-info" @click="loadCategory(activeTab)">重新加载</button>
      </div>

      <!-- Netflix-style Poster Grid -->
      <div v-else class="poster-grid">
        <article
          v-for="item in items"
          :key="item.id"
          class="poster-tile"
          @click="searchMovie(item)"
        >
          <div class="tile-frame">
            <img :src="posterUrl(item.cover)" :alt="item.title" loading="lazy" />

            <span v-if="item.rate" class="tile-score">{{ item.rate }}</span>

            <div class="tile-overlay">
              <div class="tile-play-circle">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="6 4 20 12 6 20 6 4" />
                </svg>
              </div>
              <div class="tile-bottom">
                <h3 class="tile-title" :title="item.title">{{ item.title }}</h3>
                <span class="tile-sub">检索百度网盘</span>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import { doubanApi } from "@/api/douban";
import type { HotListItem } from "@/types/douban";

interface CategoryTab {
  key: string;
  label: string;
  type: "movie" | "tv";
  tag: string;
}

const categories: CategoryTab[] = [
  { key: "movie-hot", label: "热门电影", type: "movie", tag: "热门" },
  { key: "movie-new", label: "最新电影", type: "movie", tag: "最新" },
  { key: "movie-top", label: "豆瓣高分", type: "movie", tag: "豆瓣高分" },
  { key: "tv-cn", label: "国产剧", type: "tv", tag: "国产剧" },
  { key: "tv-us", label: "欧美剧", type: "tv", tag: "美剧" },
  { key: "tv-kr", label: "韩剧", type: "tv", tag: "韩剧" },
  { key: "tv-jp", label: "日剧", type: "tv", tag: "日剧" },
  { key: "tv-anime", label: "动画", type: "tv", tag: "日本动画" },
  { key: "tv-show", label: "综艺", type: "tv", tag: "综艺" },
];

const router = useRouter();
const activeTab = ref<CategoryTab>(categories[0]);
const items = ref<HotListItem[]>([]);
const loading = ref(false);

const heroItem = computed(() => items.value[0] || null);

const posterUrl = (raw?: string) => {
  if (!raw) return "";
  return `/api/douban/image?url=${encodeURIComponent(raw)}`;
};

const loadCategory = async (tab: CategoryTab) => {
  loading.value = true;
  try {
    const res: any = await doubanApi.getHotList({
      type: tab.type,
      tag: tab.tag,
      page_limit: 42,
      page_start: 0,
    });
    items.value = Array.isArray(res) ? res : res?.data || [];
  } catch {
    items.value = [];
  } finally {
    loading.value = false;
  }
};

const selectCategory = (tab: CategoryTab) => {
  activeTab.value = tab;
  loadCategory(tab);
};

const searchMovie = (item: HotListItem) => {
  router.push({
    path: "/resource",
    query: {
      q: item.title,
      cover: item.cover || "",
      rate: item.rate || "",
      doubanUrl: item.url || "",
      category: activeTab.value.label,
    },
  });
};

onMounted(() => {
  loadCategory(activeTab.value);
});
</script>

<style scoped lang="scss">
.nf-home {
  width: 100%;
  padding-bottom: 64px;
}

.nf-billboard {
  position: relative;
  width: 100%;
  min-height: 540px;
  height: 66vh;
  max-height: 680px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: 110px 4% 72px;
  background: #0b0b0b;
}

.billboard-backdrop {
  position: absolute;
  inset: -24px;
  background-size: cover;
  background-position: center 22%;
  filter: blur(18px) saturate(1.2) brightness(0.48);
  transform: scale(1.06);
}

.billboard-vignette-left {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    rgba(20, 20, 20, 0.95) 0%,
    rgba(20, 20, 20, 0.68) 44%,
    rgba(20, 20, 20, 0.18) 100%
  );
}

.billboard-vignette-bottom {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    0deg,
    #141414 0%,
    rgba(20, 20, 20, 0.65) 26%,
    rgba(20, 20, 20, 0) 60%
  );
}

.billboard-content {
  position: relative;
  z-index: 3;
  max-width: 600px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.billboard-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 3px;
  color: #d4d4d4;

  .n-mark {
    color: var(--nf-red);
    font-size: 18px;
    font-weight: 900;
    letter-spacing: 0;
  }
}

.billboard-title {
  margin: 0;
  font-size: clamp(32px, 4.2vw, 56px);
  font-weight: 800;
  line-height: 1.08;
  letter-spacing: -0.02em;
  color: #ffffff;
  text-shadow: 0 4px 24px rgba(0, 0, 0, 0.7);
}

.billboard-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.match-score {
  color: var(--nf-green);
  font-size: 15px;
  font-weight: 700;
}

.meta-box {
  padding: 1px 7px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  color: #e5e5e5;
  letter-spacing: 0.4px;

  &.new {
    border-color: var(--nf-red);
    background: var(--nf-red);
    color: #fff;
  }
}

.billboard-desc {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.82);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
}

.billboard-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 8px;
}

.btn-play {
  height: 44px;
  padding: 0 26px;
  border: none;
  border-radius: 4px;
  background: #ffffff;
  color: #000000;
  font-size: 15px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  transition: background 0.16s ease, transform 0.16s ease;

  svg {
    width: 18px;
    height: 18px;
  }

  &:hover {
    background: rgba(255, 255, 255, 0.82);
  }
}

.btn-info {
  height: 44px;
  padding: 0 22px;
  border: none;
  border-radius: 4px;
  background: rgba(109, 109, 110, 0.65);
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: background 0.16s ease;

  svg {
    width: 18px;
    height: 18px;
  }

  &:hover {
    background: rgba(109, 109, 110, 0.45);
  }
}

.billboard-poster-stage {
  position: relative;
  z-index: 3;
  width: 220px;
  aspect-ratio: 2 / 3;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 28px 64px rgba(0, 0, 0, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.14);
  cursor: pointer;
  transition: transform 0.3s ease;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &:hover {
    transform: scale(1.03);
  }
}

.nf-browse {
  position: relative;
  z-index: 4;
  margin-top: -28px;
  padding: 0 4%;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.browse-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px;
}

.browse-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: #e5e5e5;
}

.genre-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
}

.genre-tab {
  flex-shrink: 0;
  padding: 6px 14px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.04);
  color: #b3b3b3;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.16s ease;

  &:hover {
    color: #fff;
    border-color: rgba(255, 255, 255, 0.3);
  }

  &.active {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
    font-weight: 700;
  }
}

.poster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(172px, 1fr));
  gap: 14px;
}

.poster-skeleton {
  aspect-ratio: 2 / 3;
  border-radius: 4px;
  background: linear-gradient(110deg, #1c1c1c 8%, #282828 18%, #1c1c1c 33%);
  background-size: 200% 100%;
  animation: shimmer 1.3s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.poster-tile {
  cursor: pointer;
  border-radius: 4px;
  overflow: hidden;
  background: #181818;
  transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.25s ease;

  &:hover {
    transform: scale(1.06);
    z-index: 5;
    box-shadow: 0 20px 44px rgba(0, 0, 0, 0.82);

    .tile-overlay {
      opacity: 1;
    }
  }
}

.tile-frame {
  position: relative;
  aspect-ratio: 2 / 3;
  background: #1c1c1c;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.tile-score {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 2px 6px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.78);
  color: var(--nf-green);
  font-size: 11px;
  font-weight: 700;
}

.tile-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.94) 0%,
    rgba(0, 0, 0, 0.35) 55%,
    rgba(0, 0, 0, 0.15) 100%
  );
  opacity: 0;
  transition: opacity 0.2s ease;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 12px;
}

.tile-play-circle {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  color: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);

  svg {
    width: 18px;
    height: 18px;
    margin-left: 2px;
  }
}

.tile-bottom {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tile-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tile-sub {
  font-size: 11px;
  color: #b3b3b3;
}

.nf-empty {
  padding: 72px 20px;
  text-align: center;
  color: #8c8c8c;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

@media (max-width: 900px) {
  .nf-billboard {
    height: auto;
    min-height: 420px;
    padding: 124px 16px 48px;
  }
  .billboard-poster-stage {
    display: none;
  }
  .nf-browse {
    margin-top: 0;
    padding: 0 16px;
  }
  .poster-grid {
    grid-template-columns: repeat(auto-fill, minmax(126px, 1fr));
    gap: 10px;
  }
}
</style>
