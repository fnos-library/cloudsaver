<template>
  <div class="discover-page">
    <!-- Netflix-style Cinematic Hero Spotlight -->
    <section v-if="heroItem" class="hero-banner">
      <div
        class="hero-bg"
        :style="{ backgroundImage: `url(${posterUrl(heroItem.cover)})` }"
      ></div>
      <div class="hero-overlay"></div>

      <div class="hero-content">
        <div class="hero-poster-wrap">
          <img
            :src="posterUrl(heroItem.cover)"
            :alt="heroItem.title"
            class="hero-poster"
            loading="eager"
          />
        </div>

        <div class="hero-meta">
          <div class="hero-badges">
            <span class="badge-featured">🔥 豆瓣{{ activeTab.label }}</span>
            <span v-if="heroItem.rate" class="badge-rating">★ {{ heroItem.rate }}</span>
            <span v-if="heroItem.is_new" class="badge-new">NEW</span>
          </div>

          <h1 class="hero-title">{{ heroItem.title }}</h1>
          <p class="hero-desc">
            一键通过本地 PanSou 聚合检索百度网盘高清片源，直接转存并通过容器内 BaiduPCS-Go 高速下载至 NAS 媒体库。
          </p>

          <div class="hero-actions">
            <button class="btn-netflix" @click="searchMovie(heroItem)">
              ▶ 搜索百度网盘资源
            </button>
            <a
              v-if="heroItem.url"
              :href="heroItem.url"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-glass"
            >
              豆瓣详情 ↗
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- Jellyseerr-style Category Pill Bar -->
    <section class="category-bar">
      <button
        v-for="tab in categories"
        :key="tab.key"
        class="cat-pill"
        :class="{ active: activeTab.key === tab.key }"
        @click="selectCategory(tab)"
      >
        {{ tab.label }}
      </button>
    </section>

    <!-- Loading Skeleton -->
    <div v-if="loading" class="poster-grid">
      <div v-for="n in 12" :key="n" class="poster-skeleton"></div>
    </div>

    <!-- Empty State -->
    <div v-else-if="items.length === 0" class="empty-box">
      <div class="empty-icon">🎞️</div>
      <div class="empty-title">暂时没有获取到豆瓣片单</div>
      <button class="btn-glass" @click="loadCategory(activeTab)">重新加载</button>
    </div>

    <!-- Cinematic Poster Grid -->
    <section v-else class="poster-grid">
      <article
        v-for="item in items"
        :key="item.id"
        class="poster-card"
        @click="searchMovie(item)"
      >
        <div class="poster-media">
          <img
            :src="posterUrl(item.cover)"
            :alt="item.title"
            class="poster-img"
            loading="lazy"
          />
          <div class="poster-top-tags">
            <span v-if="item.is_new" class="pill-new">新</span>
            <span v-if="item.rate" class="pill-rate">★ {{ item.rate }}</span>
          </div>
          <div class="poster-hover-cta">
            <span class="cta-chip">🔍 搜百度网盘</span>
          </div>
          <div class="poster-gradient">
            <h3 class="poster-title" :title="item.title">{{ item.title }}</h3>
          </div>
        </div>
      </article>
    </section>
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
  { key: "tv-cn", label: "热门国产剧", type: "tv", tag: "国产剧" },
  { key: "tv-us", label: "热门欧美剧", type: "tv", tag: "美剧" },
  { key: "tv-kr", label: "热门韩剧", type: "tv", tag: "韩剧" },
  { key: "tv-jp", label: "热门日剧", type: "tv", tag: "日剧" },
  { key: "tv-anime", label: "热门动画", type: "tv", tag: "日本动画" },
  { key: "tv-show", label: "热门综艺", type: "tv", tag: "综艺" },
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
      page_limit: 40,
      page_start: 0,
    });
    const list = Array.isArray(res) ? res : res?.data || [];
    items.value = list;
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
.discover-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.hero-banner {
  position: relative;
  border-radius: 20px;
  overflow: hidden;
  min-height: 310px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131c2e;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}

.hero-bg {
  position: absolute;
  inset: -20px;
  background-size: cover;
  background-position: center 25%;
  filter: blur(26px) saturate(1.35) brightness(0.42);
  transform: scale(1.08);
}

.hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    95deg,
    rgba(11, 15, 25, 0.94) 0%,
    rgba(11, 15, 25, 0.72) 55%,
    rgba(11, 15, 25, 0.35) 100%
  );
}

.hero-content {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 28px;
  padding: 28px 34px;
}

.hero-poster-wrap {
  flex-shrink: 0;
  width: 170px;
  aspect-ratio: 2 / 3;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 18px 36px rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.14);
}

.hero-poster {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.hero-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.hero-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.badge-featured {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(99, 102, 241, 0.25);
  border: 1px solid rgba(129, 140, 248, 0.4);
  color: #c7d2fe;
}

.badge-rating {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
  background: rgba(245, 158, 11, 0.2);
  border: 1px solid rgba(245, 158, 11, 0.45);
  color: #fcd34d;
}

.badge-new {
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  background: var(--cs-red);
  color: #fff;
}

.hero-title {
  margin: 0;
  font-size: 34px;
  font-weight: 800;
  letter-spacing: -0.5px;
  color: #fff;
  line-height: 1.2;
}

.hero-desc {
  margin: 0;
  max-width: 580px;
  color: #cbd5e1;
  font-size: 14px;
  line-height: 1.65;
}

.hero-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 6px;
}

.btn-netflix {
  height: 44px;
  padding: 0 24px;
  border: none;
  border-radius: 10px;
  background: var(--cs-red);
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(229, 9, 20, 0.4);
  transition: all 0.2s;

  &:hover {
    background: var(--cs-red-hover);
    transform: translateY(-1px);
  }
}

.btn-glass {
  height: 44px;
  padding: 0 20px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.08);
  color: #f8fafc;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    background: rgba(255, 255, 255, 0.15);
  }
}

.category-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.cat-pill {
  flex-shrink: 0;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid var(--cs-border);
  background: rgba(255, 255, 255, 0.04);
  color: var(--cs-text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s;

  &:hover {
    background: rgba(255, 255, 255, 0.09);
    color: #fff;
  }

  &.active {
    background: var(--cs-indigo);
    border-color: var(--cs-indigo);
    color: #fff;
    box-shadow: 0 6px 18px rgba(99, 102, 241, 0.35);
  }
}

.poster-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  gap: 18px;
}

.poster-skeleton {
  aspect-ratio: 2 / 3;
  border-radius: 14px;
  background: linear-gradient(
    110deg,
    rgba(255, 255, 255, 0.04) 8%,
    rgba(255, 255, 255, 0.09) 18%,
    rgba(255, 255, 255, 0.04) 33%
  );
  background-size: 200% 100%;
  animation: shimmer 1.4s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.poster-card {
  cursor: pointer;
  border-radius: 14px;
  overflow: hidden;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  transition:
    transform 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.24s ease,
    border-color 0.24s ease;

  &:hover {
    transform: translateY(-6px) scale(1.02);
    border-color: rgba(129, 140, 248, 0.55);
    box-shadow: 0 18px 36px rgba(0, 0, 0, 0.55);

    .poster-hover-cta {
      opacity: 1;
      transform: translateY(0);
    }
    .poster-img {
      transform: scale(1.06);
    }
  }
}

.poster-media {
  position: relative;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  background: #0f172a;
}

.poster-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.35s ease;
}

.poster-top-tags {
  position: absolute;
  top: 8px;
  left: 8px;
  right: 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  pointer-events: none;
}

.pill-new {
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 800;
  background: var(--cs-red);
  color: #fff;
}

.pill-rate {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: rgba(11, 15, 25, 0.78);
  backdrop-filter: blur(8px);
  color: #fbbf24;
  border: 1px solid rgba(251, 191, 36, 0.35);
}

.poster-hover-cta {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(11, 15, 25, 0.45);
  opacity: 0;
  transform: translateY(6px);
  transition: all 0.22s ease;
}

.cta-chip {
  padding: 8px 14px;
  border-radius: 999px;
  background: var(--cs-red);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  box-shadow: 0 6px 18px rgba(229, 9, 20, 0.5);
}

.poster-gradient {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 28px 12px 10px;
  background: linear-gradient(to top, rgba(8, 12, 22, 0.96) 0%, rgba(8, 12, 22, 0.55) 60%, transparent 100%);
}

.poster-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.empty-box {
  padding: 64px 20px;
  text-align: center;
  border-radius: 16px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.empty-icon {
  font-size: 40px;
}

.empty-title {
  color: var(--cs-text-secondary);
  font-size: 15px;
}

@media (max-width: 720px) {
  .hero-content {
    flex-direction: column;
    align-items: flex-start;
    padding: 20px;
    gap: 16px;
  }
  .hero-poster-wrap {
    width: 120px;
  }
  .hero-title {
    font-size: 24px;
  }
  .poster-grid {
    grid-template-columns: repeat(auto-fill, minmax(136px, 1fr));
    gap: 12px;
  }
}
</style>
