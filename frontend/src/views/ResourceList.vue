<template>
  <div class="resource-page">
    <!-- Cinematic Header Card when coming from Douban -->
    <section v-if="currentQuery" class="movie-hero">
      <div
        v-if="coverProxyUrl"
        class="movie-hero-bg"
        :style="{ backgroundImage: `url(${coverProxyUrl})` }"
      ></div>
      <div class="movie-hero-overlay"></div>

      <div class="movie-hero-inner">
        <img
          v-if="coverProxyUrl"
          :src="coverProxyUrl"
          :alt="currentQuery"
          class="movie-hero-poster"
        />
        <div class="movie-hero-info">
          <div class="hero-tags">
            <span class="tag-baidu">百度网盘专属检索</span>
            <span v-if="categoryLabel" class="tag-cat">{{ categoryLabel }}</span>
            <span v-if="doubanRate" class="tag-rate">★ {{ doubanRate }}</span>
          </div>
          <h1 class="movie-title">{{ currentQuery }}</h1>
          <div class="movie-stats">
            <span v-if="loading">正在通过 PanSou 检索百度网盘资源...</span>
            <span v-else>共找到 <strong>{{ allBaiduItems.length }}</strong> 条百度网盘资源</span>
          </div>
          <div class="hero-btns">
            <button class="btn-glass" :disabled="loading" @click="doSearch(currentQuery)">
              ↻ 重新搜索
            </button>
            <a
              v-if="doubanUrl"
              :href="doubanUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-glass"
            >
              豆瓣详情 ↗
            </a>
          </div>
        </div>
      </div>
    </section>

    <!-- Initial Prompt when no search query yet -->
    <div v-if="!currentQuery" class="empty-panel">
      <div class="empty-emoji">🎬</div>
      <h2>搜索百度网盘影视资源</h2>
      <p>在顶部搜索框输入片名，或从「发现影视」点击任意海报一键检索并下载到 NAS。</p>
      <button class="btn-netflix" @click="router.push('/douban')">去发现热门影视</button>
    </div>

    <!-- Loading Skeletons -->
    <div v-else-if="loading" class="card-grid">
      <div v-for="n in 6" :key="n" class="card-skeleton"></div>
    </div>

    <!-- No Results -->
    <div v-else-if="allBaiduItems.length === 0" class="empty-panel">
      <div class="empty-emoji">🔍</div>
      <h2>未找到「{{ currentQuery }}」的百度网盘资源</h2>
      <p>可以尝试缩短关键词（例如去掉年份或副标题）重新搜索。</p>
    </div>

    <!-- Baidu-only Resource Cards -->
    <section v-else class="card-grid">
      <article v-for="(item, idx) in allBaiduItems" :key="item.url + idx" class="res-card">
        <div class="res-card-top">
          <div class="res-badges">
            <span class="pill-baidu">百度网盘</span>
            <span
              v-for="tag in item.extraTags"
              :key="tag"
              class="pill-spec"
              :class="specClass(tag)"
            >
              {{ tag }}
            </span>
          </div>
          <span v-if="item.pubDate" class="res-date">{{ formatDate(item.pubDate) }}</span>
        </div>

        <h3 class="res-title" :title="item.title">{{ item.title }}</h3>

        <div class="res-meta-row">
          <span v-if="item.source" class="meta-chip">来源: {{ item.source }}</span>
          <span v-if="item.pwd" class="meta-chip pwd-chip">提取码: {{ item.pwd }}</span>
        </div>

        <div class="res-actions">
          <button class="btn-download" @click="openDownloadModal(item)">
            ⬇ 一键下载到 NAS
          </button>
          <button class="btn-subtle" @click="copyLink(item)">复制链接</button>
          <a
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="btn-subtle"
          >
            打开 ↗
          </a>
        </div>
      </article>
    </section>

    <!-- Baidu Share Preview & Download to NAS Modal -->
    <el-dialog
      v-model="modalVisible"
      :title="`下载到 NAS · ${selectedItem?.title || ''}`"
      width="640px"
      destroy-on-close
      class="download-dialog"
    >
      <div v-if="selectedItem" class="modal-body">
        <div class="modal-link-box">
          <span class="pill-baidu">百度网盘</span>
          <span class="modal-url">{{ selectedItem.url }}</span>
          <span v-if="selectedItem.pwd" class="pwd-chip">码: {{ selectedItem.pwd }}</span>
        </div>

        <!-- Target NAS Library Selector -->
        <div class="option-row">
          <label class="option-label">NAS 目标媒体库</label>
          <div class="lib-pills">
            <button
              type="button"
              class="lib-pill"
              :class="{ active: targetLibrary === 'movies' && doDownload }"
              @click="
                targetLibrary = 'movies';
                doDownload = true;
              "
            >
              🎬 影视 (/vol1/1000/影视/影视)
            </button>
            <button
              type="button"
              class="lib-pill"
              :class="{ active: targetLibrary === 'concerts' && doDownload }"
              @click="
                targetLibrary = 'concerts';
                doDownload = true;
              "
            >
              🎤 演唱会 (/vol1/1000/影视/演唱会)
            </button>
            <button
              type="button"
              class="lib-pill"
              :class="{ active: !doDownload }"
              @click="doDownload = false"
            >
              ☁️ 仅转存到百度网盘
            </button>
          </div>
        </div>

        <!-- File List Preview (Live Verification) -->
        <div class="file-section">
          <div class="file-section-head">
            <span class="option-label">分享文件预览（自动验活）</span>
            <button
              v-if="shareFiles.length > 0"
              type="button"
              class="select-all-btn"
              @click="toggleSelectAll"
            >
              {{ selectedFsIds.length === shareFiles.length ? "取消全选" : "全选" }}
            </button>
          </div>

          <div v-if="inspectLoading" class="inspect-state">
            正在验证百度网盘分享链接并读取文件列表...
          </div>
          <div v-else-if="inspectError" class="inspect-error">
            ⚠️ {{ inspectError }}
          </div>
          <div v-else-if="shareFiles.length === 0" class="inspect-state">
            该分享链接内暂无文件
          </div>
          <div v-else class="file-list">
            <label v-for="file in shareFiles" :key="file.fs_id" class="file-row">
              <input
                v-model="selectedFsIds"
                type="checkbox"
                :value="file.fs_id"
                class="file-check"
              />
              <span class="file-icon">{{ file.isdir ? "📁" : "🎞️" }}</span>
              <span class="file-name" :title="file.server_filename">{{ file.server_filename }}</span>
              <span class="file-size">{{ file.sizeText }}</span>
            </label>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="modal-footer">
          <button class="btn-subtle" @click="modalVisible = false">取消</button>
          <button
            class="btn-netflix"
            :disabled="submitting || inspectLoading || !!inspectError || shareFiles.length === 0"
            @click="confirmDownload"
          >
            {{
              submitting
                ? "正在启动..."
                : doDownload
                  ? "确认转存并下载到 NAS"
                  : "确认仅转存到百度网盘"
            }}
          </button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import request from "@/utils/request";
import { baiduApi, type BaiduShareFile } from "@/api/baidu";

interface BaiduResourceCard {
  title: string;
  url: string;
  pwd: string;
  source: string;
  pubDate: string;
  extraTags: string[];
}

const route = useRoute();
const router = useRouter();

const currentQuery = ref("");
const doubanCover = ref("");
const doubanRate = ref("");
const doubanUrl = ref("");
const categoryLabel = ref("");

const loading = ref(false);
const allBaiduItems = ref<BaiduResourceCard[]>([]);

// Modal state
const modalVisible = ref(false);
const selectedItem = ref<BaiduResourceCard | null>(null);
const targetLibrary = ref<"movies" | "concerts">("movies");
const doDownload = ref(true);
const inspectLoading = ref(false);
const inspectError = ref("");
const shareFiles = ref<BaiduShareFile[]>([]);
const selectedFsIds = ref<string[]>([]);
const submitting = ref(false);

const coverProxyUrl = computed(() =>
  doubanCover.value ? `/api/douban/image?url=${encodeURIComponent(doubanCover.value)}` : ""
);

const isBaiduUrl = (u: string) => /^https?:\/\/(?:pan|yun)\.baidu\.com\//i.test((u || "").trim());

const formatDate = (raw?: string) => {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toLocaleDateString("zh-CN");
};

const specClass = (tag: string) => {
  if (/4K/i.test(tag)) return "spec-4k";
  if (/1080/i.test(tag)) return "spec-hd";
  if (/HDR|杜比/i.test(tag)) return "spec-hdr";
  return "spec-sub";
};

const doSearch = async (q: string) => {
  const kw = q.trim();
  if (!kw) {
    allBaiduItems.value = [];
    return;
  }
  loading.value = true;
  allBaiduItems.value = [];
  try {
    const res: any = await request.get("/api/search", {
      params: { keyword: kw },
      timeout: 45000,
    });
    const groups = Array.isArray(res?.data) ? res.data : [];
    const cards: BaiduResourceCard[] = [];
    const seen = new Set<string>();

    for (const g of groups) {
      const list = Array.isArray(g?.list) ? g.list : [];
      for (const it of list) {
        const links: string[] = Array.isArray(it?.cloudLinks) ? it.cloudLinks : [];
        const baiduLinks = links.filter(isBaiduUrl);
        if (baiduLinks.length === 0) continue;

        for (const url of baiduLinks) {
          if (seen.has(url)) continue;
          seen.add(url);
          const rawTags: string[] = Array.isArray(it?.tags) ? it.tags : [];
          const extraTags = rawTags.filter((t) => t && t !== "百度网盘").slice(0, 3);
          cards.push({
            title: it.title || it.content || kw,
            url,
            pwd: it.pwd || "",
            source: it.source || g?.channelInfo?.name || "PanSou",
            pubDate: it.pubDate || "",
            extraTags,
          });
        }
      }
    }
    allBaiduItems.value = cards;
  } catch {
    allBaiduItems.value = [];
  } finally {
    loading.value = false;
  }
};

const syncFromRoute = () => {
  const q = String(route.query.q || "").trim();
  currentQuery.value = q;
  doubanCover.value = String(route.query.cover || "");
  doubanRate.value = String(route.query.rate || "");
  doubanUrl.value = String(route.query.doubanUrl || "");
  categoryLabel.value = String(route.query.category || "");
  if (q) {
    doSearch(q);
  } else {
    allBaiduItems.value = [];
  }
};

const copyLink = async (item: BaiduResourceCard) => {
  const text = item.pwd && !item.url.includes("pwd=") ? `${item.url} 提取码: ${item.pwd}` : item.url;
  try {
    await navigator.clipboard.writeText(text);
    ElMessage.success("已复制百度网盘链接");
  } catch {
    ElMessage.info(text);
  }
};

const openDownloadModal = async (item: BaiduResourceCard) => {
  selectedItem.value = item;
  targetLibrary.value = /演唱会|concert/i.test(item.title) ? "concerts" : "movies";
  doDownload.value = true;
  shareFiles.value = [];
  selectedFsIds.value = [];
  inspectError.value = "";
  inspectLoading.value = true;
  modalVisible.value = true;

  try {
    const data = await baiduApi.getShareInfo(item.url, item.pwd);
    shareFiles.value = data?.list || [];
    selectedFsIds.value = shareFiles.value.map((f) => f.fs_id);
  } catch (err) {
    inspectError.value = (err as Error).message || "分享链接已失效或无法读取";
  } finally {
    inspectLoading.value = false;
  }
};

const toggleSelectAll = () => {
  if (selectedFsIds.value.length === shareFiles.value.length) {
    selectedFsIds.value = [];
  } else {
    selectedFsIds.value = shareFiles.value.map((f) => f.fs_id);
  }
};

const confirmDownload = async () => {
  if (!selectedItem.value) return;
  if (selectedFsIds.value.length === 0) {
    ElMessage.warning("请至少选择一个文件或文件夹");
    return;
  }
  submitting.value = true;
  try {
    await baiduApi.startDownload({
      url: selectedItem.value.url,
      pwd: selectedItem.value.pwd,
      title: currentQuery.value || selectedItem.value.title,
      fsIds: selectedFsIds.value,
      library: targetLibrary.value,
      download: doDownload.value,
    });
    modalVisible.value = false;
    ElMessage.success(doDownload.value ? "已加入 NAS 下载队列！" : "已提交百度网盘转存！");
    router.push("/downloads");
  } catch {
    // error shown by interceptor
  } finally {
    submitting.value = false;
  }
};

watch(() => route.query, syncFromRoute);
onMounted(syncFromRoute);
</script>

<style scoped lang="scss">
.resource-page {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.movie-hero {
  position: relative;
  border-radius: 18px;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #131c2e;
}

.movie-hero-bg {
  position: absolute;
  inset: -16px;
  background-size: cover;
  background-position: center 25%;
  filter: blur(24px) brightness(0.38);
  transform: scale(1.06);
}

.movie-hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(95deg, rgba(11, 15, 25, 0.94) 0%, rgba(11, 15, 25, 0.72) 100%);
}

.movie-hero-inner {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 22px 26px;
}

.movie-hero-poster {
  width: 96px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.5);
  flex-shrink: 0;
}

.movie-hero-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.hero-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.tag-baidu {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(59, 130, 246, 0.22);
  border: 1px solid rgba(59, 130, 246, 0.45);
  color: #93c5fd;
}

.tag-cat {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(99, 102, 241, 0.22);
  color: #c7d2fe;
}

.tag-rate {
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: rgba(245, 158, 11, 0.2);
  color: #fcd34d;
}

.movie-title {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  color: #fff;
}

.movie-stats {
  font-size: 13px;
  color: var(--cs-text-secondary);
  strong {
    color: #fff;
  }
}

.hero-btns {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 16px;
}

.card-skeleton {
  height: 174px;
  border-radius: 16px;
  background: linear-gradient(
    110deg,
    rgba(255, 255, 255, 0.04) 8%,
    rgba(255, 255, 255, 0.09) 18%,
    rgba(255, 255, 255, 0.04) 33%
  );
  background-size: 200% 100%;
  animation: shimmer 1.4s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.res-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: 16px;
  background: var(--cs-surface);
  border: 1px solid var(--cs-border);
  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(99, 102, 241, 0.45);
    background: var(--cs-surface-hover);
    transform: translateY(-2px);
    box-shadow: 0 14px 30px rgba(0, 0, 0, 0.35);
  }
}

.res-card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.res-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pill-baidu {
  padding: 2px 9px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  background: rgba(59, 130, 246, 0.2);
  border: 1px solid rgba(59, 130, 246, 0.45);
  color: #60a5fa;
}

.pill-spec {
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  &.spec-4k {
    background: rgba(245, 158, 11, 0.2);
    color: #fbbf24;
  }
  &.spec-hd {
    background: rgba(99, 102, 241, 0.22);
    color: #a5b4fc;
  }
  &.spec-hdr {
    background: rgba(168, 85, 247, 0.22);
    color: #d8b4fe;
  }
  &.spec-sub {
    background: rgba(16, 185, 129, 0.18);
    color: #6ee7b7;
  }
}

.res-date {
  font-size: 12px;
  color: var(--cs-text-muted);
  white-space: nowrap;
}

.res-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #f8fafc;
  line-height: 1.45;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.res-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-chip {
  font-size: 12px;
  color: var(--cs-text-secondary);
  background: rgba(255, 255, 255, 0.04);
  padding: 3px 9px;
  border-radius: 6px;
}

.pwd-chip {
  color: #93c5fd;
  background: rgba(59, 130, 246, 0.14);
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.res-actions {
  margin-top: auto;
  display: flex;
  gap: 8px;
  padding-top: 6px;
}

.btn-download {
  flex: 1;
  height: 38px;
  padding: 0 14px;
  border: none;
  border-radius: 10px;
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

.btn-subtle,
.btn-glass {
  height: 38px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.18s;

  &:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.12);
    color: #fff;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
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
  &:hover:not(:disabled) {
    background: var(--cs-red-hover);
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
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

.modal-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.modal-link-box {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--cs-border);
  overflow: hidden;
}

.modal-url {
  flex: 1;
  font-size: 12px;
  color: var(--cs-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.option-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.option-label {
  font-size: 13px;
  font-weight: 700;
  color: #e2e8f0;
}

.lib-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lib-pill {
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid var(--cs-border-strong);
  background: rgba(255, 255, 255, 0.04);
  color: var(--cs-text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s;

  &.active {
    background: rgba(99, 102, 241, 0.25);
    border-color: #818cf8;
    color: #fff;
  }
}

.file-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.file-section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.select-all-btn {
  border: none;
  background: transparent;
  color: #818cf8;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.inspect-state {
  padding: 20px;
  text-align: center;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--cs-text-secondary);
  font-size: 13px;
}

.inspect-error {
  padding: 16px;
  border-radius: 10px;
  background: rgba(239, 68, 68, 0.14);
  border: 1px solid rgba(239, 68, 68, 0.35);
  color: #fca5a5;
  font-size: 13px;
}

.file-list {
  max-height: 240px;
  overflow-y: auto;
  border-radius: 10px;
  border: 1px solid var(--cs-border);
  background: rgba(11, 15, 25, 0.5);
}

.file-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
  cursor: pointer;
  font-size: 13px;

  &:last-child {
    border-bottom: none;
  }
  &:hover {
    background: rgba(255, 255, 255, 0.04);
  }
}

.file-check {
  accent-color: var(--cs-red);
}

.file-name {
  flex: 1;
  color: #f1f5f9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-size {
  color: var(--cs-text-muted);
  font-size: 12px;
  white-space: nowrap;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 720px) {
  .card-grid {
    grid-template-columns: 1fr;
  }
  .movie-hero-inner {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
