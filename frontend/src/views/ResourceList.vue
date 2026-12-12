<template>
  <div class="nf-resource">
    <!-- Netflix Title Detail Backdrop Header -->
    <section v-if="currentQuery" class="detail-hero">
      <div
        v-if="coverProxyUrl"
        class="detail-backdrop"
        :style="{ backgroundImage: `url(${coverProxyUrl})` }"
      ></div>
      <div class="detail-vignette"></div>

      <div class="detail-inner">
        <img
          v-if="coverProxyUrl"
          :src="coverProxyUrl"
          :alt="currentQuery"
          class="detail-poster"
        />

        <div class="detail-meta">
          <div class="detail-kicker">
            <span class="n-mark">N</span>
            <span>BAIDU NETDISK ONLY</span>
            <span v-if="categoryLabel" class="sep">·</span>
            <span v-if="categoryLabel">{{ categoryLabel }}</span>
          </div>

          <h1 class="detail-title">{{ currentQuery }}</h1>

          <div class="detail-stats">
            <span v-if="doubanRate" class="match-score">豆瓣 {{ doubanRate }} 分</span>
            <span class="meta-box">百度网盘</span>
            <span class="stat-text" v-if="loading">正在通过 PanSou 检索片源...</span>
            <span class="stat-text" v-else>共 {{ allBaiduItems.length }} 条可用片源</span>
          </div>

          <div class="detail-actions">
            <button class="btn-white" :disabled="loading" @click="doSearch(currentQuery)">
              重新检索
            </button>
            <a
              v-if="doubanUrl"
              :href="doubanUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-muted"
            >
              豆瓣详情 ↗
            </a>
          </div>
        </div>
      </div>
    </section>

    <div class="nf-container">
      <!-- Empty Query State -->
      <div v-if="!currentQuery" class="nf-empty-box">
        <h2>搜索百度网盘影视片源</h2>
        <p>在右上角搜索框输入片名，或返回首页从豆瓣热门榜单点选影片。</p>
        <button class="btn-white" @click="router.push('/douban')">浏览热门影视</button>
      </div>

      <!-- Loading Skeleton Rows -->
      <div v-else-if="loading" class="ep-list">
        <div v-for="n in 8" :key="n" class="ep-skeleton"></div>
      </div>

      <!-- No Results -->
      <div v-else-if="allBaiduItems.length === 0" class="nf-empty-box">
        <h2>未找到「{{ currentQuery }}」的百度网盘资源</h2>
        <p>建议简化关键词（如去掉年份、季数或副标题）重新搜索。</p>
      </div>

      <!-- Netflix Episode-Style Release List -->
      <section v-else class="ep-section">
        <div class="ep-toolbar">
          <div class="ep-heading">
            <h2>片源列表</h2>
            <span class="ep-count">{{ filteredItems.length }} / {{ allBaiduItems.length }}</span>
          </div>

          <div class="filter-tabs">
            <button
              v-for="f in filterOptions"
              :key="f.key"
              class="filter-tab"
              :class="{ active: activeFilter === f.key }"
              @click="activeFilter = f.key"
            >
              {{ f.label }}
              <span class="cnt">{{ f.count }}</span>
            </button>
          </div>
        </div>

        <div class="ep-list">
          <article
            v-for="(item, idx) in filteredItems"
            :key="item.url + idx"
            class="ep-row"
          >
            <div class="ep-index">{{ String(idx + 1).padStart(2, "0") }}</div>

            <div class="ep-info">
              <div class="ep-title-row">
                <h3 class="ep-title" :title="item.title">{{ item.title }}</h3>
              </div>
              <div class="ep-sub-row">
                <span
                  v-for="tag in item.extraTags"
                  :key="tag"
                  class="spec-box"
                  :class="specClass(tag)"
                >
                  {{ tag }}
                </span>
                <span v-if="item.source" class="ep-meta">{{ item.source }}</span>
                <span v-if="item.pwd" class="ep-meta pwd">提取码 {{ item.pwd }}</span>
                <span v-if="item.pubDate" class="ep-meta">{{ formatDate(item.pubDate) }}</span>
              </div>
            </div>

            <div class="ep-actions">
              <button class="btn-nf-red" @click="openDownloadModal(item)">
                下载到 NAS
              </button>
              <button class="btn-outline" @click="copyLink(item)">复制</button>
              <a
                :href="item.url"
                target="_blank"
                rel="noopener noreferrer"
                class="btn-outline"
              >
                打开
              </a>
            </div>
          </article>
        </div>
      </section>
    </div>

    <!-- Baidu Share Preview & Download to NAS Modal -->
    <el-dialog
      v-model="modalVisible"
      :title="`下载到 NAS · ${selectedItem?.title || ''}`"
      width="640px"
      destroy-on-close
    >
      <div v-if="selectedItem" class="modal-body">
        <div class="modal-link-bar">
          <span class="spec-box">百度网盘</span>
          <span class="modal-url">{{ selectedItem.url }}</span>
          <span v-if="selectedItem.pwd" class="ep-meta pwd">码 {{ selectedItem.pwd }}</span>
        </div>

        <div class="modal-group">
          <label class="modal-label">目标媒体库</label>
          <div class="lib-options">
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'movies' && doDownload }"
              @click="
                targetLibrary = 'movies';
                doDownload = true;
              "
            >
              影视 (/vol1/1000/影视/影视)
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'concerts' && doDownload }"
              @click="
                targetLibrary = 'concerts';
                doDownload = true;
              "
            >
              演唱会 (/vol1/1000/影视/演唱会)
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: !doDownload }"
              @click="doDownload = false"
            >
              仅转存到百度网盘
            </button>
          </div>
        </div>

        <div class="modal-group">
          <div class="modal-group-head">
            <label class="modal-label">分享文件清单（实时验活）</label>
            <button
              v-if="shareFiles.length > 0"
              type="button"
              class="text-link"
              @click="toggleSelectAll"
            >
              {{ selectedFsIds.length === shareFiles.length ? "取消全选" : "全选" }}
            </button>
          </div>

          <div v-if="inspectLoading" class="inspect-box">正在验证分享链接并读取文件列表...</div>
          <div v-else-if="inspectError" class="inspect-err">{{ inspectError }}</div>
          <div v-else-if="shareFiles.length === 0" class="inspect-box">该分享暂无可用文件</div>
          <div v-else class="file-list">
            <label v-for="file in shareFiles" :key="file.fs_id" class="file-row">
              <input
                v-model="selectedFsIds"
                type="checkbox"
                :value="file.fs_id"
                class="file-check"
              />
              <span class="file-type">{{ file.isdir ? "DIR" : "FILE" }}</span>
              <span class="file-name" :title="file.server_filename">{{ file.server_filename }}</span>
              <span class="file-size">{{ file.sizeText }}</span>
            </label>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="modal-footer">
          <button class="btn-outline" @click="modalVisible = false">取消</button>
          <button
            class="btn-nf-red lg"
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
const activeFilter = ref<"all" | "4K" | "1080P" | "HDR" | "SUB">("all");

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

const filterOptions = computed(() => {
  const list = allBaiduItems.value;
  return [
    { key: "all" as const, label: "全部", count: list.length },
    { key: "4K" as const, label: "4K", count: list.filter((i) => i.extraTags.includes("4K")).length },
    {
      key: "1080P" as const,
      label: "1080P",
      count: list.filter((i) => i.extraTags.includes("1080P")).length,
    },
    {
      key: "HDR" as const,
      label: "HDR/杜比",
      count: list.filter((i) => i.extraTags.includes("HDR/杜比")).length,
    },
    {
      key: "SUB" as const,
      label: "中字/双语",
      count: list.filter((i) => i.extraTags.includes("中字/双语")).length,
    },
  ].filter((f) => f.key === "all" || f.count > 0);
});

const filteredItems = computed(() => {
  if (activeFilter.value === "all") return allBaiduItems.value;
  const tagMap: Record<string, string> = {
    "4K": "4K",
    "1080P": "1080P",
    HDR: "HDR/杜比",
    SUB: "中字/双语",
  };
  const target = tagMap[activeFilter.value];
  return allBaiduItems.value.filter((i) => i.extraTags.includes(target));
});

const isBaiduUrl = (u: string) => /^https?:\/\/(?:pan|yun)\.baidu\.com\//i.test((u || "").trim());

const formatDate = (raw?: string) => {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  return d.toLocaleDateString("zh-CN");
};

const specClass = (tag: string) => {
  if (/4K/i.test(tag)) return "gold";
  if (/HDR|杜比/i.test(tag)) return "bright";
  return "";
};

const doSearch = async (q: string) => {
  const kw = q.trim();
  if (!kw) {
    allBaiduItems.value = [];
    return;
  }
  loading.value = true;
  activeFilter.value = "all";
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
    ElMessage.success(doDownload.value ? "已加入 NAS 下载队列" : "已提交百度网盘转存");
    router.push("/downloads");
  } catch {
    // handled by interceptor
  } finally {
    submitting.value = false;
  }
};

watch(() => route.query, syncFromRoute);
onMounted(syncFromRoute);
</script>

<style scoped lang="scss">
.nf-resource {
  padding-bottom: 64px;
}

.detail-hero {
  position: relative;
  width: 100%;
  overflow: hidden;
  padding: 36px 4% 40px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  background: #0d0d0d;
}

.detail-backdrop {
  position: absolute;
  inset: -20px;
  background-size: cover;
  background-position: center 22%;
  filter: blur(22px) brightness(0.35);
  transform: scale(1.06);
}

.detail-vignette {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    rgba(20, 20, 20, 0.96) 0%,
    rgba(20, 20, 20, 0.72) 60%,
    rgba(20, 20, 20, 0.5) 100%
  );
}

.detail-inner {
  position: relative;
  z-index: 2;
  max-width: 1320px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 28px;
}

.detail-poster {
  width: 120px;
  aspect-ratio: 2 / 3;
  object-fit: cover;
  border-radius: 4px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.75);
  border: 1px solid rgba(255, 255, 255, 0.14);
  flex-shrink: 0;
}

.detail-meta {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-kicker {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #a3a3a3;

  .n-mark {
    color: var(--nf-red);
    font-size: 16px;
    font-weight: 900;
    letter-spacing: 0;
  }
  .sep {
    opacity: 0.4;
  }
}

.detail-title {
  margin: 0;
  font-size: 34px;
  font-weight: 800;
  color: #ffffff;
  letter-spacing: -0.02em;
}

.detail-stats {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.match-score {
  color: var(--nf-green);
  font-size: 14px;
  font-weight: 700;
}

.meta-box {
  padding: 1px 7px;
  border: 1px solid rgba(255, 255, 255, 0.32);
  border-radius: 3px;
  font-size: 11px;
  color: #e5e5e5;
}

.stat-text {
  font-size: 13px;
  color: #a3a3a3;
}

.detail-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
}

.btn-white {
  height: 38px;
  padding: 0 20px;
  border: none;
  border-radius: 4px;
  background: #ffffff;
  color: #000000;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.85);
  }
  &:disabled {
    opacity: 0.5;
  }
}

.btn-muted {
  height: 38px;
  padding: 0 18px;
  border-radius: 4px;
  background: rgba(109, 109, 110, 0.55);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  display: inline-flex;
  align-items: center;

  &:hover {
    background: rgba(109, 109, 110, 0.38);
  }
}

.nf-container {
  max-width: 1320px;
  margin: 0 auto;
  padding: 28px 4% 0;
}

.ep-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ep-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 14px;
}

.ep-heading {
  display: flex;
  align-items: baseline;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    color: #fff;
  }
}

.ep-count {
  font-size: 13px;
  color: #8c8c8c;
}

.filter-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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
  transition: all 0.16s;

  &:hover {
    border-color: rgba(255, 255, 255, 0.4);
    color: #fff;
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

.ep-list {
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.ep-skeleton {
  height: 76px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(110deg, #181818 8%, #222222 18%, #181818 33%);
  background-size: 200% 100%;
  animation: shimmer 1.3s linear infinite;
}

@keyframes shimmer {
  to {
    background-position-x: -200%;
  }
}

.ep-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  gap: 18px;
  align-items: center;
  padding: 18px 14px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 4px;
  transition: background 0.16s ease;

  &:hover {
    background: #222222;
  }
}

.ep-index {
  font-size: 20px;
  font-weight: 500;
  color: #737373;
  font-variant-numeric: tabular-nums;
  text-align: center;
}

.ep-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.ep-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: #ffffff;
  line-height: 1.45;
  word-break: break-word;
}

.ep-sub-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.spec-box {
  padding: 1px 6px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  color: #d4d4d4;
  letter-spacing: 0.3px;

  &.gold {
    border-color: rgba(255, 255, 255, 0.72);
    color: #ffffff;
  }
  &.bright {
    border-color: rgba(70, 211, 105, 0.55);
    color: var(--nf-green);
  }
}

.ep-meta {
  font-size: 12px;
  color: #8c8c8c;

  &.pwd {
    color: #d4d4d4;
    font-family: ui-monospace, SFMono-Regular, monospace;
  }
}

.ep-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.btn-nf-red {
  height: 34px;
  padding: 0 16px;
  border: none;
  border-radius: 4px;
  background: var(--nf-red);
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.16s;

  &.lg {
    height: 38px;
    padding: 0 22px;
  }

  &:hover:not(:disabled) {
    background: var(--nf-red-hover);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.btn-outline {
  height: 34px;
  padding: 0 13px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: transparent;
  color: #e5e5e5;
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.16s;

  &:hover {
    border-color: #ffffff;
    color: #ffffff;
    background: rgba(255, 255, 255, 0.08);
  }
}

.nf-empty-box {
  padding: 84px 20px;
  text-align: center;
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
    color: #8c8c8c;
    font-size: 14px;
  }
}

.modal-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.modal-link-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 4px;
  background: #121212;
  border: 1px solid rgba(255, 255, 255, 0.1);
  overflow: hidden;
}

.modal-url {
  flex: 1;
  font-size: 12px;
  color: #a3a3a3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.modal-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.modal-group-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-label {
  font-size: 13px;
  font-weight: 600;
  color: #e5e5e5;
}

.lib-options {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.lib-opt {
  padding: 8px 13px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: transparent;
  color: #b3b3b3;
  font-size: 12px;
  cursor: pointer;

  &.active {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
    font-weight: 700;
  }
}

.text-link {
  border: none;
  background: transparent;
  color: #e5e5e5;
  font-size: 12px;
  cursor: pointer;
  text-decoration: underline;
}

.inspect-box {
  padding: 20px;
  text-align: center;
  border-radius: 4px;
  background: #121212;
  color: #8c8c8c;
  font-size: 13px;
}

.inspect-err {
  padding: 14px;
  border-radius: 4px;
  background: rgba(229, 9, 20, 0.14);
  border: 1px solid rgba(229, 9, 20, 0.45);
  color: #fca5a5;
  font-size: 13px;
}

.file-list {
  max-height: 240px;
  overflow-y: auto;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: #121212;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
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
  accent-color: var(--nf-red);
}

.file-type {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 5px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 3px;
  color: #a3a3a3;
}

.file-name {
  flex: 1;
  color: #f5f5f5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.file-size {
  color: #8c8c8c;
  font-size: 12px;
  white-space: nowrap;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 820px) {
  .detail-inner {
    flex-direction: column;
    align-items: flex-start;
  }
  .detail-poster {
    width: 96px;
  }
  .ep-row {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .ep-index {
    display: none;
  }
  .ep-actions {
    justify-content: flex-start;
  }
}
</style>
