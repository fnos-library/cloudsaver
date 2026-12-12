<template>
  <div class="nf-page">
    <div class="page-head">
      <div>
        <div class="head-title-row">
          <h1>NAS 下载队列</h1>
          <span class="stream-pill" :class="sseConnected ? 'live' : 'poll'">
            <span class="dot"></span>
            <span>{{ sseConnected ? "SSE 实时" : "轮询模式" }}</span>
          </span>
        </div>
        <p>容器内 BaiduPCS-Go 直连百度网盘高速下载至飞牛 NAS 媒体库</p>
      </div>
      <div class="head-actions">
        <button type="button" class="btn-red" @click="openAddLinkModal">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
            <line x1="12" y1="5" x2="12" y2="19" stroke-linecap="round" />
            <line x1="5" y1="12" x2="19" y2="12" stroke-linecap="round" />
          </svg>
          <span>添加百度网盘链接</span>
        </button>
        <button class="btn-outline" @click="refreshAll">刷新</button>
      </div>
    </div>

    <section v-if="disk" class="disk-strip">
      <div class="disk-strip-head">
        <div class="disk-title">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="4" width="20" height="16" rx="2" />
            <line x1="2" y1="14" x2="22" y2="14" />
            <circle cx="17" cy="17" r="1" fill="currentColor" stroke="none" />
          </svg>
          <span>NAS 影视存储空间</span>
        </div>
        <div class="disk-numbers">
          <strong>可用 {{ disk.freeGB }} GB</strong>
          <span class="sep">/</span>
          <span>总计 {{ disk.totalGB }} GB</span>
          <span class="pct" :class="diskLevel">（已用 {{ disk.usedPercent }}%）</span>
        </div>
      </div>
      <div class="disk-bar">
        <div
          class="disk-bar-fill"
          :class="diskLevel"
          :style="{ width: `${Math.min(100, Math.max(0, disk.usedPercent))}%` }"
        ></div>
      </div>
    </section>

    <div v-if="tasks.length === 0" class="empty-box">
      <h2>暂无下载任务</h2>
      <p>在首页或百度片源页点击「下载到 NAS」后，任务进度将实时显示在这里。</p>
      <button class="btn-white" @click="router.push('/douban')">浏览热门影视</button>
    </div>

    <div v-else class="task-list">
      <article v-for="task in tasks" :key="task.id" class="task-row">
        <div class="task-top">
          <div class="task-title-group">
            <span class="state-tag" :class="task.status">{{ statusLabel(task.status) }}</span>
            <h3>{{ task.title }}</h3>
          </div>
          <div class="task-btns">
            <a
              v-if="task.status === 'completed'"
              :href="taskJellyfinUrl(task)"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-jellyfin"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
              <span>前往 Jellyfin 观看</span>
            </a>
            <button
              v-if="task.status === 'failed' || task.status === 'cancelled'"
              type="button"
              class="btn-outline retry"
              :disabled="retryingId === task.id"
              @click="handleRetry(task)"
            >
              {{ retryingId === task.id ? "重试中..." : "重试" }}
            </button>
            <button class="btn-outline" @click="toggleLog(task.id)">
              {{ expandedLogs[task.id] ? "隐藏日志" : "日志" }}
            </button>
            <button class="btn-outline danger" @click="handleDelete(task)">
              {{
                task.status === "queued" ||
                task.status === "downloading" ||
                task.status === "transferring"
                  ? "取消"
                  : "移除"
              }}
            </button>
          </div>
        </div>

        <div class="task-meta">
          <span>目标库: {{ task.library === "concerts" ? "演唱会" : task.library === "anime" ? "动漫" : task.library === "tv" ? "电视剧" : "电影" }} ({{ task.saveToDir }})</span>
          <span v-if="task.speed" class="speed">{{ task.speed }}</span>
          <span v-if="task.downloaded && task.totalSize">{{ task.downloaded }} / {{ task.totalSize }}</span>
        </div>

        <div class="progress-bar">
          <div class="progress-fill" :class="task.status" :style="{ width: `${task.progress}%` }"></div>
        </div>

        <div class="task-msg">{{ task.message }}</div>

        <pre v-if="expandedLogs[task.id]" class="task-logs">{{ (task.logs || []).join("\n") }}</pre>
      </article>
    </div>

    <!-- Add Direct Baidu Share Link Modal -->
    <el-dialog v-model="addModalVisible" title="添加百度网盘链接" width="540px" destroy-on-close>
      <div class="add-modal-body">
        <p class="add-hint">
          支持直接粘贴完整分享文本（自动识别 <code>pan.baidu.com/s/...</code> 与提取码），确认后将打开文件选择与入库弹窗。
        </p>
        <textarea
          v-model="rawShareText"
          rows="3"
          class="add-textarea"
          placeholder="例如：https://pan.baidu.com/s/1xxxxxx 提取码: abcd"
        ></textarea>
      </div>
      <template #footer>
        <div class="add-modal-foot">
          <button type="button" class="btn-outline" @click="addModalVisible = false">取消</button>
          <button type="button" class="btn-red" @click="submitAddLink">解析并选择文件</button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { baiduApi, type BaiduDownloadTask, type BaiduDiskInfo } from "@/api/baidu";
import { resolveJellyfinUrl } from "@/api/jellyfin";
import { useJellyfinStore } from "@/stores/jellyfin";
import { parseBaiduShareInput } from "@/utils/baiduLink";
import { STORAGE_KEYS } from "@/constants/storage";

const router = useRouter();
const jellyfinStore = useJellyfinStore();
const tasks = ref<BaiduDownloadTask[]>([]);
const disk = ref<BaiduDiskInfo | null>(null);
const expandedLogs = reactive<Record<string, boolean>>({});
const retryingId = ref("");
const addModalVisible = ref(false);
const rawShareText = ref("");
const sseConnected = ref(false);
let eventSource: EventSource | null = null;
let sseReconnectTimer: number | undefined;
let pollTimer: number | undefined;
let unmounted = false;
const prevStatusMap = new Map<string, BaiduDownloadTask["status"]>();

const isActiveStatus = (s: BaiduDownloadTask["status"]) =>
  s === "queued" || s === "transferring" || s === "downloading";

const taskJellyfinUrl = (task: BaiduDownloadTask) => {
  const match =
    jellyfinStore.matchTitle(task.canonicalName || task.title) ||
    jellyfinStore.matchTitle(task.title);
  return resolveJellyfinUrl(match?.playUrl || "/jellyfin");
};

const diskLevel = computed(() => {
  const pct = disk.value?.usedPercent ?? 0;
  if (pct >= 90) return "danger";
  if (pct >= 80) return "warn";
  return "ok";
});

const statusLabel = (s: BaiduDownloadTask["status"]) => {
  const map: Record<BaiduDownloadTask["status"], string> = {
    queued: "排队中",
    transferring: "转存中",
    downloading: "下载中",
    completed: "已完成",
    failed: "失败",
    cancelled: "已取消",
  };
  return map[s] || s;
};

const applyTaskSnapshot = (next: BaiduDownloadTask[]) => {
  let newlyCompleted = false;
  for (const t of next) {
    const prev = prevStatusMap.get(t.id);
    if (prev && prev !== "completed" && t.status === "completed") {
      newlyCompleted = true;
    }
    prevStatusMap.set(t.id, t.status);
  }
  tasks.value = next;
  if (newlyCompleted) {
    jellyfinStore.ensureLoaded(true);
    fetchDisk();
  }
};

const closeSSE = () => {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  sseConnected.value = false;
  if (sseReconnectTimer) {
    window.clearTimeout(sseReconnectTimer);
    sseReconnectTimer = undefined;
  }
};

const connectSSE = () => {
  if (unmounted || document.hidden || typeof EventSource === "undefined") return;
  closeSSE();

  const baseURL = (import.meta.env.VITE_API_BASE_URL as string) || "";
  const url = `${baseURL}/api/baidu/tasks/stream`;
  try {
    const es = new EventSource(url);
    eventSource = es;
    es.onopen = () => {
      sseConnected.value = true;
      if (pollTimer) {
        window.clearTimeout(pollTimer);
        pollTimer = undefined;
      }
    };
    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        const list = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.tasks)
            ? parsed.tasks
            : Array.isArray(parsed?.data)
              ? parsed.data
              : null;
        if (list) {
          applyTaskSnapshot(list as BaiduDownloadTask[]);
        }
      } catch {
        // ignore keepalive or malformed frame
      }
    };
    es.onerror = () => {
      es.close();
      if (eventSource === es) {
        eventSource = null;
      }
      sseConnected.value = false;
      schedulePoll();
      if (!unmounted && !document.hidden) {
        sseReconnectTimer = window.setTimeout(() => {
          connectSSE();
        }, 15000);
      }
    };
  } catch {
    sseConnected.value = false;
    schedulePoll();
  }
};

const schedulePoll = () => {
  if (pollTimer) {
    window.clearTimeout(pollTimer);
    pollTimer = undefined;
  }
  if (unmounted || document.hidden || sseConnected.value) return;
  const hasActive = tasks.value.some((t) => isActiveStatus(t.status));
  if (!hasActive) return;
  pollTimer = window.setTimeout(async () => {
    await fetchTasks();
    schedulePoll();
  }, 2000);
};

const fetchTasks = async () => {
  try {
    const next = await baiduApi.getTasks();
    applyTaskSnapshot(next);
  } catch {
    // ignore
  }
};

const fetchDisk = async () => {
  try {
    const status = await baiduApi.getStatus();
    if (status?.disk) {
      disk.value = status.disk;
    }
  } catch {
    // ignore
  }
};

const refreshAll = async () => {
  await Promise.all([fetchTasks(), fetchDisk()]);
  schedulePoll();
};

const openAddLinkModal = () => {
  rawShareText.value = "";
  addModalVisible.value = true;
};

const submitAddLink = () => {
  const parsed = parseBaiduShareInput(rawShareText.value);
  if (!parsed) {
    ElMessage.warning("未识别到有效的百度网盘分享链接（pan.baidu.com/s/...）");
    return;
  }
  addModalVisible.value = false;
  router.push({
    path: "/resource",
    query: {
      directUrl: parsed.url,
      ...(parsed.pwd ? { directPwd: parsed.pwd } : {}),
    },
  });
};

const handleRetry = async (task: BaiduDownloadTask) => {
  retryingId.value = task.id;
  try {
    await baiduApi.retryTask(task.id);
    ElMessage.success(`已重新提交「${task.title}」`);
    await fetchTasks();
    schedulePoll();
  } catch {
    // handled by interceptor
  } finally {
    retryingId.value = "";
  }
};

const toggleLog = (id: string) => {
  expandedLogs[id] = !expandedLogs[id];
};

const handleDelete = async (task: BaiduDownloadTask) => {
  try {
    await baiduApi.deleteTask(task.id);
    ElMessage.success(isActiveStatus(task.status) ? "已取消任务" : "已移除记录");
    await fetchTasks();
    schedulePoll();
  } catch {
    // handled by interceptor
  }
};

const onVisibilityChange = () => {
  if (document.hidden) {
    closeSSE();
    if (pollTimer) {
      window.clearTimeout(pollTimer);
      pollTimer = undefined;
    }
  } else {
    fetchTasks().then(() => {
      connectSSE();
      schedulePoll();
    });
  }
};

onMounted(() => {
  document.addEventListener("visibilitychange", onVisibilityChange);
  jellyfinStore.ensureLoaded();
  fetchDisk();
  fetchTasks().then(() => {
    connectSSE();
    schedulePoll();
  });
});

onUnmounted(() => {
  unmounted = true;
  document.removeEventListener("visibilitychange", onVisibilityChange);
  closeSSE();
  if (pollTimer) window.clearTimeout(pollTimer);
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

.head-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stream-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: #a3a3a3;

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #737373;
  }

  &.live {
    border-color: rgba(70, 211, 105, 0.45);
    background: rgba(70, 211, 105, 0.12);
    color: var(--nf-green);

    .dot {
      background: var(--nf-green);
      box-shadow: 0 0 6px rgba(70, 211, 105, 0.7);
    }
  }
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.btn-red {
  height: 32px;
  padding: 0 14px;
  border: none;
  border-radius: 4px;
  background: var(--nf-red);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;

  svg {
    width: 14px;
    height: 14px;
  }

  &:hover {
    background: var(--nf-red-hover);
  }
}

.disk-strip {
  padding: 16px 18px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.disk-strip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
}

.disk-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: #e5e5e5;

  svg {
    width: 16px;
    height: 16px;
    color: #a3a3a3;
  }
}

.disk-numbers {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  color: #a3a3a3;

  strong {
    font-size: 14px;
    color: #ffffff;
  }
  .sep {
    opacity: 0.45;
  }
  .pct {
    font-weight: 600;
    &.ok {
      color: var(--nf-green);
    }
    &.warn {
      color: #f59e0b;
    }
    &.danger {
      color: var(--nf-red);
    }
  }
}

.disk-bar {
  height: 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.disk-bar-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.35s ease;

  &.ok {
    background: var(--nf-green);
  }
  &.warn {
    background: #f59e0b;
  }
  &.danger {
    background: var(--nf-red);
  }
}

.task-list {
  display: flex;
  flex-direction: column;
}

.task-row {
  padding: 20px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.task-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.task-title-group {
  display: flex;
  align-items: center;
  gap: 10px;

  h3 {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }
}

.state-tag {
  padding: 2px 8px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid rgba(255, 255, 255, 0.25);
  color: #e5e5e5;

  &.queued {
    border-color: rgba(245, 158, 11, 0.6);
    color: #fbbf24;
  }
  &.downloading {
    border-color: var(--nf-red);
    color: var(--nf-red);
  }
  &.completed {
    border-color: var(--nf-green);
    color: var(--nf-green);
  }
  &.failed {
    background: rgba(229, 9, 20, 0.18);
    border-color: var(--nf-red);
    color: #fca5a5;
  }
}

.task-btns {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-jellyfin {
  height: 32px;
  padding: 0 13px;
  border-radius: 4px;
  border: none;
  background: var(--nf-green);
  color: #09130b;
  font-size: 12px;
  font-weight: 800;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  transition: filter 0.16s ease;

  svg {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
  }

  &:hover {
    filter: brightness(1.08);
  }
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 12px;
  color: #8c8c8c;

  .speed {
    color: var(--nf-green);
    font-weight: 700;
  }
}

.progress-bar {
  height: 4px;
  background: rgba(255, 255, 255, 0.14);
  border-radius: 2px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: var(--nf-red);
  transition: width 0.35s ease;

  &.completed {
    background: var(--nf-green);
  }
}

.task-msg {
  font-size: 13px;
  color: #b3b3b3;
}

.task-logs {
  margin: 4px 0 0;
  padding: 12px;
  border-radius: 4px;
  background: #0b0b0b;
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: #a3a3a3;
  font-size: 12px;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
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

.btn-white {
  height: 38px;
  padding: 0 22px;
  border: none;
  border-radius: 4px;
  background: #fff;
  color: #000;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.btn-outline {
  height: 32px;
  padding: 0 13px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: transparent;
  color: #e5e5e5;
  font-size: 12px;
  cursor: pointer;

  &:hover {
    border-color: #fff;
    color: #fff;
  }
  &.retry:hover {
    border-color: var(--nf-green);
    color: var(--nf-green);
  }
  &.danger:hover {
    border-color: var(--nf-red);
    color: var(--nf-red);
  }
}

.add-modal-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.add-hint {
  margin: 0;
  font-size: 13px;
  color: #a3a3a3;
  line-height: 1.5;

  code {
    padding: 1px 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }
}

.add-textarea {
  width: 100%;
  padding: 12px 14px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #111111;
  color: #ffffff;
  font-size: 13px;
  outline: none;
  resize: vertical;

  &:focus {
    border-color: #ffffff;
  }
}

.add-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
