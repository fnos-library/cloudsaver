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
          <span>{{ activeChannelLabel }}</span>
        </div>

        <h1 class="billboard-title">{{ heroItem.title }}</h1>

        <div class="billboard-meta">
          <span v-if="heroItem.rate" class="match-score">豆瓣 {{ heroItem.rate }} 分</span>
          <span class="meta-box">4K / HDR</span>
          <span class="meta-box">百度网盘直下</span>
        </div>

        <p v-if="heroCastLine" class="billboard-cast">{{ heroCastLine }}</p>
        <p v-else class="billboard-desc">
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

      <div class="billboard-poster-stage" @click="searchMovie(heroItem)">
        <img :src="posterUrl(heroItem.cover)" :alt="heroItem.title" />
      </div>
    </section>

    <div class="nf-content">
      <!-- Netflix Horizontal Carousels (shown on 首页 when no sub-filters are active) -->
      <section v-if="showHomeRows" class="nf-rows">
        <div v-for="row in homeRows" :key="row.key" class="nf-row">
          <div class="row-head">
            <h2>{{ row.title }}</h2>
            <button class="row-more" @click="jumpToRow(row)">查看全部 ›</button>
          </div>

          <div class="row-scroller">
            <article
              v-for="item in row.items"
              :key="row.key + '-' + item.id"
              class="row-tile"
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
      </section>

      <!-- Multi-Dimensional Netflix Dark Filter Bar -->
      <section class="filter-panel">
        <div class="filter-panel-head">
          <div class="filter-title-group">
            <h2>{{ selectedChannel ? `${selectedChannel}片库` : "分类片库探索" }}</h2>
            <span class="filter-summary">
              已加载 {{ items.length }} 部
              <template v-if="hasActiveFilter"> · 已启用筛选</template>
            </span>
          </div>

          <div class="filter-controls">
            <select v-model="selectedSort" class="nf-select" @change="resetAndFetch">
              <option v-for="s in sortOptions" :key="s.value" :value="s.value">
                排序：{{ s.label }}
              </option>
            </select>

            <select v-model="selectedRange" class="nf-select" @change="resetAndFetch">
              <option v-for="r in rangeOptions" :key="r.value" :value="r.value">
                评分：{{ r.label }}
              </option>
            </select>

            <button v-if="hasActiveFilter" class="btn-reset" @click="resetFilters">
              重置筛选
            </button>
          </div>
        </div>

        <!-- 频道 -->
        <div class="filter-row">
          <span class="filter-label">频道</span>
          <div class="filter-options">
            <button
              v-for="ch in channelOptions"
              :key="ch.value"
              class="f-pill"
              :class="{ active: selectedChannel === ch.value }"
              @click="selectChannel(ch.value)"
            >
              {{ ch.label }}
            </button>
          </div>
        </div>

        <!-- 类型 -->
        <div class="filter-row">
          <span class="filter-label">类型</span>
          <div class="filter-options">
            <button
              v-for="g in genreOptions"
              :key="g"
              class="f-pill"
              :class="{ active: selectedGenre === (g === '全部' ? '' : g) }"
              @click="selectGenre(g === '全部' ? '' : g)"
            >
              {{ g }}
            </button>
          </div>
        </div>

        <!-- 年代 -->
        <div class="filter-row">
          <span class="filter-label">年代</span>
          <div class="filter-options">
            <button
              v-for="y in yearOptions"
              :key="y.label"
              class="f-pill"
              :class="{ active: selectedYear === y.value }"
              @click="selectYear(y.value)"
            >
              {{ y.label }}
            </button>
          </div>
        </div>

        <!-- 地区 -->
        <div class="filter-row">
          <span class="filter-label">地区</span>
          <div class="filter-options">
            <button
              v-for="c in countryOptions"
              :key="c"
              class="f-pill"
              :class="{ active: selectedCountry === (c === '全部' ? '' : c) }"
              @click="selectCountry(c === '全部' ? '' : c)"
            >
              {{ c }}
            </button>
          </div>
        </div>
      </section>

      <!-- Loading Skeletons -->
      <div v-if="loading && items.length === 0" class="poster-grid">
        <div v-for="n in 14" :key="n" class="poster-skeleton"></div>
      </div>

      <!-- Empty -->
      <div v-else-if="!loading && items.length === 0" class="nf-empty">
        <p>当前筛选条件下没有找到影片，试试放宽年代或地区条件</p>
        <button class="btn-info" @click="resetFilters">重置筛选</button>
      </div>

      <!-- Poster Wall -->
      <div v-else class="poster-grid">
        <article
          v-for="item in items"
          :key="item.id + '-' + item.title"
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
                <span class="tile-sub">
                  {{ item.casts && item.casts.length ? item.casts.slice(0, 2).join(" / ") : "检索百度网盘" }}
                </span>
              </div>
            </div>
          </div>
        </article>
      </div>

      <!-- Load More Pagination -->
      <div v-if="items.length > 0" class="load-more-wrap">
        <button
          v-if="hasMore"
          class="btn-load-more"
          :disabled="loadingMore"
          @click="loadMore"
        >
          {{ loadingMore ? "正在加载更多影片..." : "加载更多影片" }}
        </button>
        <span v-else class="no-more-text">已展示全部匹配影片</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { doubanApi, type DiscoverItem } from "@/api/douban";

interface HomeRow {
  key: string;
  title: string;
  channel: string;
  country?: string;
  sort?: "U" | "S" | "R" | "T";
  items: DiscoverItem[];
}

const channelOptions = [
  { label: "全部", value: "" },
  { label: "电影", value: "电影" },
  { label: "剧集", value: "电视剧" },
  { label: "动漫", value: "动漫" },
  { label: "综艺", value: "综艺" },
  { label: "纪录片", value: "纪录片" },
];

const genreOptions = [
  "全部",
  "剧情",
  "科幻",
  "动作",
  "喜剧",
  "爱情",
  "冒险",
  "奇幻",
  "动画",
  "恐怖",
  "惊悚",
  "战争",
  "犯罪",
  "悬疑",
  "灾难",
  "古装",
  "武侠",
  "家庭",
  "历史",
  "音乐",
  "传记",
  "运动",
  "青春",
  "治愈",
];

const yearOptions = [
  { label: "全部", value: "" },
  { label: "近三年", value: "2024,2026" },
  { label: "2026", value: "2026,2026" },
  { label: "2025", value: "2025,2025" },
  { label: "2024", value: "2024,2024" },
  { label: "2023", value: "2023,2023" },
  { label: "2022", value: "2022,2022" },
  { label: "2021", value: "2021,2021" },
  { label: "2020", value: "2020,2020" },
  { label: "10年代", value: "2010,2019" },
  { label: "00年代", value: "2000,2009" },
  { label: "90年代", value: "1990,1999" },
  { label: "80年代", value: "1980,1989" },
  { label: "更早", value: "1900,1979" },
];

const countryOptions = [
  "全部",
  "中国大陆",
  "中国香港",
  "中国台湾",
  "美国",
  "日本",
  "韩国",
  "英国",
  "法国",
  "德国",
  "印度",
  "泰国",
  "俄罗斯",
  "加拿大",
  "意大利",
  "西班牙",
  "澳大利亚",
];

const sortOptions = [
  { label: "近期热门", value: "U" as const },
  { label: "评分最高", value: "S" as const },
  { label: "最新上映", value: "R" as const },
  { label: "标记最多", value: "T" as const },
];

const rangeOptions = [
  { label: "全部评分", value: "0,10" },
  { label: "7 分以上", value: "7,10" },
  { label: "8 分以上", value: "8,10" },
  { label: "9 分以上", value: "9,10" },
];

const router = useRouter();
const route = useRoute();

const selectedChannel = ref("");
const selectedGenre = ref("");
const selectedYear = ref("");
const selectedCountry = ref("");
const selectedSort = ref<"U" | "S" | "R" | "T">("U");
const selectedRange = ref("0,10");

const items = ref<DiscoverItem[]>([]);
const loading = ref(false);
const loadingMore = ref(false);
const hasMore = ref(true);
const PAGE_SIZE = 30;

const homeRows = ref<HomeRow[]>([]);

const hasActiveFilter = computed(
  () =>
    Boolean(selectedGenre.value) ||
    Boolean(selectedYear.value) ||
    Boolean(selectedCountry.value) ||
    selectedSort.value !== "U" ||
    selectedRange.value !== "0,10"
);

const showHomeRows = computed(
  () => !selectedChannel.value && !hasActiveFilter.value && homeRows.value.length > 0
);

const heroItem = computed(() => items.value[0] || homeRows.value[0]?.items[0] || null);

const activeChannelLabel = computed(() => {
  if (selectedChannel.value) return `DOUBAN · ${selectedChannel.value}`;
  return "DOUBAN · 精选推荐";
});

const heroCastLine = computed(() => {
  const h = heroItem.value;
  if (!h) return "";
  const parts: string[] = [];
  if (h.directors && h.directors.length) parts.push(`导演：${h.directors.slice(0, 2).join(" / ")}`);
  if (h.casts && h.casts.length) parts.push(`主演：${h.casts.slice(0, 4).join(" / ")}`);
  return parts.join("   ·   ");
});

const posterUrl = (raw?: string) => {
  if (!raw) return "";
  return `/api/douban/image?url=${encodeURIComponent(raw)}`;
};

const fetchDiscover = async (append = false) => {
  if (append) {
    loadingMore.value = true;
  } else {
    loading.value = true;
  }
  try {
    const start = append ? items.value.length : 0;
    const list = await doubanApi.discover({
      sort: selectedSort.value,
      range: selectedRange.value,
      tags: selectedChannel.value || "电影",
      genres: selectedGenre.value,
      countries: selectedCountry.value,
      year_range: selectedYear.value,
      start,
      limit: PAGE_SIZE,
    });
    if (append) {
      const seen = new Set(items.value.map((i) => i.id));
      const fresh = list.filter((i) => !seen.has(i.id));
      items.value = [...items.value, ...fresh];
    } else {
      items.value = list;
    }
    hasMore.value = list.length >= PAGE_SIZE;
  } catch {
    if (!append) items.value = [];
    hasMore.value = false;
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
};

const loadHomeRows = async () => {
  const specs = [
    { key: "hot-movies", title: "近期热门电影", channel: "电影", sort: "U" as const },
    {
      key: "hot-cn-tv",
      title: "热门国产剧",
      channel: "电视剧",
      country: "中国大陆",
      sort: "U" as const,
    },
    { key: "top-rated", title: "豆瓣高分佳片", channel: "电影", sort: "S" as const },
    { key: "hot-anime", title: "热门动画番剧", channel: "动漫", sort: "U" as const },
  ];
  const results = await Promise.all(
    specs.map(async (s) => {
      try {
        const list = await doubanApi.discover({
          tags: s.channel,
          countries: s.country || "",
          sort: s.sort,
          range: s.sort === "S" ? "8,10" : "0,10",
          start: 0,
          limit: 16,
        });
        return { ...s, items: list };
      } catch {
        return { ...s, items: [] };
      }
    })
  );
  homeRows.value = results.filter((r) => r.items.length > 0);
};

const resetAndFetch = () => {
  hasMore.value = true;
  fetchDiscover(false);
};

const selectChannel = (ch: string) => {
  selectedChannel.value = ch;
  router.replace({ path: "/douban", query: ch ? { channel: ch } : {} });
  resetAndFetch();
};

const selectGenre = (g: string) => {
  selectedGenre.value = g;
  resetAndFetch();
};

const selectYear = (y: string) => {
  selectedYear.value = y;
  resetAndFetch();
};

const selectCountry = (c: string) => {
  selectedCountry.value = c;
  resetAndFetch();
};

const resetFilters = () => {
  selectedGenre.value = "";
  selectedYear.value = "";
  selectedCountry.value = "";
  selectedSort.value = "U";
  selectedRange.value = "0,10";
  resetAndFetch();
};

const jumpToRow = (row: HomeRow) => {
  selectedChannel.value = row.channel;
  selectedCountry.value = row.country || "";
  selectedSort.value = row.sort || "U";
  selectedRange.value = row.sort === "S" ? "8,10" : "0,10";
  router.replace({ path: "/douban", query: { channel: row.channel } });
  resetAndFetch();
};

const loadMore = () => {
  if (loadingMore.value || !hasMore.value) return;
  fetchDiscover(true);
};

const searchMovie = (item: DiscoverItem) => {
  router.push({
    path: "/resource",
    query: {
      q: item.title,
      cover: item.cover || "",
      rate: item.rate || "",
      doubanUrl: item.url || "",
      category: selectedChannel.value || "精选推荐",
    },
  });
};

watch(
  () => route.query.channel,
  (val) => {
    const ch = typeof val === "string" ? val : "";
    if (ch !== selectedChannel.value) {
      selectedChannel.value = ch;
      resetAndFetch();
    }
  }
);

onMounted(() => {
  selectedChannel.value = typeof route.query.channel === "string" ? route.query.channel : "";
  fetchDiscover(false);
  loadHomeRows();
});
</script>

<style scoped lang="scss">
.nf-home {
  width: 100%;
  padding-bottom: 72px;
}

.nf-billboard {
  position: relative;
  width: 100%;
  min-height: 500px;
  height: 60vh;
  max-height: 640px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: 104px 4% 64px;
  background: #0b0b0b;
}

.billboard-backdrop {
  position: absolute;
  inset: -24px;
  background-size: cover;
  background-position: center 22%;
  filter: blur(18px) saturate(1.2) brightness(0.46);
  transform: scale(1.06);
}

.billboard-vignette-left {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    rgba(20, 20, 20, 0.96) 0%,
    rgba(20, 20, 20, 0.68) 45%,
    rgba(20, 20, 20, 0.16) 100%
  );
}

.billboard-vignette-bottom {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    0deg,
    #141414 0%,
    rgba(20, 20, 20, 0.68) 26%,
    rgba(20, 20, 20, 0) 62%
  );
}

.billboard-content {
  position: relative;
  z-index: 3;
  max-width: 620px;
  display: flex;
  flex-direction: column;
  gap: 12px;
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
  font-size: clamp(32px, 4vw, 52px);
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
}

.billboard-cast,
.billboard-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.8);
}

.billboard-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 6px;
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

  svg {
    width: 18px;
    height: 18px;
  }
  &:hover {
    background: rgba(255, 255, 255, 0.84);
  }
}

.btn-info {
  height: 44px;
  padding: 0 22px;
  border: none;
  border-radius: 4px;
  background: rgba(109, 109, 110, 0.62);
  color: #ffffff;
  font-size: 15px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;

  svg {
    width: 18px;
    height: 18px;
  }
  &:hover {
    background: rgba(109, 109, 110, 0.42);
  }
}

.billboard-poster-stage {
  position: relative;
  z-index: 3;
  width: 210px;
  aspect-ratio: 2 / 3;
  border-radius: 6px;
  overflow: hidden;
  box-shadow: 0 28px 64px rgba(0, 0, 0, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.14);
  cursor: pointer;
  transition: transform 0.28s ease;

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

.nf-content {
  position: relative;
  z-index: 4;
  margin-top: -22px;
  padding: 0 4%;
  display: flex;
  flex-direction: column;
  gap: 32px;
}

/* Netflix Horizontal Rows */
.nf-rows {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.nf-row {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.row-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;

  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: #e5e5e5;
  }
}

.row-more {
  border: none;
  background: transparent;
  color: #8c8c8c;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    color: #ffffff;
  }
}

.row-scroller {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 6px 2px 12px;
  scroll-snap-type: x proximity;
}

.row-tile {
  flex: 0 0 162px;
  scroll-snap-align: start;
  cursor: pointer;
  border-radius: 4px;
  overflow: hidden;
  background: #181818;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease;

  &:hover {
    transform: scale(1.06);
    z-index: 5;
    box-shadow: 0 18px 40px rgba(0, 0, 0, 0.8);

    .tile-overlay {
      opacity: 1;
    }
  }
}

/* Netflix Dark Multi-Dimensional Filter Panel */
.filter-panel {
  padding: 20px 22px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.filter-title-group {
  display: flex;
  align-items: baseline;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    color: #ffffff;
  }
}

.filter-summary {
  font-size: 12px;
  color: #8c8c8c;
}

.filter-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.nf-select {
  height: 32px;
  padding: 0 10px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #111111;
  color: #e5e5e5;
  font-size: 12px;
  outline: none;
  cursor: pointer;

  &:focus {
    border-color: #ffffff;
  }
}

.btn-reset {
  height: 32px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(229, 9, 20, 0.55);
  background: rgba(229, 9, 20, 0.14);
  color: #fca5a5;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--nf-red);
    color: #fff;
  }
}

.filter-row {
  display: grid;
  grid-template-columns: 48px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 4px 0;
}

.filter-label {
  font-size: 12px;
  font-weight: 600;
  color: #737373;
  letter-spacing: 0.5px;
}

.filter-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.f-pill {
  padding: 4px 11px;
  border-radius: 3px;
  border: 1px solid transparent;
  background: transparent;
  color: #b3b3b3;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.14s ease;

  &:hover {
    color: #ffffff;
    background: rgba(255, 255, 255, 0.07);
  }

  &.active {
    background: #ffffff;
    color: #000000;
    font-weight: 700;
  }
}

/* Poster Grid */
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
  background: rgba(0, 0, 0, 0.8);
  color: var(--nf-green);
  font-size: 11px;
  font-weight: 700;
}

.tile-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    to top,
    rgba(0, 0, 0, 0.95) 0%,
    rgba(0, 0, 0, 0.35) 55%,
    rgba(0, 0, 0, 0.14) 100%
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
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  color: #000;
  display: flex;
  align-items: center;
  justify-content: center;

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
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.load-more-wrap {
  display: flex;
  justify-content: center;
  padding-top: 8px;
}

.btn-load-more {
  height: 42px;
  padding: 0 36px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.06);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s;

  &:hover:not(:disabled) {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.no-more-text {
  font-size: 13px;
  color: #737373;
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
    min-height: 400px;
    padding: 124px 16px 44px;
  }
  .billboard-poster-stage {
    display: none;
  }
  .nf-content {
    margin-top: 0;
    padding: 0 16px;
  }
  .filter-row {
    grid-template-columns: 1fr;
    gap: 6px;
  }
  .poster-grid {
    grid-template-columns: repeat(auto-fill, minmax(126px, 1fr));
    gap: 10px;
  }
  .row-tile {
    flex: 0 0 132px;
  }
}
</style>
