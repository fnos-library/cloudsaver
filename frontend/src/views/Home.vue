<template>
  <div class="nf-shell">
    <!-- Netflix Sticky Top Navigation Bar -->
    <header class="nf-nav" :class="{ scrolled: isScrolled }">
      <div class="nf-nav-left">
        <button class="nf-wordmark" @click="go('/douban')">HOMEFLIX</button>

        <nav class="nf-links">
          <button
            class="nf-link"
            :class="{ active: route.path === '/douban' && !route.query.channel }"
            @click="goChannel('')"
          >
            首页
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/douban' && route.query.channel === '电影' }"
            @click="goChannel('电影')"
          >
            电影
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/douban' && route.query.channel === '电视剧' }"
            @click="goChannel('电视剧')"
          >
            电视剧
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/douban' && route.query.channel === '动漫' }"
            @click="goChannel('动漫')"
          >
            动漫
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/resource' }"
            @click="go('/resource')"
          >
            百度片源
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/downloads' }"
            @click="go('/downloads')"
          >
            下载队列
            <span v-if="activeDownloads > 0" class="nf-badge">{{ activeDownloads }}</span>
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/watchlist' }"
            @click="go('/watchlist')"
          >
            想看订阅
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/library' }"
            @click="go('/library')"
          >
            片库管理
          </button>
          <button
            class="nf-link"
            :class="{ active: route.path === '/setting' }"
            @click="go('/setting')"
          >
            设置
          </button>
        </nav>
      </div>

      <div class="nf-nav-right">
        <!-- Netflix-style Expandable Search Box -->
        <form class="nf-search" :class="{ open: searchFocused || !!keyword }" @submit.prevent="submitSearch">
          <svg class="nf-search-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" stroke-linecap="round" />
          </svg>
          <input
            ref="searchInputRef"
            v-model="keyword"
            type="text"
            placeholder="片名、剧集、演唱会..."
            @focus="searchFocused = true"
            @blur="searchFocused = false"
            @keydown.esc="searchInputRef?.blur()"
          />
          <kbd v-if="!searchFocused && !keyword" class="nf-search-kbd" title="按 / 或 Ctrl+K 快速搜索">/</kbd>
          <button v-if="keyword" type="button" class="nf-search-clear" @click="keyword = ''">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" />
            </svg>
          </button>
        </form>

        <!-- Jellyfin Shortcut -->
        <a
          :href="jellyfinUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="nf-jellyfin-btn"
          title="打开 Jellyfin 媒体库"
        >
          <span>Jellyfin</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" stroke-linecap="round" />
            <polyline points="15 3 21 3 21 9" stroke-linecap="round" stroke-linejoin="round" />
            <line x1="10" y1="14" x2="21" y2="3" stroke-linecap="round" />
          </svg>
        </a>

        <!-- Baidu Connection Indicator -->
        <button
          class="nf-status-pill"
          :title="baiduOk ? '百度网盘与 BaiduPCS-Go 已连接' : '百度网盘未就绪，点击配置'"
          @click="go('/setting')"
        >
          <span class="dot" :class="baiduOk ? 'ok' : 'warn'"></span>
          <span class="label">百度网盘</span>
        </button>
      </div>
    </header>

    <!-- Main Full-Bleed Stage -->
    <main class="nf-stage" :class="{ 'has-top-pad': route.path !== '/douban' }">
      <router-view />
    </main>

    <!-- Mobile Fixed Bottom Tab Bar (< 820px) -->
    <nav class="nf-mobile-tabs" aria-label="移动端导航">
      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/douban' && !route.query.channel }"
        @click="goChannel('')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M3 10.5L12 3l9 7.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M5 9.5V20h14V9.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>首页</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/douban' && route.query.channel === '电影' }"
        @click="goChannel('电影')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5" />
        </svg>
        <span>电影</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/douban' && route.query.channel === '电视剧' }"
        @click="goChannel('电视剧')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="2" y="7" width="20" height="13" rx="2" />
          <path d="M8 3l4 4 4-4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>电视剧</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/resource' }"
        @click="go('/resource')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" stroke-linecap="round" />
        </svg>
        <span>搜索</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/downloads' }"
        @click="go('/downloads')"
      >
        <span class="m-tab-icon-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" stroke-linecap="round" />
          </svg>
          <span v-if="activeDownloads > 0" class="m-tab-badge">{{ activeDownloads }}</span>
        </span>
        <span>下载</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/watchlist' }"
        @click="go('/watchlist')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" stroke-linejoin="round" />
        </svg>
        <span>想看</span>
      </button>

      <button
        type="button"
        class="m-tab"
        :class="{ active: route.path === '/library' }"
        @click="go('/library')"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <line x1="9" y1="10" x2="9" y2="20" />
        </svg>
        <span>片库</span>
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from "vue";
import { useRouter, useRoute } from "vue-router";
import { STORAGE_KEYS } from "@/constants/storage";
import { baiduApi } from "@/api/baidu";
import { resolveJellyfinUrl } from "@/api/jellyfin";
import { useJellyfinStore } from "@/stores/jellyfin";
import { addSearchHistory } from "@/utils/searchHistory";
import { parseBaiduShareInput } from "@/utils/baiduLink";

const router = useRouter();
const route = useRoute();
const jellyfinStore = useJellyfinStore();

const searchInputRef = ref<HTMLInputElement | null>(null);
const keyword = ref(String(route.query.q || ""));
const searchFocused = ref(false);
const isScrolled = ref(false);
const baiduOk = ref(false);
const activeDownloads = ref(0);
const jellyfinUrl = resolveJellyfinUrl("/jellyfin");
let statusTimer: number | undefined;

watch(
  () => route.query.q,
  (val) => {
    if (typeof val === "string") {
      keyword.value = val;
    }
  }
);

const onScroll = () => {
  isScrolled.value = window.scrollY > 24;
};

const go = (path: string) => {
  router.push(path);
};

const goChannel = (channel: string) => {
  if (!channel) {
    router.push({ path: "/douban" });
  } else {
    router.push({ path: "/douban", query: { channel } });
  }
};

const submitSearch = () => {
  const q = keyword.value.trim();
  if (!q) return;
  searchInputRef.value?.blur();

  const parsedShare = parseBaiduShareInput(q);
  if (parsedShare) {
    keyword.value = "";
    router.push({
      path: "/resource",
      query: {
        directUrl: parsedShare.url,
        ...(parsedShare.pwd ? { directPwd: parsedShare.pwd } : {}),
      },
    });
    return;
  }

  addSearchHistory(q);
  router.push({ path: "/resource", query: { q } });
};

const focusSearch = () => {
  const el = searchInputRef.value;
  if (!el) return;
  el.focus();
  el.select();
};

const onGlobalKeydown = (e: KeyboardEvent) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    focusSearch();
    return;
  }
  if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const active = document.activeElement as HTMLElement | null;
    const tag = active?.tagName;
    if (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      active?.isContentEditable
    ) {
      return;
    }
    e.preventDefault();
    focusSearch();
  }
};

let unmounted = false;

const scheduleStatusPoll = () => {
  if (statusTimer) {
    window.clearTimeout(statusTimer);
    statusTimer = undefined;
  }
  if (unmounted || document.hidden) return;
  const intervalMs = activeDownloads.value > 0 ? 5000 : 30000;
  statusTimer = window.setTimeout(async () => {
    await fetchStatus();
    scheduleStatusPoll();
  }, intervalMs);
};

const fetchStatus = async () => {
  try {
    const status = await baiduApi.getStatus();
    if (status) {
      baiduOk.value = Boolean(status.cookieValid && status.pcsReady && status.pcsLoggedIn);
      activeDownloads.value = Number(status.activeDownloads || 0);
    }
  } catch {
    // ignore
  }
};

const onVisibilityChange = () => {
  if (document.hidden) {
    if (statusTimer) {
      window.clearTimeout(statusTimer);
      statusTimer = undefined;
    }
  } else {
    fetchStatus().then(scheduleStatusPoll);
  }
};

onMounted(() => {
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("keydown", onGlobalKeydown);
  document.addEventListener("visibilitychange", onVisibilityChange);
  jellyfinStore.ensureLoaded();
  fetchStatus().then(scheduleStatusPoll);
});

onUnmounted(() => {
  unmounted = true;
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("keydown", onGlobalKeydown);
  document.removeEventListener("visibilitychange", onVisibilityChange);
  if (statusTimer) window.clearTimeout(statusTimer);
});
</script>

<style scoped lang="scss">
.nf-shell {
  min-height: 100vh;
  background: var(--nf-bg);
  color: var(--nf-text);
}

.nf-nav {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 68px;
  padding: 0 4%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  z-index: 50;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0) 100%);
  transition: background-color 0.3s ease, border-color 0.3s ease;

  &.scrolled {
    background: rgba(20, 20, 20, 0.96);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }
}

.nf-nav-left {
  display: flex;
  align-items: center;
  gap: 32px;
  min-width: 0;
}

.nf-wordmark {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--nf-red);
  font-size: 23px;
  font-weight: 900;
  letter-spacing: 1.5px;
  cursor: pointer;
  flex-shrink: 0;
  text-shadow: 0 2px 14px rgba(229, 9, 20, 0.35);
}

.nf-links {
  display: flex;
  align-items: center;
  gap: 20px;
}

.nf-link {
  border: none;
  background: transparent;
  padding: 4px 0;
  color: #d4d4d4;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: color 0.18s ease;
  white-space: nowrap;

  &:hover {
    color: #ffffff;
  }

  &.active {
    color: #ffffff;
    font-weight: 700;
  }
}

.nf-badge {
  padding: 0 6px;
  min-width: 18px;
  height: 18px;
  border-radius: 999px;
  background: var(--nf-red);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.nf-nav-right {
  display: flex;
  align-items: center;
  gap: 14px;
}

.nf-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  width: 240px;
  padding: 0 12px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.28);
  transition: all 0.22s ease;

  &.open {
    width: 300px;
    background: rgba(0, 0, 0, 0.85);
    border-color: rgba(255, 255, 255, 0.78);
  }

  input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: #ffffff;
    font-size: 13px;

    &::placeholder {
      color: #8c8c8c;
    }
  }
}

.nf-search-svg {
  width: 16px;
  height: 16px;
  color: #e5e5e5;
  flex-shrink: 0;
}

.nf-search-kbd {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.06);
  color: #8c8c8c;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 11px;
  line-height: 1.4;
  user-select: none;
}

.nf-search-clear {
  border: none;
  background: transparent;
  padding: 0;
  width: 16px;
  height: 16px;
  color: #a3a3a3;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    color: #ffffff;
  }
}

.nf-jellyfin-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06);
  color: #e5e5e5;
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: all 0.18s;

  svg {
    width: 13px;
    height: 13px;
  }

  &:hover {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
  }
}

.nf-status-pill {
  height: 32px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(0, 0, 0, 0.45);
  color: #d4d4d4;
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  transition: border-color 0.18s;

  &:hover {
    border-color: rgba(255, 255, 255, 0.35);
    color: #fff;
  }

  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    &.ok {
      background: var(--nf-green);
      box-shadow: 0 0 8px rgba(70, 211, 105, 0.65);
    }
    &.warn {
      background: #f59e0b;
    }
  }
}

.nf-icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: #b3b3b3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color 0.18s, background 0.18s;

  svg {
    width: 18px;
    height: 18px;
  }

  &:hover {
    color: #fff;
    background: rgba(255, 255, 255, 0.08);
  }
}

.nf-stage {
  min-height: 100vh;
  width: 100%;

  &.has-top-pad {
    padding-top: 68px;
  }
}

.nf-mobile-tabs {
  display: none;
}

@media (max-width: 820px) {
  .nf-nav {
    height: auto;
    padding: 10px 14px;
    flex-wrap: wrap;
    gap: 8px;
    background: rgba(20, 20, 20, 0.96);
  }
  .nf-nav-left {
    gap: 12px;
    width: 100%;
    justify-content: space-between;
  }
  .nf-wordmark {
    font-size: 18px;
  }
  .nf-links {
    display: none;
  }
  .nf-nav-right {
    width: 100%;
  }
  .nf-search,
  .nf-search.open {
    flex: 1;
    width: auto;
  }
  .nf-status-pill .label {
    display: none;
  }
  .nf-stage {
    padding-bottom: 68px;
  }
  .nf-stage.has-top-pad {
    padding-top: 104px;
  }
  .nf-mobile-tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 60;
    height: 60px;
    padding: 0 4px env(safe-area-inset-bottom, 0);
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    background: rgba(14, 14, 14, 0.96);
    backdrop-filter: blur(14px);
    border-top: 1px solid rgba(255, 255, 255, 0.1);
  }
  .m-tab {
    border: none;
    background: transparent;
    color: #8c8c8c;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    padding: 4px 0;

    svg {
      width: 20px;
      height: 20px;
    }

    &.active {
      color: #ffffff;
      svg {
        color: var(--nf-red);
      }
    }
  }
  .m-tab-icon-wrap {
    position: relative;
    display: inline-flex;
  }
  .m-tab-badge {
    position: absolute;
    top: -4px;
    right: -8px;
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--nf-red);
    color: #ffffff;
    font-size: 9px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
}
</style>
