<template>
  <div class="settings-page">
    <div class="page-head">
      <h1>系统与百度网盘设置</h1>
      <p>查看容器内 BaiduPCS-Go 状态、挂载媒体库路径，或在 Cookie 过期时更新凭据</p>
    </div>

    <!-- Live Status Grid -->
    <section class="status-grid">
      <div class="info-card">
        <div class="card-label">百度网盘 API 状态</div>
        <div class="card-val" :class="status?.cookieValid ? 'ok' : 'warn'">
          {{ status?.cookieValid ? "● 已连接" : "● 未就绪" }}
        </div>
        <div class="card-sub">{{ status?.cookieMessage || "检测中..." }}</div>
      </div>

      <div class="info-card">
        <div class="card-label">容器内 BaiduPCS-Go</div>
        <div class="card-val" :class="status?.pcsReady && status?.pcsLoggedIn ? 'ok' : 'warn'">
          {{ status?.pcsReady && status?.pcsLoggedIn ? "● 已登录就绪" : "● 待登录" }}
        </div>
        <div class="card-sub">转存目录: {{ status?.baiduSaveDir || "/media" }}</div>
      </div>

      <div class="info-card">
        <div class="card-label">NAS 媒体库挂载</div>
        <div class="lib-list">
          <div v-for="lib in status?.libraries || []" :key="lib.key" class="lib-item">
            <strong>{{ lib.label }}</strong> → <code>{{ lib.dir }}</code>
          </div>
        </div>
      </div>
    </section>

    <!-- Update Baidu Cookie -->
    <section class="panel-card">
      <h2>更新百度网盘 Cookie</h2>
      <p class="panel-desc">
        默认直接复用宿主机挂载的 <code>/app/config/baidu_cookie</code> 与 <code>/app/pcs-config</code>。
        当 Cookie 过期时，可在此粘贴新的 <code>BDUSS=...; STOKEN=...</code>，保存后会自动同步登录容器内的 BaiduPCS-Go（不回显明文）。
      </p>
      <textarea
        v-model="cookieInput"
        rows="3"
        class="cookie-textarea"
        placeholder="BDUSS=...; STOKEN=...;"
      ></textarea>
      <div class="panel-actions">
        <button class="btn-netflix" :disabled="saving" @click="handleSaveCookie">
          {{ saving ? "正在保存并登录..." : "保存 Cookie 并同步 BaiduPCS-Go" }}
        </button>
        <button class="btn-glass" @click="loadStatus">↻ 重新检测状态</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { ElMessage } from "element-plus";
import { baiduApi, type BaiduStatus } from "@/api/baidu";

const status = ref<BaiduStatus | null>(null);
const cookieInput = ref("");
const saving = ref(false);

const loadStatus = async () => {
  try {
    status.value = await baiduApi.getStatus();
  } catch {
    // ignore
  }
};

const handleSaveCookie = async () => {
  if (!cookieInput.value.trim()) {
    ElMessage.warning("请先输入百度网盘 Cookie");
    return;
  }
  saving.value = true;
  try {
    const res = await baiduApi.updateCookie(cookieInput.value);
    cookieInput.value = "";
    ElMessage.success(res?.message || "Cookie 更新成功");
    await loadStatus();
  } catch {
    // handled by interceptor
  } finally {
    saving.value = false;
  }
};

onMounted(loadStatus);
</script>

<style scoped lang="scss">
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 22px;
  max-width: 960px;
}

.page-head {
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

.status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
}

.info-card {
  padding: 18px;
  border-radius: 16px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--cs-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.card-val {
  font-size: 18px;
  font-weight: 800;
  &.ok {
    color: var(--cs-emerald);
  }
  &.warn {
    color: var(--cs-amber);
  }
}

.card-sub {
  font-size: 12px;
  color: var(--cs-text-secondary);
}

.lib-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: #cbd5e1;
  code {
    color: #93c5fd;
    font-size: 12px;
  }
}

.panel-card {
  padding: 22px;
  border-radius: 16px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  display: flex;
  flex-direction: column;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 18px;
    color: #fff;
  }
}

.panel-desc {
  margin: 0;
  font-size: 13px;
  color: var(--cs-text-secondary);
  line-height: 1.6;
  code {
    padding: 1px 6px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.08);
    color: #c7d2fe;
  }
}

.cookie-textarea {
  width: 100%;
  padding: 12px 14px;
  border-radius: 12px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(11, 15, 25, 0.7);
  color: #f8fafc;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 13px;
  outline: none;
  resize: vertical;

  &:focus {
    border-color: var(--cs-indigo);
  }
}

.panel-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.btn-netflix {
  height: 40px;
  padding: 0 20px;
  border: none;
  border-radius: 10px;
  background: var(--cs-red);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.btn-glass {
  height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(255, 255, 255, 0.06);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
</style>
