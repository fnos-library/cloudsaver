<template>
  <div class="nf-shell">
    <!-- Netflix Sticky Top Navigation Bar -->
    <header class="nf-nav" :class="{ scrolled: isScrolled }">
      <div class="nf-nav-left">
        <button class="nf-wordmark" @click="go('/douban')">CLOUDSAVER</button>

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
          />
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

        <!-- Logout -->
        <button class="nf-icon-btn" title="退出登录" @click="handleLogout">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke-linecap="round" />
            <polyline points="16 17 21 12 16 7" stroke-linecap="round" stroke-linejoin="round" />
            <line x1="21" y1="12" x2="9" y2="12" stroke-linecap="round" />
          </svg>
        </button>
      </div>
    </header>

    <!-- Main Full-Bleed Stage -->
    <main class="nf-stage" :class="{ 'has-top-pad': route.path !== '/douban' }">
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from "vue";
import { useRouter, useRoute } from "vue-router";
import { STORAGE_KEYS } from "@/constants/storage";
import { baiduApi } from "@/api/baidu";

const router = useRouter();
const route = useRoute();

const keyword = ref(String(route.query.q || ""));
const searchFocused = ref(false);
const isScrolled = ref(false);
const baiduOk = ref(false);
const activeDownloads = ref(0);
const jellyfinUrl =
  window.location.port === "8008"
    ? `${window.location.protocol}//${window.location.hostname}:8096/jellyfin`
    : "/jellyfin";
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
  router.push({ path: "/resource", query: { q } });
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

const handleLogout = () => {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  router.push("/login");
};

onMounted(() => {
  window.addEventListener("scroll", onScroll, { passive: true });
  fetchStatus();
  statusTimer = window.setInterval(fetchStatus, 5000);
});

onUnmounted(() => {
  window.removeEventListener("scroll", onScroll);
  if (statusTimer) window.clearInterval(statusTimer);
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

@media (max-width: 820px) {
  .nf-nav {
    height: auto;
    padding: 12px 16px;
    flex-wrap: wrap;
    gap: 10px;
    background: rgba(20, 20, 20, 0.96);
  }
  .nf-nav-left {
    gap: 16px;
    width: 100%;
    justify-content: space-between;
  }
  .nf-wordmark {
    font-size: 18px;
  }
  .nf-links {
    gap: 12px;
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
  .nf-stage.has-top-pad {
    padding-top: 108px;
  }
}
</style>
