<template>
  <div class="nf-page">
    <div class="page-head">
      <h1>系统与百度网盘设置</h1>
      <p>容器内 BaiduPCS-Go 状态、NAS 媒体库挂载与 Cookie 凭据管理</p>
    </div>

    <section class="status-grid">
      <div class="stat-card">
        <span class="label">百度网盘 API</span>
        <strong :class="status?.cookieValid ? 'ok' : 'warn'">
          {{ status?.cookieValid ? "已连接" : "未就绪" }}
        </strong>
        <span class="sub">{{ status?.cookieMessage || "检测中..." }}</span>
      </div>

      <div class="stat-card">
        <span class="label">容器内 BaiduPCS-Go</span>
        <strong :class="status?.pcsReady && status?.pcsLoggedIn ? 'ok' : 'warn'">
          {{ status?.pcsReady && status?.pcsLoggedIn ? "已登录就绪" : "待登录" }}
        </strong>
        <span class="sub">转存目录 {{ status?.baiduSaveDir || "/media" }}</span>
      </div>

      <div class="stat-card">
        <span class="label">NAS 媒体库挂载</span>
        <div class="libs">
          <div v-for="lib in status?.libraries || []" :key="lib.key">
            {{ lib.label }} · <code>{{ lib.dir }}</code>
          </div>
        </div>
      </div>
    </section>

    <section class="cookie-panel">
      <h2>更新百度网盘 Cookie</h2>
      <p>
        默认复用宿主机挂载的 <code>/app/config/baidu_cookie</code> 与 <code>/app/pcs-config</code>。
        Cookie 过期时可在此粘贴新的 <code>BDUSS=...; STOKEN=...</code>，保存后自动同步登录容器内 BaiduPCS-Go。
      </p>
      <textarea
        v-model="cookieInput"
        rows="3"
        placeholder="BDUSS=...; STOKEN=...;"
      ></textarea>
      <div class="actions">
        <button class="btn-red" :disabled="saving" @click="handleSaveCookie">
          {{ saving ? "正在保存并登录..." : "保存并同步登录" }}
        </button>
        <button class="btn-outline" @click="loadStatus">重新检测</button>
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
.nf-page {
  max-width: 1000px;
  margin: 0 auto;
  padding: 36px 4% 64px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.page-head {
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

.status-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
}

.stat-card {
  padding: 20px;
  border-radius: 4px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 8px;

  .label {
    font-size: 11px;
    letter-spacing: 1px;
    text-transform: uppercase;
    color: #8c8c8c;
  }
  strong {
    font-size: 20px;
    font-weight: 700;
    &.ok {
      color: var(--nf-green);
    }
    &.warn {
      color: #f59e0b;
    }
  }
  .sub {
    font-size: 12px;
    color: #a3a3a3;
  }
}

.libs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: #d4d4d4;

  code {
    color: #ffffff;
    font-size: 12px;
  }
}

.cookie-panel {
  padding: 24px;
  border-radius: 4px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 18px;
  }
  p {
    margin: 0;
    font-size: 13px;
    color: #a3a3a3;
    line-height: 1.6;
    code {
      padding: 1px 6px;
      border-radius: 3px;
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }
  }
  textarea {
    width: 100%;
    padding: 12px 14px;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.16);
    background: #111111;
    color: #ffffff;
    font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 13px;
    outline: none;

    &:focus {
      border-color: #ffffff;
    }
  }
}

.actions {
  display: flex;
  gap: 10px;
}

.btn-red {
  height: 38px;
  padding: 0 20px;
  border: none;
  border-radius: 4px;
  background: var(--nf-red);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.btn-outline {
  height: 38px;
  padding: 0 16px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: transparent;
  color: #fff;
  font-size: 13px;
  cursor: pointer;
}
</style>
