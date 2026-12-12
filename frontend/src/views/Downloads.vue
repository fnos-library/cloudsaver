<template>
  <div class="downloads-page">
    <div class="page-head">
      <div>
        <h1>NAS 下载队列</h1>
        <p>容器内 BaiduPCS-Go 直连百度网盘 VIP 高速下载至飞牛 NAS 媒体目录</p>
      </div>
      <button class="btn-glass" @click="fetchTasks">↻ 刷新</button>
    </div>

    <div v-if="tasks.length === 0" class="empty-panel">
      <div class="empty-emoji">⬇️</div>
      <h2>暂无下载任务</h2>
      <p>在「发现影视」或「百度网盘搜索」中选择资源后，点击「一键下载到 NAS」即可开始。</p>
      <button class="btn-netflix" @click="router.push('/douban')">去发现热门影视</button>
    </div>

    <div v-else class="task-list">
      <article v-for="task in tasks" :key="task.id" class="task-card">
        <div class="task-top">
          <div class="task-title-wrap">
            <span class="status-pill" :class="task.status">{{ statusLabel(task.status) }}</span>
            <h3 class="task-title">{{ task.title }}</h3>
          </div>
          <div class="task-actions">
            <button class="btn-tiny" @click="toggleLog(task.id)">
              {{ expandedLogs[task.id] ? "隐藏日志" : "查看日志" }}
            </button>
            <button class="btn-tiny danger" @click="handleDelete(task)">
              {{ task.status === "downloading" || task.status === "transferring" ? "取消" : "移除" }}
            </button>
          </div>
        </div>

        <div class="task-meta">
          <span>目标库: {{ task.library === "concerts" ? "演唱会" : "影视" }} ({{ task.saveToDir }})</span>
          <span v-if="task.speed" class="speed-tag">⚡ {{ task.speed }}</span>
          <span v-if="task.downloaded && task.totalSize">
            {{ task.downloaded }} / {{ task.totalSize }}
          </span>
        </div>

        <!-- Progress Bar -->
        <div class="progress-track">
          <div
            class="progress-fill"
            :class="task.status"
            :style="{ width: `${task.progress}%` }"
          ></div>
        </div>

        <div class="task-msg">{{ task.message }}</div>

        <pre v-if="expandedLogs[task.id]" class="task-logs">{{ (task.logs || []).join("\n") }}</pre>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { baiduApi, type BaiduDownloadTask } from "@/api/baidu";

const router = useRouter();
const tasks = ref<BaiduDownloadTask[]>([]);
const expandedLogs = reactive<Record<string, boolean>>({});
let pollTimer: number | undefined;

const statusLabel = (s: BaiduDownloadTask["status"]) => {
  const map: Record<BaiduDownloadTask["status"], string> = {
    transferring: "转存中",
    downloading: "下载中",
    completed: "已完成",
    failed: "失败",
    cancelled: "已取消",
  };
  return map[s] || s;
};

const fetchTasks = async () => {
  try {
    tasks.value = await baiduApi.getTasks();
  } catch {
    // ignore
  }
};

const toggleLog = (id: string) => {
  expandedLogs[id] = !expandedLogs[id];
};

const handleDelete = async (task: BaiduDownloadTask) => {
  try {
    await baiduApi.deleteTask(task.id);
    ElMessage.success(
      task.status === "downloading" || task.status === "transferring" ? "已取消任务" : "已移除记录"
    );
    await fetchTasks();
  } catch {
    // handled by interceptor
  }
};

onMounted(() => {
  fetchTasks();
  pollTimer = window.setInterval(fetchTasks, 2000);
});

onUnmounted(() => {
  if (pollTimer) window.clearInterval(pollTimer);
});
</script>

<style scoped lang="scss">
.downloads-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;

  h1 {
    margin: 0;
    font-size: 26px;
    font-weight: 800;
    color: #fff;
  }
  p {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--cs-text-secondary);
  }
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.task-card {
  padding: 18px 20px;
  border-radius: 16px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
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

.task-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.status-pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;

  &.transferring {
    background: rgba(99, 102, 241, 0.22);
    color: #a5b4fc;
  }
  &.downloading {
    background: rgba(59, 130, 246, 0.22);
    color: #60a5fa;
  }
  &.completed {
    background: rgba(16, 185, 129, 0.2);
    color: #34d399;
  }
  &.failed {
    background: rgba(239, 68, 68, 0.2);
    color: #f87171;
  }
  &.cancelled {
    background: rgba(148, 163, 184, 0.2);
    color: #cbd5e1;
  }
}

.task-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #fff;
}

.task-actions {
  display: flex;
  gap: 8px;
}

.btn-tiny {
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: rgba(255, 255, 255, 0.12);
  }
  &.danger:hover {
    background: rgba(239, 68, 68, 0.18);
    border-color: rgba(239, 68, 68, 0.45);
    color: #fca5a5;
  }
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 12px;
  color: var(--cs-text-secondary);
}

.speed-tag {
  color: #34d399;
  font-weight: 700;
}

.progress-track {
  height: 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.4s ease;
  background: var(--cs-indigo);

  &.downloading {
    background: linear-gradient(90deg, #3b82f6, #6366f1, #e50914);
  }
  &.completed {
    background: var(--cs-emerald);
  }
  &.failed {
    background: #ef4444;
  }
}

.task-msg {
  font-size: 13px;
  color: #cbd5e1;
}

.task-logs {
  margin: 4px 0 0;
  padding: 12px;
  border-radius: 10px;
  background: #070b14;
  border: 1px solid var(--cs-border);
  color: #94a3b8;
  font-size: 12px;
  line-height: 1.5;
  max-height: 220px;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-all;
}

.empty-panel {
  padding: 72px 24px;
  text-align: center;
  border-radius: 18px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: 20px;
    color: #fff;
  }
  p {
    margin: 0 0 8px;
    color: var(--cs-text-secondary);
    font-size: 14px;
  }
}

.empty-emoji {
  font-size: 42px;
}

.btn-glass {
  height: 38px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.btn-netflix {
  height: 40px;
  padding: 0 22px;
  border: none;
  border-radius: 10px;
  background: var(--cs-red);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
</style>
