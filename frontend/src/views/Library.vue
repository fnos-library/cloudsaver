<template>
  <div class="nf-page">
    <div class="page-head">
      <div>
        <h1>NAS 本地片库管理</h1>
        <p>扫描 /downloads/movies、/downloads/tv、/downloads/anime 与 /downloads/concerts，识别已看完影片与疑似重复版本，一键安全释放空间</p>
      </div>
      <button type="button" class="btn-outline" :disabled="loading" @click="loadEntries">
        {{ loading ? "扫描中..." : "重新扫描" }}
      </button>
    </div>

    <!-- Summary Strip -->
    <section class="summary-grid">
      <div class="sum-card">
        <span class="label">片库总条目</span>
        <strong>{{ entries.length }}</strong>
      </div>
      <div class="sum-card">
        <span class="label">占用总空间</span>
        <strong>{{ totalGBText }} GB</strong>
      </div>
      <div class="sum-card">
        <span class="label">已看完可清理</span>
        <strong class="ok">{{ watchedCount }}</strong>
      </div>
      <div class="sum-card">
        <span class="label">疑似重复版本</span>
        <strong :class="duplicateCount > 0 ? 'warn' : ''">{{ duplicateCount }}</strong>
      </div>
    </section>

    <!-- Toolbar -->
    <div class="toolbar">
      <div class="filter-tabs">
        <button
          v-for="tab in filterTabs"
          :key="tab.key"
          type="button"
          class="filter-tab"
          :class="{ active: activeFilter === tab.key }"
          @click="activeFilter = tab.key"
        >
          <span>{{ tab.label }}</span>
          <span class="cnt">{{ tab.count }}</span>
        </button>
      </div>

      <select v-model="sortBy" class="nf-select">
        <option value="size">按体积（大 → 小）</option>
        <option value="mtime">按修改时间（新 → 旧）</option>
        <option value="name">按名称（A → Z）</option>
      </select>
    </div>

    <div v-if="loading && entries.length === 0" class="skel-list">
      <div v-for="n in 8" :key="n" class="skel-row"></div>
    </div>

    <div v-else-if="displayedEntries.length === 0" class="empty-box">
      <h2>当前筛选下暂无本地片库条目</h2>
      <p>尝试切换筛选标签，或点击「重新扫描」刷新 NAS 目录。</p>
    </div>

    <div v-else class="entry-list">
      <article v-for="entry in displayedEntries" :key="entry.id" class="entry-row">
        <div class="entry-main">
          <div class="entry-title-line">
            <span class="lib-tag" :class="entry.library">
              {{ entry.library === "concerts" ? "演唱会" : entry.library === "anime" ? "动漫" : entry.library === "tv" ? "电视剧" : "电影" }}
            </span>
            <h3 :title="entry.name">{{ entry.name }}</h3>
            <span v-if="entry.jellyfin?.resolution" class="spec-tag">
              {{ entry.jellyfin.resolution }}
            </span>
            <span v-if="entry.jellyfin?.played" class="played-tag">已看完</span>
            <span v-if="entry.isDuplicate" class="dup-tag">疑似重复</span>
          </div>

          <div class="entry-meta">
            <span class="size-val">{{ formatGB(entry.sizeGB) }}</span>
            <span>{{ entry.isDir ? `目录 · ${entry.videoCount} 个视频` : "单文件" }}</span>
            <span v-if="entry.mtime">更新于 {{ formatDate(entry.mtime) }}</span>
            <span v-if="entry.jellyfin?.name">Jellyfin：{{ entry.jellyfin.name }}</span>
          </div>
        </div>

        <div class="entry-actions">
          <a
            v-if="entry.jellyfin?.playUrl"
            :href="resolveJellyfinUrl(entry.jellyfin.playUrl)"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-jellyfin"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
            <span>播放</span>
          </a>

          <button
            type="button"
            class="btn-outline danger"
            :disabled="deletingId === entry.id"
            @click="handleDelete(entry)"
          >
            {{ deletingId === entry.id ? "删除中..." : "删除" }}
          </button>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { libraryApi, type LocalLibraryEntry } from "@/api/library";
import { resolveJellyfinUrl } from "@/api/jellyfin";
import { useJellyfinStore } from "@/stores/jellyfin";

type FilterKey = "all" | "watched" | "duplicate" | "movies" | "tv" | "anime" | "concerts";

const jellyfinStore = useJellyfinStore();
const entries = ref<LocalLibraryEntry[]>([]);
const loading = ref(false);
const deletingId = ref("");
const activeFilter = ref<FilterKey>("all");
const sortBy = ref<"size" | "mtime" | "name">("size");

const totalGBText = computed(() => {
  const sum = entries.value.reduce((acc, e) => acc + (Number(e.sizeGB) || 0), 0);
  return sum.toFixed(1);
});

const watchedCount = computed(() => entries.value.filter((e) => e.jellyfin?.played).length);
const duplicateCount = computed(() => entries.value.filter((e) => e.isDuplicate).length);

const filterTabs = computed(() => [
  { key: "all" as const, label: "全部", count: entries.value.length },
  { key: "watched" as const, label: "已看完可清理", count: watchedCount.value },
  { key: "duplicate" as const, label: "疑似重复", count: duplicateCount.value },
  {
    key: "movies" as const,
    label: "电影",
    count: entries.value.filter((e) => e.library === "movies").length,
  },
  {
    key: "tv" as const,
    label: "电视剧",
    count: entries.value.filter((e) => e.library === "tv").length,
  },
  {
    key: "anime" as const,
    label: "动漫",
    count: entries.value.filter((e) => e.library === "anime").length,
  },
  {
    key: "concerts" as const,
    label: "演唱会",
    count: entries.value.filter((e) => e.library === "concerts").length,
  },
]);

const displayedEntries = computed(() => {
  const filtered = entries.value.filter((e) => {
    if (activeFilter.value === "watched") return Boolean(e.jellyfin?.played);
    if (activeFilter.value === "duplicate") return Boolean(e.isDuplicate);
    if (activeFilter.value === "movies") return e.library === "movies";
    if (activeFilter.value === "tv") return e.library === "tv";
    if (activeFilter.value === "anime") return e.library === "anime";
    if (activeFilter.value === "concerts") return e.library === "concerts";
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy.value === "size") return (b.sizeBytes || 0) - (a.sizeBytes || 0);
    if (sortBy.value === "mtime") {
      return new Date(b.mtime || 0).getTime() - new Date(a.mtime || 0).getTime();
    }
    return a.name.localeCompare(b.name, "zh-CN");
  });
});

const formatGB = (gb: number) => {
  if (!gb || gb < 0.01) return "< 0.01 GB";
  return `${gb >= 100 ? gb.toFixed(1) : gb.toFixed(2)} GB`;
};

const formatDate = (raw?: string) => {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("zh-CN");
};

const loadEntries = async () => {
  loading.value = true;
  try {
    entries.value = await libraryApi.getLocal();
  } catch {
    // handled by interceptor
  } finally {
    loading.value = false;
  }
};

const handleDelete = async (entry: LocalLibraryEntry) => {
  try {
    await ElMessageBox.confirm(
      `确定永久删除「${entry.name}」（释放约 ${formatGB(entry.sizeGB)}）？此操作不可撤销，删除后将自动刷新 Jellyfin 片库。`,
      "确认删除本地片源",
      {
        confirmButtonText: "确认删除",
        cancelButtonText: "取消",
        type: "warning",
      }
    );
  } catch {
    return;
  }

  deletingId.value = entry.id;
  try {
    await libraryApi.deleteLocal({
      id: entry.id,
      library: entry.library,
      name: entry.name,
    });
    entries.value = entries.value.filter((e) => e.id !== entry.id);
    jellyfinStore.ensureLoaded(true);
    ElMessage.success(`已删除「${entry.name}」并触发 Jellyfin 刷新`);
  } catch {
    // handled by interceptor
  } finally {
    deletingId.value = "";
  }
};

onMounted(loadEntries);
</script>

<style scoped lang="scss">
.nf-page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 36px 4% 64px;
  display: flex;
  flex-direction: column;
  gap: 22px;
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

.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}

.sum-card {
  padding: 16px 18px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 6px;

  .label {
    font-size: 11px;
    color: #8c8c8c;
    letter-spacing: 0.5px;
  }
  strong {
    font-size: 22px;
    font-weight: 800;
    color: #ffffff;

    &.ok {
      color: var(--nf-green);
    }
    &.warn {
      color: #f59e0b;
    }
  }
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.filter-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: transparent;
  color: #b3b3b3;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    border-color: rgba(255, 255, 255, 0.4);
    color: #ffffff;
  }

  &.active {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
    font-weight: 700;

    .cnt {
      color: #525252;
    }
  }

  .cnt {
    font-size: 11px;
    color: #737373;
  }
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
}

.skel-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skel-row {
  height: 68px;
  border-radius: 4px;
  background: linear-gradient(110deg, #181818 8%, #222222 18%, #181818 33%);
  background-size: 200% 100%;
  animation: shimmer 1.3s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.entry-list {
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.entry-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 4px;
  transition: background 0.15s ease;

  &:hover {
    background: #1f1f1f;
  }
}

.entry-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.entry-title-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;

  h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    color: #ffffff;
    word-break: break-word;
  }
}

.lib-tag {
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #d4d4d4;

  &.concerts {
    border-color: rgba(229, 9, 20, 0.5);
    color: #fca5a5;
  }
}

.spec-tag {
  padding: 1px 6px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  color: #ffffff;
  font-size: 10px;
  font-weight: 700;
}

.played-tag {
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(70, 211, 105, 0.14);
  border: 1px solid rgba(70, 211, 105, 0.5);
  color: var(--nf-green);
  font-size: 10px;
  font-weight: 700;
}

.dup-tag {
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.5);
  color: #fbbf24;
  font-size: 10px;
  font-weight: 700;
}

.entry-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: #8c8c8c;

  .size-val {
    color: #e5e5e5;
    font-weight: 700;
  }
}

.entry-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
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

  &:hover:not(:disabled) {
    border-color: #ffffff;
    color: #ffffff;
  }
  &.danger:hover:not(:disabled) {
    border-color: var(--nf-red);
    color: var(--nf-red);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.empty-box {
  padding: 72px 20px;
  text-align: center;
  color: #8c8c8c;

  h2 {
    margin: 0 0 8px;
    color: #ffffff;
    font-size: 19px;
  }
  p {
    margin: 0;
    font-size: 13px;
  }
}

@media (max-width: 720px) {
  .entry-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
