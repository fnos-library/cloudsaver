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
            <span v-if="matchedJellyfin" class="in-lib-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
                <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>已在片库</span>
            </span>
            <span class="meta-box">百度网盘</span>
            <span class="stat-text" v-if="loading">正在通过 PanSou 检索片源...</span>
            <span class="stat-text" v-else>共 {{ allBaiduItems.length }} 条可用片源</span>
          </div>

          <div class="detail-actions">
            <a
              v-if="matchedJellyfin"
              :href="resolveJellyfinUrl(matchedJellyfin.playUrl)"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-jellyfin-play"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>在 Jellyfin 播放</span>
            </a>
            <button class="btn-white" :disabled="loading" @click="doSearch(currentQuery, true)">
              重新检索
            </button>
            <a
              v-if="doubanUrl"
              :href="doubanUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-muted"
            >
              豆瓣详情
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="ext-svg">
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" stroke-linecap="round" />
                <polyline points="15 3 21 3 21 9" stroke-linecap="round" stroke-linejoin="round" />
                <line x1="10" y1="14" x2="21" y2="3" stroke-linecap="round" />
              </svg>
            </a>
          </div>
        </div>
      </div>
    </section>

    <div class="nf-container">
      <!-- Empty Query State -->
      <div v-if="!currentQuery" class="nf-empty-box">
        <h2>搜索百度网盘影视片源</h2>
        <p>按 <kbd class="inline-kbd">/</kbd> 或 <kbd class="inline-kbd">Ctrl+K</kbd> 快速聚焦搜索框，或从豆瓣热门榜单点选影片。</p>

        <div v-if="searchHistory.length > 0" class="history-panel">
          <div class="history-head">
            <span class="history-title">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15 14" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>最近搜索</span>
            </span>
            <button type="button" class="history-clear" @click="handleClearHistory">清空历史</button>
          </div>
          <div class="history-pills">
            <div v-for="term in searchHistory" :key="term" class="history-pill">
              <button type="button" class="history-pill-text" @click="quickSearch(term)">
                {{ term }}
              </button>
              <button
                type="button"
                class="history-pill-del"
                aria-label="删除记录"
                @click="handleRemoveHistory(term)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                  <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>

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
        <div v-if="fallbackQueries.length > 0" class="fallback-chips">
          <span class="fallback-label">试试搜索：</span>
          <button
            v-for="fq in fallbackQueries"
            :key="fq"
            type="button"
            class="fallback-chip"
            @click="quickSearch(fq)"
          >
            {{ fq }}
          </button>
        </div>
      </div>

      <!-- Netflix Episode-Style Release List -->
      <section v-else class="ep-section">
        <div class="ep-toolbar">
          <div class="ep-heading">
            <h2>片源列表</h2>
            <span class="ep-count">{{ filteredItems.length }} / {{ allBaiduItems.length }}</span>
          </div>

          <div class="toolbar-right">
            <button
              type="button"
              class="btn-verify-batch"
              :disabled="verifyingBatch || filteredItems.length === 0"
              @click="handleVerifyTop5"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" stroke-linecap="round" stroke-linejoin="round" />
                <polyline points="22 4 12 14.01 9 11.01" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span>{{ verifyingBatch ? "正在验活前 5 条..." : "一键验活前 5 条" }}</span>
            </button>

            <div class="filter-tabs">
              <button
                type="button"
                class="filter-tab"
                :class="{ active: selectedFilters.length === 0 }"
                @click="selectedFilters = []"
              >
                全部
                <span class="cnt">{{ allBaiduItems.length }}</span>
              </button>
              <button
                v-for="f in specFilterOptions"
                :key="f.key"
                type="button"
                class="filter-tab"
                :class="{ active: selectedFilters.includes(f.key) }"
                @click="toggleSpecFilter(f.key)"
              >
                {{ f.label }}
                <span class="cnt">{{ f.count }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="ep-list">
          <article
            v-for="(item, idx) in filteredItems"
            :key="item.url + idx"
            class="ep-row"
            :class="{ dead: verifyMap[item.url] && !verifyMap[item.url].valid }"
          >
            <div class="ep-index">{{ String(idx + 1).padStart(2, "0") }}</div>

            <div class="ep-info">
              <div class="ep-title-row">
                <h3 class="ep-title" :title="item.title">{{ item.title }}</h3>
                <span
                  v-if="verifyMap[item.url]?.valid"
                  class="verify-badge live"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6">
                    <polyline points="20 6 9 17 4 12" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                  <span>
                    有效
                    <template v-if="verifyMap[item.url].fileCount">
                      · {{ verifyMap[item.url].fileCount }}文件
                    </template>
                    <template v-if="verifyMap[item.url].totalSizeText">
                      / {{ verifyMap[item.url].totalSizeText }}
                    </template>
                  </span>
                </span>
                <span
                  v-else-if="verifyMap[item.url] && !verifyMap[item.url].valid"
                  class="verify-badge dead"
                >
                  已失效
                </span>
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
          <label class="modal-label">
            目标媒体库
            <span v-if="targetLibrary === 'auto' && doDownload" style="color: #46d369; font-weight: 500; margin-left: 8px">
              智能识别 → {{ detectedLibraryLabel }}
            </span>
          </label>
          <div class="lib-options">
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'auto' && doDownload }"
              @click="
                targetLibrary = 'auto';
                doDownload = true;
              "
            >
              智能识别 ({{ detectedLibraryLabel }})
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'movies' && doDownload }"
              @click="
                targetLibrary = 'movies';
                doDownload = true;
              "
            >
              电影
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'tv' && doDownload }"
              @click="
                targetLibrary = 'tv';
                doDownload = true;
              "
            >
              电视剧
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: targetLibrary === 'anime' && doDownload }"
              @click="
                targetLibrary = 'anime';
                doDownload = true;
              "
            >
              动漫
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
              演唱会
            </button>
            <button
              type="button"
              class="lib-opt"
              :class="{ active: !doDownload }"
              @click="doDownload = false"
            >
              仅转存网盘
            </button>
          </div>
        </div>

        <div class="modal-group">
          <label class="modal-label" for="canonical-name-input">入库片名（下载后自动规范目录名）</label>
          <input
            id="canonical-name-input"
            v-model="canonicalName"
            type="text"
            class="modal-input"
            placeholder="例如：沙丘2"
          />
        </div>

        <div class="modal-group">
          <div class="modal-group-head">
            <div class="modal-head-left">
              <label class="modal-label">分享文件清单（实时验活）</label>
              <span v-if="shareFiles.length > 0" class="selected-summary">
                已选 {{ selectedFsIds.length }} / {{ shareFiles.length }} 项
                <template v-if="selectedTotalBytes > 0"> · 共 {{ formatBytes(selectedTotalBytes) }}</template>
              </span>
            </div>
            <button
              v-if="shareFiles.length > 0"
              type="button"
              class="text-link"
              @click="toggleSelectAll"
            >
              {{ selectedFsIds.length === shareFiles.length ? "取消全选" : "全选" }}
            </button>
          </div>

          <div v-if="dirBreadcrumbs.length > 0" class="dir-breadcrumbs">
            <button
              v-for="(crumb, cIdx) in dirBreadcrumbs"
              :key="crumb.path"
              type="button"
              class="crumb-btn"
              :class="{ current: cIdx === dirBreadcrumbs.length - 1 }"
              @click="loadShareDir(crumb.path)"
            >
              <span>{{ crumb.label }}</span>
              <span v-if="cIdx < dirBreadcrumbs.length - 1" class="crumb-sep">/</span>
            </button>
          </div>

          <div v-if="diskSpaceInsufficient" class="disk-warn">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" stroke-linecap="round" />
              <line x1="12" y1="17" x2="12.01" y2="17" stroke-linecap="round" />
            </svg>
            <span>
              NAS 空间不足警告：当前已选 {{ formatBytes(selectedTotalBytes) }}，媒体库可用空间仅
              {{ diskInfo?.freeGB }} GB，请减少勾选或先释放磁盘空间。
            </span>
          </div>

          <div v-if="smartSelectHint" class="smart-hint">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span>{{ smartSelectHint }}</span>
          </div>

          <div v-if="inspectLoading" class="inspect-box">正在验证分享链接并读取文件列表...</div>
          <div v-else-if="inspectError" class="inspect-err">{{ inspectError }}</div>
          <div v-else-if="shareFiles.length === 0" class="inspect-box">该分享暂无可用文件</div>
          <div v-else class="file-list">
            <div
              v-for="file in shareFiles"
              :key="file.fs_id"
              class="file-row"
              :class="{ junk: isJunkFile(file), isdir: file.isdir }"
            >
              <input
                v-model="selectedFsIds"
                type="checkbox"
                :value="file.fs_id"
                class="file-check"
              />
              <span class="file-type" :class="{ dir: file.isdir }">{{ file.isdir ? "DIR" : "FILE" }}</span>
              <button
                v-if="file.isdir"
                type="button"
                class="file-name dir-link"
                :title="`点击进入目录：${file.server_filename}`"
                @click="loadShareDir(file.path)"
              >
                {{ file.server_filename }}
              </button>
              <span v-else class="file-name" :title="file.server_filename">{{ file.server_filename }}</span>
              <span v-if="isJunkFile(file)" class="file-tag junk">广告/杂项</span>
              <button
                v-if="file.isdir"
                type="button"
                class="dir-enter-btn"
                @click="loadShareDir(file.path)"
              >
                进入 ›
              </button>
              <span class="file-size">{{ file.sizeText }}</span>
            </div>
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
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import request from "@/utils/request";
import {
  baiduApi,
  type BaiduShareFile,
  type BaiduVerifyBatchResult,
  type BaiduDiskInfo,
} from "@/api/baidu";
import { resolveJellyfinUrl } from "@/api/jellyfin";
import { useJellyfinStore } from "@/stores/jellyfin";
import {
  getSearchHistory,
  addSearchHistory,
  removeSearchHistory,
  clearSearchHistory,
} from "@/utils/searchHistory";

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
const jellyfinStore = useJellyfinStore();

const currentQuery = ref("");
const doubanCover = ref("");
const doubanRate = ref("");
const doubanUrl = ref("");
const categoryLabel = ref("");
const searchHistory = ref<string[]>(getSearchHistory());

type SpecFilterKey = "4K" | "1080P" | "HDR" | "SUB";

const loading = ref(false);
const allBaiduItems = ref<BaiduResourceCard[]>([]);
const selectedFilters = ref<SpecFilterKey[]>([]);
const verifyingBatch = ref(false);
const verifyMap = ref<Record<string, BaiduVerifyBatchResult>>({});
const diskInfo = ref<BaiduDiskInfo | null>(null);

let searchAbortController: AbortController | null = null;
let searchSeq = 0;

const modalVisible = ref(false);
const selectedItem = ref<BaiduResourceCard | null>(null);
const canonicalName = ref("");
const targetLibrary = ref<"auto" | "movies" | "tv" | "anime" | "concerts">("auto");
const doDownload = ref(true);

const detectedLibrary = computed<"movies" | "tv" | "anime" | "concerts">(() => {
  const title = (canonicalName.value || selectedItem.value?.title || "").trim();
  const cat = typeof route.query.category === "string" ? route.query.category : "";
  const chosen = shareFiles.value.filter((f) => selectedFsIds.value.includes(f.fs_id));
  const names = (chosen.length > 0 ? chosen : shareFiles.value).map((f) => f.server_filename || "");

  if (
    /演唱会|音乐/i.test(cat) ||
    /(?:演唱会|巡回|巡演|音乐会|live\s*tour|concert)/i.test(title) ||
    names.some((n) => /(?:演唱会|巡回|巡演|concert)/i.test(n))
  ) {
    return "concerts";
  }

  if (
    /动漫|动画|番剧/i.test(cat) ||
    /(?:动漫|国漫|日漫|番剧|新番|\bOVA\b|\bOAD\b|\banime\b)/i.test(title) ||
    names.some((n) => /(?:动漫|国漫|日漫|番剧|\bOVA\b|\bOAD\b|\banime\b)/i.test(n))
  ) {
    return "anime";
  }

  const videoCount = names.filter((n) => /\.(mp4|mkv|avi|mov|wmv|flv|ts|m2ts|rmvb|webm)$/i.test(n)).length;
  const hasEp = names.some((n) =>
    /(?:S\d{1,2}\s*[._-]?\s*E\d{1,3}|第\s*\d{1,3}\s*[季集话話]|(?:^|[\s._\-\[\(【])(?:EP|E)\s*\d{1,3}(?:$|[\s._\-\]\)】])|season\s*\d+)/i.test(n)
  );
  if (hasEp || videoCount >= 2) return "tv";
  if (/电视剧|剧集|综艺|纪录片/i.test(cat)) return "tv";
  if (/(?:第\s*\d+\s*[季部集话]|全\s*\d+\s*[集话]|更新至|连载|美剧|韩剧|日剧|国产剧|season\s*\d+|\bS\d{1,2}\b)/i.test(title)) {
    return "tv";
  }
  return "movies";
});

const detectedLibraryLabel = computed(() => {
  if (detectedLibrary.value === "anime") return "动漫";
  if (detectedLibrary.value === "tv") return "电视剧";
  if (detectedLibrary.value === "concerts") return "演唱会";
  return "电影";
});
const inspectLoading = ref(false);
const inspectError = ref("");
const shareFiles = ref<BaiduShareFile[]>([]);
const selectedFsIds = ref<string[]>([]);
const currentDir = ref("/");
const smartSelectHint = ref("");
const submitting = ref(false);

const FIVE_GB_BYTES = 5 * 1024 * 1024 * 1024;
const JUNK_EXT_RE = /\.(png|jpe?g|txt|url|html?|gif|webp|apk|exe)$/i;
const VIDEO_EXT_RE = /\.(mkv|mp4|avi|mov|wmv|flv|ts|m2ts|rmvb|webm|iso)$/i;

const isJunkFile = (file: BaiduShareFile) => !file.isdir && JUNK_EXT_RE.test(file.server_filename);

const isHugeVideoFile = (file: BaiduShareFile) =>
  !file.isdir && file.size > FIVE_GB_BYTES && (VIDEO_EXT_RE.test(file.server_filename) || !isJunkFile(file));

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(idx >= 3 ? 2 : 1)} ${units[idx]}`;
};

const matchedJellyfin = computed(() =>
  currentQuery.value ? jellyfinStore.matchTitle(currentQuery.value) : null
);

const selectedTotalBytes = computed(() => {
  if (selectedFsIds.value.length === 0) return 0;
  const chosen = new Set(selectedFsIds.value);
  return shareFiles.value.reduce((acc, f) => (chosen.has(f.fs_id) ? acc + (f.size || 0) : acc), 0);
});

const diskSpaceInsufficient = computed(() => {
  if (!doDownload.value || !diskInfo.value || selectedTotalBytes.value <= 0) return false;
  const freeBytes = diskInfo.value.freeGB * 1024 * 1024 * 1024;
  return selectedTotalBytes.value > freeBytes;
});

const dirBreadcrumbs = computed(() => {
  const dir = currentDir.value || "/";
  if (dir === "/") return [{ label: "根目录", path: "/" }];
  const parts = dir.split("/").filter(Boolean);
  const list = [{ label: "根目录", path: "/" }];
  let acc = "";
  for (const part of parts) {
    acc += `/${part}`;
    list.push({ label: part, path: acc });
  }
  return list;
});

const fallbackQueries = computed(() => {
  const q = currentQuery.value.trim();
  if (!q) return [];
  const candidates: string[] = [];
  const noYear = q.replace(/\s*[(\[（【]?(?:19|20)\d{2}[)\]）】]?\s*/g, " ").trim();
  if (noYear && noYear !== q) candidates.push(noYear);
  const noSeason = noYear.replace(/\s*(?:第[一二三四五六七八九十\d]+[季部]|Season\s*\d+|S\d+)\s*$/i, "").trim();
  if (noSeason && noSeason !== q && !candidates.includes(noSeason)) candidates.push(noSeason);
  const mainPart = noSeason.split(/[:：\-—–\s]/)[0]?.trim();
  if (mainPart && mainPart.length >= 2 && mainPart !== q && !candidates.includes(mainPart)) {
    candidates.push(mainPart);
  }
  return candidates.slice(0, 3);
});

const coverProxyUrl = computed(() =>
  doubanCover.value ? `/api/douban/image?url=${encodeURIComponent(doubanCover.value)}` : ""
);

const SPEC_TAG_MAP: Record<SpecFilterKey, string> = {
  "4K": "4K",
  "1080P": "1080P",
  HDR: "HDR/杜比",
  SUB: "中字/双语",
};

const specFilterOptions = computed(() => {
  const list = allBaiduItems.value;
  const defs: Array<{ key: SpecFilterKey; label: string }> = [
    { key: "4K", label: "4K" },
    { key: "1080P", label: "1080P" },
    { key: "HDR", label: "HDR/杜比" },
    { key: "SUB", label: "中字/双语" },
  ];
  return defs
    .map((d) => ({
      ...d,
      count: list.filter((i) => i.extraTags.includes(SPEC_TAG_MAP[d.key])).length,
    }))
    .filter((f) => f.count > 0);
});

const toggleSpecFilter = (key: SpecFilterKey) => {
  if (selectedFilters.value.includes(key)) {
    selectedFilters.value = selectedFilters.value.filter((k) => k !== key);
  } else {
    selectedFilters.value = [...selectedFilters.value, key];
  }
};

const filteredItems = computed(() => {
  const base =
    selectedFilters.value.length === 0
      ? allBaiduItems.value
      : allBaiduItems.value.filter((item) =>
          selectedFilters.value.every((f) => item.extraTags.includes(SPEC_TAG_MAP[f]))
        );
  // Sink verified dead shares cleanly to the bottom while keeping relative order
  return [...base].sort((a, b) => {
    const aDead = verifyMap.value[a.url] && !verifyMap.value[a.url].valid ? 1 : 0;
    const bDead = verifyMap.value[b.url] && !verifyMap.value[b.url].valid ? 1 : 0;
    return aDead - bDead;
  });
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

const doSearch = async (q: string, forceRefresh = false) => {
  const kw = q.trim();
  if (!kw) {
    allBaiduItems.value = [];
    return;
  }
  if (searchAbortController) {
    searchAbortController.abort();
  }
  const controller = new AbortController();
  searchAbortController = controller;
  const seq = ++searchSeq;

  searchHistory.value = addSearchHistory(kw);
  loading.value = true;
  selectedFilters.value = [];
  verifyMap.value = {};
  allBaiduItems.value = [];
  try {
    const res: any = await request.get("/api/search", {
      params: forceRefresh ? { keyword: kw, refresh: "1" } : { keyword: kw },
      timeout: 45000,
      signal: controller.signal,
    });
    if (seq !== searchSeq) return;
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
  } catch (err: any) {
    if (err?.code === "ERR_CANCELED" || err?.name === "CanceledError") return;
    if (seq === searchSeq) {
      allBaiduItems.value = [];
    }
  } finally {
    if (seq === searchSeq) {
      loading.value = false;
    }
  }
};

const handleVerifyTop5 = async () => {
  const targets = filteredItems.value.slice(0, 5);
  if (targets.length === 0) return;
  verifyingBatch.value = true;
  try {
    const results = await baiduApi.verifyBatch(
      targets.map((item) => ({ url: item.url, pwd: item.pwd || undefined }))
    );
    const next = { ...verifyMap.value };
    let liveCount = 0;
    for (const r of results) {
      next[r.url] = r;
      if (r.valid) liveCount += 1;
    }
    verifyMap.value = next;
    ElMessage.success(`验活完成：${liveCount} / ${results.length} 条有效`);
  } catch {
    // handled by interceptor
  } finally {
    verifyingBatch.value = false;
  }
};

const quickSearch = (term: string) => {
  router.push({ path: "/resource", query: { q: term } });
};

const handleRemoveHistory = (term: string) => {
  searchHistory.value = removeSearchHistory(term);
};

const handleClearHistory = () => {
  clearSearchHistory();
  searchHistory.value = [];
};

const syncFromRoute = () => {
  const directUrl = String(route.query.directUrl || "").trim();
  const directPwd = String(route.query.directPwd || "").trim();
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
    searchHistory.value = getSearchHistory();
  }
  if (directUrl && isBaiduUrl(directUrl)) {
    openDownloadModal({
      title: q || "百度网盘直链下载",
      url: directUrl,
      pwd: directPwd,
      source: "直链粘贴",
      pubDate: "",
      extraTags: [],
    });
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

const applySmartSelection = (files: BaiduShareFile[]) => {
  smartSelectHint.value = "";
  if (files.length === 0) {
    selectedFsIds.value = [];
    return;
  }
  const nonJunk = files.filter((f) => !isJunkFile(f));
  const junkCount = files.length - nonJunk.length;
  const hugeVideos = nonJunk.filter(isHugeVideoFile);

  if (hugeVideos.length >= 2) {
    const largest = hugeVideos.reduce((best, cur) => (cur.size > best.size ? cur : best));
    selectedFsIds.value = [largest.fs_id];
    const parts = [
      `检测到 ${hugeVideos.length} 个大于 5GB 的大视频文件（疑似多版本重复），已默认仅勾选最大单文件（${largest.sizeText}）`,
    ];
    if (junkCount > 0) {
      parts.push(`并自动排除 ${junkCount} 个广告/杂项文件`);
    }
    smartSelectHint.value = parts.join("，") + "。";
    return;
  }

  if (nonJunk.length > 0) {
    selectedFsIds.value = nonJunk.map((f) => f.fs_id);
    if (junkCount > 0) {
      smartSelectHint.value = `已自动排除 ${junkCount} 个广告/杂项文件（.png/.jpg/.txt/.url/.html 等）。`;
    }
  } else {
    selectedFsIds.value = files.map((f) => f.fs_id);
  }
};

const fetchDiskInfo = async () => {
  try {
    const status = await baiduApi.getStatus();
    if (status?.disk) {
      diskInfo.value = status.disk;
    }
  } catch {
    // ignore
  }
};

const loadShareDir = async (dirPath = "/") => {
  if (!selectedItem.value) return;
  inspectLoading.value = true;
  inspectError.value = "";
  shareFiles.value = [];
  selectedFsIds.value = [];
  smartSelectHint.value = "";
  currentDir.value = dirPath || "/";

  try {
    const data = await baiduApi.getShareInfo(
      selectedItem.value.url,
      selectedItem.value.pwd,
      dirPath === "/" ? undefined : dirPath
    );
    shareFiles.value = data?.list || [];
    currentDir.value = data?.dir || dirPath || "/";
    if (
      canonicalName.value === "百度网盘直链下载" &&
      shareFiles.value.length === 1 &&
      shareFiles.value[0].server_filename
    ) {
      canonicalName.value = shareFiles.value[0].server_filename.replace(/\.[^.]+$/, "");
    }
    applySmartSelection(shareFiles.value);
  } catch (err) {
    inspectError.value = (err as Error).message || "分享链接已失效或无法读取";
  } finally {
    inspectLoading.value = false;
  }
};

const openDownloadModal = async (item: BaiduResourceCard) => {
  selectedItem.value = item;
  canonicalName.value = currentQuery.value || item.title;
  targetLibrary.value = "auto";
  doDownload.value = true;
  currentDir.value = "/";
  modalVisible.value = true;
  fetchDiskInfo();
  await loadShareDir("/");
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
    const cleanCanonical = canonicalName.value.trim() || currentQuery.value || selectedItem.value.title;
    const chosenNames = shareFiles.value
      .filter((f) => selectedFsIds.value.includes(f.fs_id))
      .map((f) => f.server_filename)
      .filter(Boolean);
    await baiduApi.startDownload({
      url: selectedItem.value.url,
      pwd: selectedItem.value.pwd,
      title: cleanCanonical,
      canonicalName: cleanCanonical,
      fsIds: selectedFsIds.value,
      library: targetLibrary.value,
      category: typeof route.query.category === "string" ? route.query.category : undefined,
      fileNames: chosenNames,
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
onMounted(() => {
  jellyfinStore.ensureLoaded();
  fetchDiskInfo();
  syncFromRoute();
});
onUnmounted(() => {
  if (searchAbortController) {
    searchAbortController.abort();
  }
});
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

.in-lib-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 3px;
  background: rgba(70, 211, 105, 0.16);
  border: 1px solid rgba(70, 211, 105, 0.55);
  color: var(--nf-green);
  font-size: 12px;
  font-weight: 700;

  svg {
    width: 13px;
    height: 13px;
  }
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
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
}

.btn-jellyfin-play {
  height: 38px;
  padding: 0 20px;
  border: none;
  border-radius: 4px;
  background: var(--nf-green);
  color: #09130b;
  font-size: 13px;
  font-weight: 800;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: filter 0.16s ease;

  svg {
    width: 15px;
    height: 15px;
  }

  &:hover {
    filter: brightness(1.08);
  }
}

.ext-svg {
  width: 13px;
  height: 13px;
  margin-left: 6px;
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

.toolbar-right {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.btn-verify-batch {
  height: 30px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(70, 211, 105, 0.45);
  background: rgba(70, 211, 105, 0.12);
  color: var(--nf-green);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.16s ease;

  svg {
    width: 14px;
    height: 14px;
  }

  &:hover:not(:disabled) {
    background: var(--nf-green);
    color: #09130b;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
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
  &.dead {
    opacity: 0.48;
  }
}

.ep-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.verify-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;

  svg {
    width: 11px;
    height: 11px;
  }

  &.live {
    background: rgba(70, 211, 105, 0.14);
    border: 1px solid rgba(70, 211, 105, 0.5);
    color: var(--nf-green);
  }

  &.dead {
    background: rgba(229, 9, 20, 0.14);
    border: 1px solid rgba(229, 9, 20, 0.45);
    color: #fca5a5;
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
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 20px;
    color: #fff;
  }
  p {
    margin: 0 0 6px;
    color: #8c8c8c;
    font-size: 14px;
  }
}

.fallback-chips {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 6px;
}

.fallback-label {
  font-size: 13px;
  color: #8c8c8c;
}

.fallback-chip {
  height: 32px;
  padding: 0 14px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: #181818;
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;

  &:hover {
    background: #ffffff;
    border-color: #ffffff;
    color: #000000;
  }
}

.inline-kbd {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.08);
  color: #e5e5e5;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 12px;
}

.history-panel {
  width: 100%;
  max-width: 640px;
  margin: 6px 0 10px;
  padding: 16px 18px;
  border-radius: 6px;
  background: #181818;
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 12px;
  text-align: left;
}

.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.history-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #a3a3a3;
  letter-spacing: 0.4px;

  svg {
    width: 14px;
    height: 14px;
  }
}

.history-clear {
  border: none;
  background: transparent;
  color: #737373;
  font-size: 12px;
  cursor: pointer;
  padding: 0;

  &:hover {
    color: #ffffff;
  }
}

.history-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.history-pill {
  display: inline-flex;
  align-items: center;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: #121212;
  transition: border-color 0.16s ease, background 0.16s ease;

  &:hover {
    border-color: rgba(255, 255, 255, 0.42);
    background: #202020;
  }
}

.history-pill-text {
  border: none;
  background: transparent;
  color: #e5e5e5;
  font-size: 13px;
  padding: 6px 8px 6px 12px;
  cursor: pointer;

  &:hover {
    color: #ffffff;
  }
}

.history-pill-del {
  border: none;
  background: transparent;
  color: #737373;
  padding: 6px 8px 6px 2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;

  svg {
    width: 12px;
    height: 12px;
  }

  &:hover {
    color: var(--nf-red);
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
  gap: 10px;
}

.modal-head-left {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
}

.selected-summary {
  font-size: 12px;
  color: var(--nf-green);
  font-weight: 600;
}

.modal-label {
  font-size: 13px;
  font-weight: 600;
  color: #e5e5e5;
}

.modal-input {
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #121212;
  color: #ffffff;
  font-size: 13px;
  outline: none;
  transition: border-color 0.16s ease;

  &:focus {
    border-color: #ffffff;
  }

  &::placeholder {
    color: #737373;
  }
}

.dir-breadcrumbs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 4px;
  background: #121212;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.crumb-btn {
  border: none;
  background: transparent;
  color: #a3a3a3;
  font-size: 12px;
  padding: 2px 4px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;

  &:hover {
    color: #ffffff;
  }

  &.current {
    color: #ffffff;
    font-weight: 700;
  }
}

.crumb-sep {
  color: #525252;
}

.disk-warn {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 4px;
  background: rgba(229, 9, 20, 0.14);
  border: 1px solid rgba(229, 9, 20, 0.55);
  color: #fecaca;
  font-size: 12px;
  line-height: 1.45;

  svg {
    width: 15px;
    height: 15px;
    color: var(--nf-red);
    flex-shrink: 0;
    margin-top: 1px;
  }
}

.smart-hint {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 4px;
  background: rgba(70, 211, 105, 0.1);
  border: 1px solid rgba(70, 211, 105, 0.35);
  color: #c9f7d5;
  font-size: 12px;
  line-height: 1.45;

  svg {
    width: 15px;
    height: 15px;
    color: var(--nf-green);
    flex-shrink: 0;
    margin-top: 1px;
  }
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
  &.junk {
    opacity: 0.58;
  }
}

.file-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 3px;
  white-space: nowrap;

  &.junk {
    background: rgba(255, 255, 255, 0.07);
    color: #8c8c8c;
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

  &.dir {
    border-color: rgba(255, 255, 255, 0.5);
    color: #ffffff;
  }
}

.file-name {
  flex: 1;
  color: #f5f5f5;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;

  &.dir-link {
    border: none;
    background: transparent;
    padding: 0;
    text-align: left;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      color: #ffffff;
      text-decoration: underline;
    }
  }
}

.dir-enter-btn {
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.05);
  color: #d4d4d4;
  border-radius: 3px;
  padding: 2px 8px;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    border-color: #ffffff;
    color: #ffffff;
  }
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
