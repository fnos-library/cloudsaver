<template>
  <div class="cinema-shell">
    <!-- Mobile Drawer Backdrop -->
    <div v-if="mobileMenuOpen" class="mobile-backdrop" @click="mobileMenuOpen = false"></div>

    <!-- Left Navigation Sidebar (Jellyseerr style) -->
    <aside class="cinema-sidebar" :class="{ open: mobileMenuOpen }">
      <div class="brand" @click="go('/douban')">
        <div class="brand-mark">CS</div>
        <div class="brand-text">
          <span class="brand-name">CloudSaver</span>
          <span class="brand-badge">BAIDU · NAS</span>
        </div>
      </div>

      <nav class="nav-list">
        <button
          class="nav-item"
          :class="{ active: route.path === '/douban' }"
          @click="go('/douban')"
        >
          <span class="nav-icon">🎬</span>
          <span>发现影视</span>
        </button>

        <button
          class="nav-item"
          :class="{ active: route.path === '/resource' }"
          @click="go('/resource')"
        >
          <span class="nav-icon">🔎</span>
          <span>百度网盘搜索</span>
        </button>

        <button
          class="nav-item"
          :class="{ active: route.path === '/downloads' }"
          @click="go('/downloads')"
        >
          <span class="nav-icon">⬇️</span>
          <span>NAS 下载队列</span>
          <span v-if="activeDownloads > 0" class="nav-pill pulse">{{ activeDownloads }}</span>
        </button>

        <button
          class="nav-item"
          :class="{ active: route.path === '/setting' }"
          @click="go('/setting')"
        >
          <span class="nav-icon">⚙️</span>
          <span>系统与网盘设置</span>
        </button>
      </nav>

      <div class="sidebar-footer">
        <div class="status-card" @click="go('/setting')">
          <div class="status-row">
            <span class="status-dot" :class="baiduOk ? 'online' : 'offline'"></span>
            <span class="status-title">{{ baiduOk ? "百度网盘已连接" : "百度网盘未就绪" }}</span>
          </div>
          <div class="status-sub">
            {{ pcsReady ? "容器内 BaiduPCS-Go 就绪" : "BaiduPCS-Go 未就绪" }}
          </div>
        </div>

        <button class="logout-btn" @click="handleLogout">退出登录</button>
      </div>
    </aside>

    <!-- Main Workspace -->
    <div class="cinema-main">
      <!-- Top Floating Glass Search Bar -->
      <header class="topbar">
        <button class="hamburger" aria-label="菜单" @click="mobileMenuOpen = !mobileMenuOpen">
          ☰
        </button>

        <form class="search-form" @submit.prevent="submitSearch">
          <span class="search-icon">🔍</span>
          <input
            v-model="keyword"
            type="text"
            class="search-input"
            placeholder="搜索电影、剧集、演唱会（仅展示百度网盘资源）..."
          />
          <button v-if="keyword" type="button" class="clear-btn" @click="keyword = ''">✕</button>
          <button type="submit" class="search-submit">搜索</button>
        </form>

        <button
          class="top-dl-btn"
          :class="{ downloading: activeDownloads > 0 }"
          @click="go('/downloads')"
        >
          <span>⬇</span>
          <span class="top-dl-label">下载</span>
          <span v-if="activeDownloads > 0" class="top-dl-count">{{ activeDownloads }}</span>
        </button>
      </header>

      <!-- Route Content -->
      <main class="content-area">
        <router-view />
      </main>
    </div>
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
const mobileMenuOpen = ref(false);
const baiduOk = ref(false);
const pcsReady = ref(false);
const activeDownloads = ref(0);
let timer: number | undefined;

watch(
  () => route.query.q,
  (val) => {
    if (typeof val === "string") {
      keyword.value = val;
    }
  }
);

const go = (path: string) => {
  mobileMenuOpen.value = false;
  router.push(path);
};

const submitSearch = () => {
  const q = keyword.value.trim();
  if (!q) return;
  mobileMenuOpen.value = false;
  router.push({ path: "/resource", query: { q } });
};

const fetchStatus = async () => {
  try {
    const status = await baiduApi.getStatus();
    if (status) {
      baiduOk.value = Boolean(status.cookieValid);
      pcsReady.value = Boolean(status.pcsReady && status.pcsLoggedIn);
      activeDownloads.value = Number(status.activeDownloads || 0);
    }
  } catch {
    // ignore transient errors
  }
};

const handleLogout = () => {
  localStorage.removeItem(STORAGE_KEYS.TOKEN);
  router.push("/login");
};

onMounted(() => {
  fetchStatus();
  timer = window.setInterval(fetchStatus, 5000);
});

onUnmounted(() => {
  if (timer) window.clearInterval(timer);
});
</script>

<style scoped lang="scss">
.cinema-shell {
  display: flex;
  min-height: 100vh;
  width: 100%;
  color: var(--cs-text);
}

.cinema-sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 244px;
  padding: 20px 14px;
  background: rgba(13, 19, 33, 0.94);
  backdrop-filter: blur(20px);
  border-right: 1px solid var(--cs-border);
  display: flex;
  flex-direction: column;
  z-index: 40;
  transition: transform 0.25s ease;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px 20px;
  cursor: pointer;
}

.brand-mark {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: linear-gradient(135deg, #e50914 0%, #b91c1c 60%, #6366f1 100%);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 16px;
  letter-spacing: -0.5px;
  color: #fff;
  box-shadow: 0 6px 20px rgba(229, 9, 20, 0.35);
}

.brand-text {
  display: flex;
  flex-direction: column;
}

.brand-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.3px;
  color: #fff;
  line-height: 1.15;
}

.brand-badge {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1px;
  color: #818cf8;
  margin-top: 2px;
}

.nav-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 1;
}

.nav-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--cs-text-secondary);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;
  text-align: left;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
    color: #fff;
  }

  &.active {
    background: linear-gradient(90deg, rgba(99, 102, 241, 0.28) 0%, rgba(99, 102, 241, 0.1) 100%);
    color: #fff;
    box-shadow: inset 3px 0 0 #6366f1;
  }
}

.nav-icon {
  font-size: 16px;
  width: 20px;
  text-align: center;
}

.nav-pill {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: var(--cs-red);
  color: #fff;
}

.pulse {
  animation: pulseGlow 1.8s infinite;
}

@keyframes pulseGlow {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(229, 9, 20, 0.55);
  }
  50% {
    box-shadow: 0 0 0 6px rgba(229, 9, 20, 0);
  }
}

.sidebar-footer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--cs-border);
}

.status-card {
  padding: 12px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--cs-border);
  cursor: pointer;
  transition: border-color 0.2s;

  &:hover {
    border-color: var(--cs-border-strong);
  }
}

.status-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  &.online {
    background: var(--cs-emerald);
    box-shadow: 0 0 10px rgba(16, 185, 129, 0.7);
  }
  &.offline {
    background: var(--cs-amber);
  }
}

.status-title {
  font-size: 13px;
  font-weight: 600;
  color: #e2e8f0;
}

.status-sub {
  font-size: 11px;
  color: var(--cs-text-muted);
  margin-top: 4px;
  padding-left: 16px;
}

.logout-btn {
  width: 100%;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--cs-border);
  background: transparent;
  color: var(--cs-text-secondary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s;

  &:hover {
    background: rgba(239, 68, 68, 0.12);
    border-color: rgba(239, 68, 68, 0.35);
    color: #fca5a5;
  }
}

.cinema-main {
  flex: 1;
  margin-left: 244px;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  height: 68px;
  padding: 0 28px;
  display: flex;
  align-items: center;
  gap: 14px;
  background: rgba(11, 15, 25, 0.78);
  backdrop-filter: blur(18px);
  border-bottom: 1px solid var(--cs-border);
}

.hamburger {
  display: none;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  border: 1px solid var(--cs-border);
  background: rgba(255, 255, 255, 0.05);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
}

.search-form {
  flex: 1;
  max-width: 720px;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 4px 6px 4px 16px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: all 0.2s;

  &:focus-within {
    background: rgba(255, 255, 255, 0.09);
    border-color: rgba(99, 102, 241, 0.65);
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.18);
  }
}

.search-icon {
  font-size: 14px;
  opacity: 0.7;
}

.search-input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  color: #fff;
  font-size: 14px;
  min-width: 0;

  &::placeholder {
    color: var(--cs-text-muted);
  }
}

.clear-btn {
  border: none;
  background: transparent;
  color: var(--cs-text-muted);
  cursor: pointer;
  padding: 4px 6px;
  font-size: 13px;
  &:hover {
    color: #fff;
  }
}

.search-submit {
  height: 34px;
  padding: 0 18px;
  border: none;
  border-radius: 999px;
  background: var(--cs-red);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.18s;

  &:hover {
    background: var(--cs-red-hover);
  }
}

.top-dl-btn {
  margin-left: auto;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--cs-border);
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.18s;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }

  &.downloading {
    border-color: rgba(229, 9, 20, 0.5);
    background: rgba(229, 9, 20, 0.16);
    color: #fff;
  }
}

.top-dl-count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--cs-red);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}

.content-area {
  flex: 1;
  padding: 24px 28px 48px;
  max-width: 1520px;
  width: 100%;
  margin: 0 auto;
}

.mobile-backdrop {
  display: none;
}

@media (max-width: 900px) {
  .cinema-sidebar {
    transform: translateX(-100%);
    &.open {
      transform: translateX(0);
    }
  }
  .mobile-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.6);
    z-index: 35;
  }
  .cinema-main {
    margin-left: 0;
  }
  .hamburger {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .topbar {
    padding: 0 14px;
  }
  .top-dl-label {
    display: none;
  }
  .content-area {
    padding: 16px 14px 36px;
  }
}
</style>
