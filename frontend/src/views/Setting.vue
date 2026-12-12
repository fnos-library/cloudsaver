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

      <div class="stat-card">
        <span class="label">NAS 影视存储空间</span>
        <template v-if="status?.disk">
          <strong :class="diskLevel">可用 {{ status.disk.freeGB }} GB</strong>
          <div class="disk-bar">
            <div
              class="disk-bar-fill"
              :class="diskLevel"
              :style="{ width: `${Math.min(100, Math.max(0, status.disk.usedPercent))}%` }"
            ></div>
          </div>
          <span class="sub">
            总计 {{ status.disk.totalGB }} GB · 已用 {{ status.disk.usedPercent }}%
          </span>
        </template>
        <template v-else>
          <strong class="muted">检测中</strong>
          <span class="sub">等待读取 /downloads/movies 磁盘用量</span>
        </template>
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

    <section class="cookie-panel">
      <h2>下载与推送设置</h2>
      <p>配置下载限速、夜间下载窗口、百度网盘自动清理策略，以及 Webhook / Bark 到货推送通知。</p>

      <div class="pref-row-2">
        <div class="pref-field">
          <label for="rate-limit-select">单任务最大下载限速</label>
          <select id="rate-limit-select" v-model="prefs.maxDownloadRate" class="pref-select">
            <option value="">不限速（全速下载）</option>
            <option value="5M">5 MB/s</option>
            <option value="10M">10 MB/s</option>
            <option value="20M">20 MB/s</option>
            <option value="40M">40 MB/s</option>
          </select>
        </div>

        <div class="pref-field">
          <label>夜间下载时间窗口</label>
          <div class="night-controls">
            <label class="night-switch">
              <input v-model="prefs.nightWindowEnabled" type="checkbox" />
              <span>仅在夜间开始队列下载</span>
            </label>
            <div v-if="prefs.nightWindowEnabled" class="night-times">
              <input v-model="prefs.nightWindowStart" type="time" class="time-input" />
              <span class="time-sep">至</span>
              <input v-model="prefs.nightWindowEnd" type="time" class="time-input" />
            </div>
          </div>
        </div>
      </div>

      <label class="pref-toggle">
        <input v-model="prefs.autoCleanBaiduRemote" type="checkbox" />
        <div>
          <strong>下载成功后自动清理百度网盘转存副本</strong>
          <span>NAS 下载并入库成功后，自动删除百度网盘 <code>/media</code> 下的临时转存文件以节省网盘空间。</span>
        </div>
      </label>

      <div class="pref-field">
        <label for="lark-url">飞书机器人 Webhook（交互卡片推送，可选）</label>
        <input
          id="lark-url"
          v-model="prefs.notifyLarkWebhookUrl"
          type="text"
          class="pref-input"
          placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
        />
      </div>

      <div class="pref-field">
        <label for="webhook-url">通用 Webhook 通知地址（可选）</label>
        <input
          id="webhook-url"
          v-model="prefs.notifyWebhookUrl"
          type="text"
          class="pref-input"
          placeholder="https://example.com/webhook"
        />
      </div>

      <div class="pref-field">
        <label for="bark-url">Bark 推送地址（可选）</label>
        <input
          id="bark-url"
          v-model="prefs.notifyBarkUrl"
          type="text"
          class="pref-input"
          placeholder="https://api.day.app/YOUR_KEY"
        />
      </div>

      <div class="actions">
        <button class="btn-red" :disabled="savingPrefs" @click="handleSavePrefs">
          {{ savingPrefs ? "保存中..." : "保存偏好设置" }}
        </button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from "vue";
import { ElMessage } from "element-plus";
import { baiduApi, type BaiduStatus, type BaiduPreferences } from "@/api/baidu";

const status = ref<BaiduStatus | null>(null);
const cookieInput = ref("");
const saving = ref(false);
const savingPrefs = ref(false);
const prefs = reactive<BaiduPreferences>({
  autoCleanBaiduRemote: false,
  notifyWebhookUrl: "",
  notifyBarkUrl: "",
  notifyLarkWebhookUrl: "",
  maxDownloadRate: "",
  nightWindowEnabled: false,
  nightWindowStart: "23:00",
  nightWindowEnd: "07:00",
});

const diskLevel = computed(() => {
  const pct = status.value?.disk?.usedPercent ?? 0;
  if (pct >= 90) return "danger";
  if (pct >= 80) return "warn";
  return "ok";
});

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

const loadPreferences = async () => {
  try {
    const data = await baiduApi.getPreferences();
    if (data) {
      prefs.autoCleanBaiduRemote = Boolean(data.autoCleanBaiduRemote);
      prefs.notifyWebhookUrl = data.notifyWebhookUrl || "";
      prefs.notifyBarkUrl = data.notifyBarkUrl || "";
      prefs.maxDownloadRate = data.maxDownloadRate || "";
      prefs.nightWindowEnabled = Boolean(data.nightWindowEnabled);
      prefs.nightWindowStart = data.nightWindowStart || "23:00";
      prefs.nightWindowEnd = data.nightWindowEnd || "07:00";
    }
  } catch {
    // ignore
  }
};

const handleSavePrefs = async () => {
  savingPrefs.value = true;
  try {
    await baiduApi.savePreferences({
      autoCleanBaiduRemote: prefs.autoCleanBaiduRemote,
      notifyWebhookUrl: prefs.notifyWebhookUrl.trim(),
      notifyBarkUrl: prefs.notifyBarkUrl.trim(),
      notifyLarkWebhookUrl: (prefs.notifyLarkWebhookUrl || "").trim(),
      maxDownloadRate: prefs.maxDownloadRate || "",
      nightWindowEnabled: Boolean(prefs.nightWindowEnabled),
      nightWindowStart: prefs.nightWindowStart || "23:00",
      nightWindowEnd: prefs.nightWindowEnd || "07:00",
    });
    ElMessage.success("偏好设置已保存");
  } catch {
    // handled by interceptor
  } finally {
    savingPrefs.value = false;
  }
};

onMounted(() => {
  loadStatus();
  loadPreferences();
});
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
    &.danger {
      color: var(--nf-red);
    }
    &.muted {
      color: #8c8c8c;
    }
  }
  .sub {
    font-size: 12px;
    color: #a3a3a3;
  }
}

.disk-bar {
  height: 6px;
  border-radius: 3px;
  background: rgba(255, 255, 255, 0.1);
  overflow: hidden;
  margin: 2px 0;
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

.pref-toggle {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 4px;
  background: #121212;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;

  input {
    margin-top: 3px;
    accent-color: var(--nf-red);
  }

  strong {
    display: block;
    font-size: 13px;
    color: #ffffff;
    margin-bottom: 3px;
  }

  span {
    font-size: 12px;
    color: #8c8c8c;
    line-height: 1.45;
  }
}

.pref-field {
  display: flex;
  flex-direction: column;
  gap: 6px;

  label {
    font-size: 12px;
    font-weight: 600;
    color: #d4d4d4;
  }
}

.pref-row-2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}

.pref-select {
  height: 38px;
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

.night-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 4px;
  background: #121212;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.night-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #e5e5e5;
  cursor: pointer;

  input {
    accent-color: var(--nf-red);
  }
}

.night-times {
  display: flex;
  align-items: center;
  gap: 8px;
}

.time-input {
  height: 32px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #1a1a1a;
  color: #ffffff;
  font-size: 12px;
  outline: none;
}

.time-sep {
  font-size: 12px;
  color: #8c8c8c;
}

.pref-input {
  height: 38px;
  padding: 0 12px;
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
