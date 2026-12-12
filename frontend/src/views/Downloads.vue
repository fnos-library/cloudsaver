<template>
  <div class="nf-page">
    <div class="page-head">
      <div>
        <h1>NAS 下载队列</h1>
        <p>容器内 BaiduPCS-Go 直连百度网盘高速下载至飞牛 NAS 媒体库</p>
      </div>
      <button class="btn-outline" @click="fetchTasks">刷新</button>
    </div>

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
            <button class="btn-outline" @click="toggleLog(task.id)">
              {{ expandedLogs[task.id] ? "隐藏日志" : "日志" }}
            </button>
            <button class="btn-outline danger" @click="handleDelete(task)">
              {{ task.status === "downloading" || task.status === "transferring" ? "取消" : "移除" }}
            </button>
          </div>
        </div>

        <div class="task-meta">
          <span>目标库: {{ task.library === "concerts" ? "演唱会" : "影视" }} ({{ task.saveToDir }})</span>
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
  gap: 8px;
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
  &.danger:hover {
    border-color: var(--nf-red);
    color: var(--nf-red);
  }
}
</style>
