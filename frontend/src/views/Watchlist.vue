<template>
  <div class="nf-page">
    <div class="page-head">
      <div>
        <h1>想看与自动追更</h1>
        <p>收藏想看的电影与剧集，支持一键检索百度网盘或开启后台自动追更下载</p>
      </div>
      <button type="button" class="btn-outline" :disabled="loading" @click="loadList">刷新</button>
    </div>

    <form class="add-bar" @submit.prevent="handleQuickAdd">
      <input
        v-model="newTitle"
        type="text"
        class="add-input"
        placeholder="输入片名添加至想看（例如：沙丘3、庆余年3）"
      />
      <select v-model="newQuality" class="add-select">
        <option value="4K">优先 4K</option>
        <option value="1080P">优先 1080P</option>
        <option value="any">不限画质</option>
      </select>
      <label class="auto-check">
        <input v-model="newAutoDownload" type="checkbox" />
        <span>自动追更下载</span>
      </label>
      <button type="submit" class="btn-red" :disabled="adding || !newTitle.trim()">
        {{ adding ? "添加中..." : "加入想看" }}
      </button>
    </form>

    <div v-if="loading && items.length === 0" class="watch-grid">
      <div v-for="n in 6" :key="n" class="watch-skeleton"></div>
    </div>

    <div v-else-if="items.length === 0" class="empty-box">
      <h2>想看列表为空</h2>
      <p>在首页或频道海报墙点击「+ 想看」，或直接在上方输入片名即可开始追更。</p>
      <button type="button" class="btn-white" @click="router.push('/douban')">去发现热门影视</button>
    </div>

    <div v-else class="watch-grid">
      <article v-for="item in items" :key="item.id" class="watch-card">
        <div class="watch-poster" @click="goSearch(item)">
          <img
            v-if="item.cover"
            :src="posterUrl(item.cover)"
            :alt="item.title"
            loading="lazy"
          />
          <div v-else class="poster-placeholder">
            <span>{{ item.title.slice(0, 2) }}</span>
          </div>
          <span v-if="item.rate" class="poster-rate">{{ item.rate }}</span>
          <span v-if="item.autoDownload" class="auto-badge">自动追更</span>
        </div>

        <div class="watch-body">
          <div class="watch-top">
            <h3 :title="item.title">{{ item.title }}</h3>
            <span class="status-pill" :class="item.status || 'watching'">
              {{ statusLabel(item.status) }}
            </span>
          </div>

          <div class="watch-meta">
            <span v-if="item.type">{{ item.type }}</span>
            <span v-if="item.year">{{ item.year }}</span>
            <span v-if="item.quality">画质：{{ item.quality }}</span>
            <span v-if="item.lastCheckedAt">上次检索：{{ formatTime(item.lastCheckedAt) }}</span>
          </div>

          <p v-if="item.message" class="watch-msg">{{ item.message }}</p>

          <div class="watch-actions">
            <a
              v-if="getJellyfinItem(item.title)"
              :href="resolveJellyfinUrl(getJellyfinItem(item.title)?.playUrl)"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-jellyfin"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
              <span>在 Jellyfin 播放</span>
            </a>

            <button
              type="button"
              class="btn-white sm"
              :disabled="checkingId === item.id"
              @click="handleCheckNow(item)"
            >
              {{ checkingId === item.id ? "检索中..." : "立即检索" }}
            </button>

            <button type="button" class="btn-outline" @click="goSearch(item)">查看片源</button>

            <button
              type="button"
              class="btn-outline danger"
              :disabled="removingId === item.id"
              @click="handleRemove(item)"
            >
              移除
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { watchlistApi, type WatchlistItem } from "@/api/watchlist";
import { resolveJellyfinUrl } from "@/api/jellyfin";
import { useJellyfinStore } from "@/stores/jellyfin";

const router = useRouter();
const jellyfinStore = useJellyfinStore();

const items = ref<WatchlistItem[]>([]);
const loading = ref(false);
const adding = ref(false);
const checkingId = ref("");
const removingId = ref("");

const newTitle = ref("");
const newQuality = ref("4K");
const newAutoDownload = ref(true);

const posterUrl = (raw?: string) => {
  if (!raw) return "";
  return `/api/douban/image?url=${encodeURIComponent(raw)}`;
};

const getJellyfinItem = (title?: string) => jellyfinStore.matchTitle(title);

const statusLabel = (s?: string) => {
  const map: Record<string, string> = {
    watching: "追更中",
    found: "已发现片源",
    downloaded: "已入库",
    failed: "检索失败",
  };
  return map[s || "watching"] || s || "追更中";
};

const formatTime = (raw?: string) => {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const loadList = async () => {
  loading.value = true;
  try {
    items.value = await watchlistApi.list();
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false;
  }
};

const handleQuickAdd = async () => {
  const title = newTitle.value.trim();
  if (!title) return;
  adding.value = true;
  try {
    await watchlistApi.add({
      title,
      quality: newQuality.value,
      autoDownload: newAutoDownload.value,
    });
    newTitle.value = "";
    ElMessage.success(`已加入想看「${title}」`);
    await loadList();
  } catch {
    // handled by interceptor
  } finally {
    adding.value = false;
  }
};

const handleCheckNow = async (item: WatchlistItem) => {
  checkingId.value = item.id;
  try {
    const res = await watchlistApi.checkNow(item.id);
    ElMessage.success(res?.message || `已完成「${item.title}」检索`);
    await loadList();
  } catch {
    // handled by interceptor
  } finally {
    checkingId.value = "";
  }
};

const handleRemove = async (item: WatchlistItem) => {
  removingId.value = item.id;
  try {
    await watchlistApi.remove(item.id);
    items.value = items.value.filter((i) => i.id !== item.id);
    ElMessage.success(`已移除「${item.title}」`);
  } catch {
    // handled by interceptor
  } finally {
    removingId.value = "";
  }
};

const goSearch = (item: WatchlistItem) => {
  router.push({
    path: "/resource",
    query: {
      q: item.title,
      cover: item.cover || "",
      rate: item.rate || "",
      doubanUrl: item.doubanUrl || "",
    },
  });
};

onMounted(() => {
  jellyfinStore.ensureLoaded();
  loadList();
});
</script>

<style scoped lang="scss">
.nf-page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 36px 4% 64px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);

  h1 {
    margin: 0;
    font-size: 28px;
    font-weight: 800;
  }
  p {
    margin: 4px 0 0;
    font-size: 13px;
    color: #8c8c8c;
  }
}

.add-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.add-input {
  flex: 1;
  min-width: 220px;
  height: 36px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #111111;
  color: #ffffff;
  font-size: 13px;
  outline: none;

  &:focus {
    border-color: #ffffff;
  }
}

.add-select {
  height: 36px;
  padding: 0 10px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #111111;
  color: #e5e5e5;
  font-size: 12px;
  outline: none;
}

.auto-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #d4d4d4;
  cursor: pointer;

  input {
    accent-color: var(--nf-red);
  }
}

.watch-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 16px;
}

.watch-skeleton {
  height: 156px;
  border-radius: 6px;
  background: linear-gradient(110deg, #181818 8%, #232323 18%, #181818 33%);
  background-size: 200% 100%;
  animation: shimmer 1.3s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.watch-card {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  gap: 16px;
  padding: 14px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: border-color 0.18s ease, background 0.18s ease;

  &:hover {
    border-color: rgba(255, 255, 255, 0.22);
    background: #1e1e1e;
  }
}

.watch-poster {
  position: relative;
  width: 96px;
  aspect-ratio: 2 / 3;
  border-radius: 4px;
  overflow: hidden;
  background: #111111;
  cursor: pointer;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.poster-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #242424, #121212);
  color: #737373;
  font-size: 22px;
  font-weight: 800;
}

.poster-rate {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(0, 0, 0, 0.8);
  color: var(--nf-green);
  font-size: 10px;
  font-weight: 700;
}

.auto-badge {
  position: absolute;
  left: 6px;
  bottom: 6px;
  padding: 1px 5px;
  border-radius: 3px;
  background: rgba(229, 9, 20, 0.88);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
}

.watch-body {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.watch-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: #ffffff;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.status-pill {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #d4d4d4;

  &.found,
  &.downloaded {
    border-color: rgba(70, 211, 105, 0.55);
    color: var(--nf-green);
  }
  &.failed {
    border-color: rgba(229, 9, 20, 0.55);
    color: #fca5a5;
  }
}

.watch-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: #8c8c8c;
}

.watch-msg {
  margin: 0;
  font-size: 12px;
  color: #a3a3a3;
  line-height: 1.45;
}

.watch-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.btn-red {
  height: 36px;
  padding: 0 18px;
  border: none;
  border-radius: 4px;
  background: var(--nf-red);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--nf-red-hover);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.btn-white {
  height: 36px;
  padding: 0 18px;
  border: none;
  border-radius: 4px;
  background: #ffffff;
  color: #000000;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &.sm {
    height: 30px;
    padding: 0 12px;
    font-size: 12px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.btn-jellyfin {
  height: 30px;
  padding: 0 12px;
  border-radius: 4px;
  background: var(--nf-green);
  color: #09130b;
  font-size: 12px;
  font-weight: 800;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;

  svg {
    width: 11px;
    height: 11px;
  }
}

.btn-outline {
  height: 30px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: transparent;
  color: #e5e5e5;
  font-size: 12px;
  cursor: pointer;

  &:hover {
    border-color: #ffffff;
    color: #ffffff;
  }
  &.danger:hover {
    border-color: var(--nf-red);
    color: var(--nf-red);
  }
}

.empty-box {
  padding: 84px 20px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: 20px;
  }
  p {
    margin: 0 0 8px;
    color: #8c8c8c;
  }
}
</style>
