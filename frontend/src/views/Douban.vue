<template>
  <div class="nf-home">
    <!-- ========== 首页模式（纯奈飞：Hero Billboard + 横向推荐行，不出分类） ========== -->
    <template v-if="!selectedChannel">
      <section v-if="homeHero" class="nf-billboard">
        <div
          class="billboard-backdrop"
          :style="{ backgroundImage: `url(${posterUrl(homeHero.cover)})` }"
        ></div>
        <div class="billboard-vignette-left"></div>
        <div class="billboard-vignette-bottom"></div>

        <div class="billboard-content">
          <div class="billboard-kicker">
            <span class="n-mark">N</span>
            <span>DOUBAN · 精选推荐</span>
          </div>

          <h1 class="billboard-title">{{ homeHero.title }}</h1>

          <div class="billboard-meta">
            <span v-if="homeHero.rate" class="match-score">豆瓣 {{ homeHero.rate }} 分</span>
            <span v-if="heroJellyfin" class="in-lib-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
                <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>已在片库</span>
            </span>
            <span class="meta-box">百度网盘直下</span>
          </div>

          <p v-if="heroCastLine" class="billboard-cast">{{ heroCastLine }}</p>
          <p v-else class="billboard-desc">
            本地 PanSou 聚合检索百度网盘片源，一键验活转存，容器内 BaiduPCS-Go 高速下载至飞牛 NAS 媒体库。
          </p>

          <div class="billboard-actions">
            <a
              v-if="heroJellyfin"
              :href="resolveJellyfinUrl(heroJellyfin.playUrl)"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-jellyfin-play"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>在 Jellyfin 播放</span>
            </a>

            <button class="btn-play" @click="searchMovie(homeHero)">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>搜索百度片源</span>
            </button>

            <button
              type="button"
              class="btn-info"
              :class="{ 'is-watched': isInWatchlist(homeHero.title) }"
              @click="toggleWatchlist(homeHero)"
            >
              <svg
                v-if="isInWatchlist(homeHero.title)"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.4"
              >
                <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
                <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
              </svg>
              <span>{{ isInWatchlist(homeHero.title) ? "已想看" : "想看" }}</span>
            </button>

            <a
              v-if="homeHero.url"
              :href="homeHero.url"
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

        <div class="billboard-poster-stage" @click="searchMovie(homeHero)">
          <img :src="posterUrl(homeHero.cover)" :alt="homeHero.title" />
        </div>
      </section>

      <div class="nf-content" :class="{ 'no-hero': !homeHero }">
        <!-- Jellyfin Home Rows: 继续观看 & 片库最新入库 -->
        <section v-if="jellyfinResume.length > 0 || jellyfinLatest.length > 0" class="nf-rows jf-home-rows">
          <div v-if="jellyfinResume.length > 0" class="nf-row">
            <div class="row-head">
              <h2>继续观看</h2>
              <a
                :href="resolveJellyfinUrl('/jellyfin')"
                target="_blank"
                rel="noopener noreferrer"
                class="row-more"
              >
                打开 Jellyfin ›
              </a>
            </div>
            <div class="row-carousel">
              <button
                type="button"
                class="carousel-arrow left"
                aria-label="向左滚动"
                @click="scrollRow('jf-resume', -1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="15 18 9 12 15 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <div :ref="(el) => setRowScrollerRef('jf-resume', el)" class="row-scroller">
                <a
                  v-for="item in jellyfinResume"
                  :key="'resume-' + item.id"
                  :href="resolveJellyfinUrl(item.playUrl)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="row-tile jf-tile"
                >
                  <div class="tile-frame">
                    <img :src="item.imageUrl" :alt="item.name" loading="lazy" />
                    <span class="tile-in-lib">
                      <svg viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="6 4 20 12 6 20 6 4" />
                      </svg>
                      <span>继续播放</span>
                    </span>
                    <div class="tile-overlay">
                      <div class="tile-play-circle">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="6 4 20 12 6 20 6 4" />
                        </svg>
                      </div>
                    </div>
                    <div class="jf-progress-track">
                      <div
                        class="jf-progress-fill"
                        :style="{ width: `${Math.min(100, Math.max(2, item.progressPercent || 0))}%` }"
                      ></div>
                    </div>
                  </div>
                  <div class="tile-caption">
                    <h3 class="caption-title" :title="item.seriesName || item.name">
                      {{ item.seriesName || item.name }}
                    </h3>
                    <p class="caption-meta">
                      {{ item.episodeTitle || (item.year ? String(item.year) : "Jellyfin 媒体库") }}
                    </p>
                  </div>
                </a>
              </div>
              <button
                type="button"
                class="carousel-arrow right"
                aria-label="向右滚动"
                @click="scrollRow('jf-resume', 1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="9 18 15 12 9 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>

          <div v-if="jellyfinLatest.length > 0" class="nf-row">
            <div class="row-head">
              <h2>片库最新入库</h2>
              <a
                :href="resolveJellyfinUrl('/jellyfin')"
                target="_blank"
                rel="noopener noreferrer"
                class="row-more"
              >
                进入片库 ›
              </a>
            </div>
            <div class="row-carousel">
              <button
                type="button"
                class="carousel-arrow left"
                aria-label="向左滚动"
                @click="scrollRow('jf-latest', -1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="15 18 9 12 15 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
              <div :ref="(el) => setRowScrollerRef('jf-latest', el)" class="row-scroller">
                <a
                  v-for="item in jellyfinLatest"
                  :key="'latest-' + item.id"
                  :href="resolveJellyfinUrl(item.playUrl)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="row-tile jf-tile"
                >
                  <div class="tile-frame">
                    <img :src="item.imageUrl" :alt="item.name" loading="lazy" />
                    <span class="tile-in-lib">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8">
                        <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                      <span>已在片库</span>
                    </span>
                    <div class="tile-overlay">
                      <div class="tile-play-circle">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="6 4 20 12 6 20 6 4" />
                        </svg>
                      </div>
                    </div>
                  </div>
                  <div class="tile-caption">
                    <h3 class="caption-title" :title="item.name">{{ item.name }}</h3>
                    <p class="caption-meta">
                      {{ item.year ? `${item.year} · ` : "" }}{{ item.type === "Series" ? "剧集" : "电影" }}
                    </p>
                  </div>
                </a>
              </div>
              <button
                type="button"
                class="carousel-arrow right"
                aria-label="向右滚动"
                @click="scrollRow('jf-latest', 1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="9 18 15 12 9 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </section>

        <div v-if="homeLoading && homeRows.length === 0" class="rows-skeleton">
          <div v-for="r in 3" :key="r" class="row-skel-group">
            <div class="row-skel-title"></div>
            <div class="poster-grid">
              <div v-for="n in 7" :key="n" class="poster-skeleton"></div>
            </div>
          </div>
        </div>

        <section v-else class="nf-rows">
          <div v-for="row in homeRows" :key="row.key" class="nf-row">
            <div class="row-head">
              <h2>{{ row.title }}</h2>
              <button class="row-more" @click="jumpToRow(row)">查看全部 ›</button>
            </div>

            <div class="row-carousel">
              <button
                type="button"
                class="carousel-arrow left"
                aria-label="向左滚动"
                @click="scrollRow(row.key, -1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="15 18 9 12 15 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>

              <div
                :ref="(el) => setRowScrollerRef(row.key, el)"
                class="row-scroller"
              >
                <article
                  v-for="item in row.items"
                  :key="row.key + '-' + item.id"
                  class="row-tile"
                  @click="openDetail(item)"
                >
                  <div class="tile-frame">
                    <img :src="posterUrl(item.cover)" :alt="item.title" loading="lazy" />
                    <span v-if="getJellyfinItem(item.title)" class="tile-in-lib">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8">
                        <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                      </svg>
                      <span>已在片库</span>
                    </span>
                    <span v-if="item.rate" class="tile-score">{{ item.rate }}</span>
                    <div class="tile-overlay">
                      <div class="tile-play-circle">
                        <svg viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="6 4 20 12 6 20 6 4" />
                        </svg>
                      </div>
                      <div class="tile-bottom">
                        <div class="tile-btn-row">
                          <a
                            v-if="getJellyfinItem(item.title)"
                            :href="resolveJellyfinUrl(getJellyfinItem(item.title)?.playUrl)"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="tile-jf-play"
                            @click.stop
                          >
                            <svg viewBox="0 0 24 24" fill="currentColor">
                              <polygon points="6 4 20 12 6 20 6 4" />
                            </svg>
                            <span>播放</span>
                          </a>
                          <button
                            type="button"
                            class="tile-watch-btn"
                            :class="{ active: isInWatchlist(item.title) }"
                            @click.stop="toggleWatchlist(item)"
                          >
                            <svg
                              v-if="isInWatchlist(item.title)"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              stroke-width="2.6"
                            >
                              <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                              <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
                              <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
                            </svg>
                            <span>{{ isInWatchlist(item.title) ? "已想看" : "想看" }}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="tile-caption">
                    <h3 class="caption-title" :title="item.title">{{ item.title }}</h3>
                    <p class="caption-meta" :title="formatItemInfo(item)">
                      {{ formatItemInfo(item) }}
                    </p>
                  </div>
                </article>
              </div>

              <button
                type="button"
                class="carousel-arrow right"
                aria-label="向右滚动"
                @click="scrollRow(row.key, 1)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                  <polyline points="9 18 15 12 9 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- ========== 频道分类模式（电影 / 电视剧 / 动漫：多维筛选 + 海报墙 + 加载更多） ========== -->
    <div v-else class="channel-page">
      <section class="filter-panel">
        <div class="filter-panel-head">
          <div class="filter-title-group">
            <h1>{{ selectedChannel }}</h1>
            <span class="filter-summary">
              已加载 {{ items.length }} 部
              <template v-if="hasActiveFilter"> · 已启用筛选</template>
            </span>
          </div>

          <div class="filter-controls">
            <select v-model="selectedSort" class="nf-select" @change="applyFiltersToRoute">
              <option v-for="s in sortOptions" :key="s.value" :value="s.value">
                排序：{{ s.label }}
              </option>
            </select>

            <select v-model="selectedRange" class="nf-select" @change="applyFiltersToRoute">
              <option v-for="r in rangeOptions" :key="r.value" :value="r.value">
                评分：{{ r.label }}
              </option>
            </select>

            <button v-if="hasActiveFilter" class="btn-reset" @click="resetFilters">
              重置筛选
            </button>
          </div>
        </div>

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

      <div v-if="loading && items.length === 0" class="poster-grid">
        <div v-for="n in 14" :key="n" class="poster-skeleton"></div>
      </div>

      <div v-else-if="!loading && items.length === 0" class="nf-empty">
        <p>当前筛选条件下没有找到影片，试试放宽年代或地区条件</p>
        <button class="btn-info" @click="resetFilters">重置筛选</button>
      </div>

      <div v-else class="poster-grid">
        <article
          v-for="item in items"
          :key="item.id + '-' + item.title"
          class="poster-tile"
          @click="openDetail(item)"
        >
          <div class="tile-frame">
            <img :src="posterUrl(item.cover)" :alt="item.title" loading="lazy" />
            <span v-if="getJellyfinItem(item.title)" class="tile-in-lib">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8">
                <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>已在片库</span>
            </span>
            <span v-if="item.rate" class="tile-score">{{ item.rate }}</span>

            <div class="tile-overlay">
              <div class="tile-play-circle">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="6 4 20 12 6 20 6 4" />
                </svg>
              </div>
              <div class="tile-bottom">
                <div class="tile-btn-row">
                  <a
                    v-if="getJellyfinItem(item.title)"
                    :href="resolveJellyfinUrl(getJellyfinItem(item.title)?.playUrl)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="tile-jf-play"
                    @click.stop
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor">
                      <polygon points="6 4 20 12 6 20 6 4" />
                    </svg>
                    <span>播放</span>
                  </a>
                  <button
                    type="button"
                    class="tile-watch-btn"
                    :class="{ active: isInWatchlist(item.title) }"
                    @click.stop="toggleWatchlist(item)"
                  >
                    <svg
                      v-if="isInWatchlist(item.title)"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.6"
                    >
                      <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
                      <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
                      <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
                    </svg>
                    <span>{{ isInWatchlist(item.title) ? "已想看" : "想看" }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="tile-caption">
            <h3 class="caption-title" :title="item.title">{{ item.title }}</h3>
            <p class="caption-meta" :title="formatItemInfo(item)">
              {{ formatItemInfo(item) }}
            </p>
          </div>
        </article>
      </div>

      <div v-if="items.length > 0" ref="loadMoreSentinelRef" class="load-more-wrap">
        <button
          v-if="hasMore"
          class="btn-load-more"
          :disabled="loadingMore"
          @click="loadMore"
        >
          {{ loadingMore ? "正在加载下一页..." : "加载更多影片" }}
        </button>
        <span v-else class="no-more-text">已展示全部匹配影片</span>
      </div>
    </div>

    <MediaDetailDrawer
      :visible="drawerVisible"
      :item="drawerItem"
      :jellyfin-item="drawerJellyfinItem"
      :in-watchlist="drawerItem ? isInWatchlist(drawerItem.title) : false"
      :channel="selectedChannel || '精选推荐'"
      @close="drawerVisible = false"
      @search="handleDrawerSearch"
      @toggle-watchlist="toggleWatchlist"
    />
  </div>
</template>

<script setup lang="ts">
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
  type ComponentPublicInstance,
} from "vue";
import { useRouter, useRoute } from "vue-router";
import { ElMessage } from "element-plus";
import { doubanApi, type DiscoverItem } from "@/api/douban";
import { jellyfinApi, resolveJellyfinUrl, type JellyfinHomeItem } from "@/api/jellyfin";
import { watchlistApi, type WatchlistItem } from "@/api/watchlist";
import { useJellyfinStore, normalizeMediaTitle } from "@/stores/jellyfin";
import { useDoubanStore, type CachedHomeRow } from "@/stores/douban";
import MediaDetailDrawer from "@/components/MediaDetailDrawer.vue";

type HomeRow = CachedHomeRow;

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

const currentYear = new Date().getFullYear();
const yearOptions = [
  { label: "全部", value: "" },
  { label: "近三年", value: `${currentYear - 2},${currentYear}` },
  ...Array.from({ length: 7 }, (_, i) => {
    const y = currentYear - i;
    return { label: String(y), value: `${y},${y}` };
  }),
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
const jellyfinStore = useJellyfinStore();
const doubanStore = useDoubanStore();

const jellyfinResume = ref<JellyfinHomeItem[]>([]);
const jellyfinLatest = ref<JellyfinHomeItem[]>([]);
const watchlistMap = ref<Record<string, WatchlistItem>>({});
const drawerVisible = ref(false);
const drawerItem = ref<DiscoverItem | null>(null);
const drawerJellyfinItem = computed(() =>
  drawerItem.value ? jellyfinStore.matchTitle(drawerItem.value.title) : null
);

const openDetail = (item: DiscoverItem) => {
  drawerItem.value = item;
  drawerVisible.value = true;
};

const handleDrawerSearch = (query: string) => {
  const item = drawerItem.value;
  drawerVisible.value = false;
  router.push({
    path: "/resource",
    query: {
      q: query,
      cover: item?.cover || "",
      rate: item?.rate || "",
      doubanUrl: item?.url || "",
      category: selectedChannel.value || "精选推荐",
    },
  });
};

const loadJellyfinHome = async () => {
  const data = await jellyfinApi.getHome();
  jellyfinResume.value = data.resume;
  jellyfinLatest.value = data.latest;
};

const loadWatchlist = async () => {
  try {
    const list = await watchlistApi.list();
    const map: Record<string, WatchlistItem> = {};
    for (const item of list) {
      const k = normalizeMediaTitle(item.title);
      if (k) map[k] = item;
    }
    watchlistMap.value = map;
  } catch {
    // ignore
  }
};

const isInWatchlist = (title?: string) => {
  const k = normalizeMediaTitle(title);
  return Boolean(k && watchlistMap.value[k]);
};

const toggleWatchlist = async (item: DiscoverItem) => {
  const k = normalizeMediaTitle(item.title);
  if (!k) return;
  const existing = watchlistMap.value[k];
  try {
    if (existing) {
      await watchlistApi.remove(existing.id);
      const next = { ...watchlistMap.value };
      delete next[k];
      watchlistMap.value = next;
      ElMessage.success(`已从想看移除「${item.title}」`);
    } else {
      const added = await watchlistApi.add({
        title: item.title,
        cover: item.cover || "",
        rate: item.rate || "",
        doubanUrl: item.url || "",
        type: selectedChannel.value || "电影",
        autoDownload: false,
      });
      watchlistMap.value = { ...watchlistMap.value, [k]: added };
      ElMessage.success(`已加入想看「${item.title}」`);
    }
  } catch {
    // handled by interceptor
  }
};

const rowScrollerRefs: Record<string, HTMLElement | null> = {};

const setRowScrollerRef = (key: string, el: Element | ComponentPublicInstance | null) => {
  rowScrollerRefs[key] = el instanceof HTMLElement ? el : null;
};

const scrollRow = (key: string, direction: -1 | 1) => {
  const el = rowScrollerRefs[key];
  if (!el) return;
  const distance = Math.max(480, Math.round(el.clientWidth * 0.78));
  el.scrollBy({ left: direction * distance, behavior: "smooth" });
};

const getJellyfinItem = (title?: string) => jellyfinStore.matchTitle(title);

const formatItemInfo = (item: DiscoverItem) => {
  const parts: string[] = [];
  if (item.casts && item.casts.length > 0) {
    parts.push(item.casts.slice(0, 2).join(" / "));
  } else if (item.directors && item.directors.length > 0) {
    parts.push(item.directors[0]);
  }
  if (parts.length === 0) {
    return item.rate ? `豆瓣 ${item.rate} 分` : "点击检索百度网盘";
  }
  return parts.join(" · ");
};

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
const nextStart = ref(0);
const PAGE_SIZE = 30;
let discoverRequestSeq = 0;

const loadMoreSentinelRef = ref<HTMLElement | null>(null);
let loadMoreObserver: IntersectionObserver | null = null;

const homeRows = ref<HomeRow[]>([]);
const homeLoading = ref(false);

const hasActiveFilter = computed(
  () =>
    Boolean(selectedGenre.value) ||
    Boolean(selectedYear.value) ||
    Boolean(selectedCountry.value) ||
    selectedSort.value !== "U" ||
    selectedRange.value !== "0,10"
);

const homeHero = computed(() => homeRows.value[0]?.items[0] || null);

const heroJellyfin = computed(() =>
  homeHero.value ? jellyfinStore.matchTitle(homeHero.value.title) : null
);

const heroCastLine = computed(() => {
  const h = homeHero.value;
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

const fetchChannelDiscover = async (append = false) => {
  if (!selectedChannel.value) return;
  if (append && (loading.value || loadingMore.value || !hasMore.value)) return;
  const seq = ++discoverRequestSeq;
  if (append) {
    loadingMore.value = true;
  } else {
    loading.value = true;
    nextStart.value = 0;
  }
  try {
    const start = append ? nextStart.value : 0;
    const list = await doubanApi.discover({
      sort: selectedSort.value,
      range: selectedRange.value,
      tags: selectedChannel.value,
      genres: selectedGenre.value,
      countries: selectedCountry.value,
      year_range: selectedYear.value,
      start,
      limit: PAGE_SIZE,
    });
    if (seq !== discoverRequestSeq) return;
    if (append) {
      const seen = new Set(items.value.map((i) => i.id));
      items.value = [...items.value, ...list.filter((i) => !seen.has(i.id))];
    } else {
      items.value = list;
    }
    nextStart.value = start + list.length;
    hasMore.value = list.length >= PAGE_SIZE;
  } catch {
    if (seq !== discoverRequestSeq) return;
    if (!append) items.value = [];
    hasMore.value = false;
  } finally {
    if (seq === discoverRequestSeq) {
      loading.value = false;
      loadingMore.value = false;
      void nextTick(checkSentinelVisible);
    }
  }
};

const loadHomeRows = async () => {
  if (doubanStore.isHomeRowsFresh()) {
    homeRows.value = doubanStore.homeRows;
    return;
  }
  homeLoading.value = true;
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

  // 逐行加载并实时渲染，既避免并发打爆豆瓣，又能首行秒出
  const loaded: HomeRow[] = [];
  for (const s of specs) {
    try {
      const list = await doubanApi.discover({
        tags: s.channel,
        countries: s.country || "",
        sort: s.sort,
        range: s.sort === "S" ? "8,10" : "0,10",
        start: 0,
        limit: 18,
      });
      if (list.length > 0) {
        loaded.push({ ...s, items: list });
        homeRows.value = [...loaded];
      }
    } catch {
      // skip failed row
    }
  }
  if (loaded.length > 0) {
    doubanStore.setHomeRows(loaded);
  }
  homeLoading.value = false;
};

const resetAndFetch = () => {
  hasMore.value = true;
  fetchChannelDiscover(false);
};

const applyFiltersToRoute = () => {
  if (!selectedChannel.value) return;
  const query: Record<string, string> = { channel: selectedChannel.value };
  if (selectedGenre.value) query.genre = selectedGenre.value;
  if (selectedYear.value) query.year = selectedYear.value;
  if (selectedCountry.value) query.country = selectedCountry.value;
  if (selectedSort.value !== "U") query.sort = selectedSort.value;
  if (selectedRange.value !== "0,10") query.range = selectedRange.value;
  router.replace({ path: "/douban", query });
};

const selectGenre = (g: string) => {
  selectedGenre.value = g;
  applyFiltersToRoute();
};

const selectYear = (y: string) => {
  selectedYear.value = y;
  applyFiltersToRoute();
};

const selectCountry = (c: string) => {
  selectedCountry.value = c;
  applyFiltersToRoute();
};

const resetFilters = () => {
  selectedGenre.value = "";
  selectedYear.value = "";
  selectedCountry.value = "";
  selectedSort.value = "U";
  selectedRange.value = "0,10";
  applyFiltersToRoute();
};

const jumpToRow = (row: HomeRow) => {
  const query: Record<string, string> = { channel: row.channel };
  if (row.country) query.country = row.country;
  if (row.sort && row.sort !== "U") query.sort = row.sort;
  if (row.sort === "S") query.range = "8,10";
  router.push({ path: "/douban", query });
};

const loadMore = () => {
  if (loading.value || loadingMore.value || !hasMore.value || !selectedChannel.value) return;
  fetchChannelDiscover(true);
};

const checkSentinelVisible = () => {
  const el = loadMoreSentinelRef.value;
  if (!el || !selectedChannel.value || !hasMore.value || loading.value || loadingMore.value) {
    return;
  }
  const rect = el.getBoundingClientRect();
  if (rect.top <= window.innerHeight + 360) {
    loadMore();
  }
};

const setupLoadMoreObserver = (el: HTMLElement | null) => {
  if (loadMoreObserver) {
    loadMoreObserver.disconnect();
    loadMoreObserver = null;
  }
  if (!el || typeof IntersectionObserver === "undefined") return;
  loadMoreObserver = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadMore();
      }
    },
    {
      root: null,
      rootMargin: "360px 0px",
      threshold: 0,
    }
  );
  loadMoreObserver.observe(el);
};

watch(loadMoreSentinelRef, (el) => {
  setupLoadMoreObserver(el);
});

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

const syncFromRoute = () => {
  const ch = typeof route.query.channel === "string" ? route.query.channel : "";
  selectedChannel.value = ch;
  if (!ch) {
    loadHomeRows();
    return;
  }
  selectedGenre.value = typeof route.query.genre === "string" ? route.query.genre : "";
  selectedYear.value = typeof route.query.year === "string" ? route.query.year : "";
  selectedCountry.value = typeof route.query.country === "string" ? route.query.country : "";
  const rawSort = typeof route.query.sort === "string" ? route.query.sort : "U";
  selectedSort.value =
    rawSort === "U" || rawSort === "S" || rawSort === "R" || rawSort === "T" ? rawSort : "U";
  selectedRange.value = typeof route.query.range === "string" ? route.query.range : "0,10";
  resetAndFetch();
};

watch(() => route.query, syncFromRoute);
onMounted(() => {
  jellyfinStore.ensureLoaded();
  loadJellyfinHome();
  loadWatchlist();
  syncFromRoute();
});

onBeforeUnmount(() => {
  if (loadMoreObserver) {
    loadMoreObserver.disconnect();
    loadMoreObserver = null;
  }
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
  height: 62vh;
  max-height: 660px;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  padding: 104px 4% 68px;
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
  font-size: clamp(32px, 4vw, 54px);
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

.in-lib-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 3px;
  background: rgba(70, 211, 105, 0.16);
  border: 1px solid rgba(70, 211, 105, 0.55);
  color: var(--nf-green);
  font-size: 12px;
  font-weight: 700;

  svg {
    width: 13px;
    height: 13px;
  }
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
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 6px;
}

.btn-jellyfin-play {
  height: 44px;
  padding: 0 24px;
  border: none;
  border-radius: 4px;
  background: var(--nf-green);
  color: #09130b;
  font-size: 15px;
  font-weight: 800;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 9px;
  cursor: pointer;
  transition: filter 0.16s ease, transform 0.16s ease;

  svg {
    width: 17px;
    height: 17px;
  }
  &:hover {
    filter: brightness(1.08);
  }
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
  &.is-watched {
    background: rgba(70, 211, 105, 0.18);
    border: 1px solid rgba(70, 211, 105, 0.5);
    color: var(--nf-green);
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
  margin-top: -24px;
  padding: 0 4%;

  &.no-hero {
    margin-top: 0;
    padding-top: 96px;
  }
}

.channel-page {
  padding: 92px 4% 0;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.jf-home-rows {
  margin-bottom: 32px;
}

.jf-tile {
  text-decoration: none;
  color: inherit;
}

.jf-progress-track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 4px;
  background: rgba(255, 255, 255, 0.25);
  z-index: 4;
}

.jf-progress-fill {
  height: 100%;
  background: var(--nf-red);
}

.nf-rows {
  display: flex;
  flex-direction: column;
  gap: 32px;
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
  text-decoration: none;
  cursor: pointer;

  &:hover {
    color: #ffffff;
  }
}

.row-carousel {
  position: relative;

  &:hover .carousel-arrow {
    opacity: 1;
  }
}

.carousel-arrow {
  position: absolute;
  top: 6px;
  bottom: 12px;
  width: 46px;
  z-index: 8;
  border: none;
  color: #ffffff;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s ease, background-color 0.2s ease;

  svg {
    width: 26px;
    height: 26px;
    filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.8));
  }

  &.left {
    left: 0;
    border-radius: 4px 0 0 4px;
    background: linear-gradient(90deg, rgba(20, 20, 20, 0.92) 0%, rgba(20, 20, 20, 0) 100%);
  }

  &.right {
    right: 0;
    border-radius: 0 4px 4px 0;
    background: linear-gradient(270deg, rgba(20, 20, 20, 0.92) 0%, rgba(20, 20, 20, 0) 100%);
  }

  &:hover {
    opacity: 1;
    background-color: rgba(0, 0, 0, 0.45);
  }
}

.row-scroller {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 6px 2px 12px;
  scroll-snap-type: x proximity;
  scroll-behavior: smooth;
}

.row-tile {
  flex: 0 0 168px;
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

.rows-skeleton {
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.row-skel-group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.row-skel-title {
  width: 140px;
  height: 22px;
  border-radius: 4px;
  background: #222222;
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

  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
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

.tile-in-lib {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 3px;
  background: rgba(12, 26, 16, 0.88);
  border: 1px solid rgba(70, 211, 105, 0.65);
  color: var(--nf-green);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.2px;
  backdrop-filter: blur(4px);

  svg {
    width: 11px;
    height: 11px;
    flex-shrink: 0;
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
  gap: 4px;
}

.tile-btn-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tile-jf-play {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 3px;
  background: var(--nf-green);
  color: #09130b;
  font-size: 11px;
  font-weight: 800;
  text-decoration: none;
  transition: filter 0.15s ease;

  svg {
    width: 11px;
    height: 11px;
    flex-shrink: 0;
  }

  &:hover {
    filter: brightness(1.08);
  }
}

.tile-watch-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  background: rgba(20, 20, 20, 0.72);
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;

  svg {
    width: 11px;
    height: 11px;
    flex-shrink: 0;
  }

  &:hover {
    background: rgba(255, 255, 255, 0.2);
  }

  &.active {
    border-color: rgba(70, 211, 105, 0.65);
    background: rgba(70, 211, 105, 0.16);
    color: var(--nf-green);
  }
}

.tile-caption {
  padding: 9px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  background: #181818;
}

.caption-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: #f5f5f5;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.caption-meta {
  margin: 0;
  font-size: 11px;
  color: #8c8c8c;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
  .channel-page {
    padding: 116px 16px 0;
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
  .carousel-arrow {
    display: none;
  }
}
</style>
