import { defineStore } from "pinia";
import { doubanApi, type DiscoverItem } from "@/api/douban";
import { HotListItem } from "@/types/douban";
import { ElMessage } from "element-plus";

const HOME_ROWS_TTL_MS = 5 * 60 * 1000;

export interface CachedHomeRow {
  key: string;
  title: string;
  channel: string;
  country?: string;
  sort?: "U" | "S" | "R" | "T";
  items: DiscoverItem[];
}

interface StoreType {
  hotList: HotListItem[];
  loading: boolean;
  currentParams: CurrentParams;
  homeRows: CachedHomeRow[];
  homeRowsLoadedAt: number;
}

interface CurrentParams {
  type: string;
  tag?: string;
}

export const useDoubanStore = defineStore("douban", {
  state: (): StoreType => ({
    hotList: [],
    loading: false,
    currentParams: {
      type: "movie",
      tag: "热门",
    },
    homeRows: [],
    homeRowsLoadedAt: 0,
  }),

  actions: {
    isHomeRowsFresh(): boolean {
      return (
        this.homeRows.length > 0 && Date.now() - this.homeRowsLoadedAt < HOME_ROWS_TTL_MS
      );
    },
    setHomeRows(rows: CachedHomeRow[]) {
      this.homeRows = rows;
      this.homeRowsLoadedAt = Date.now();
    },
    async getHotList() {
      this.loading = true;
      try {
        const params = {
          type: this.currentParams.type,
          tag: this.currentParams.tag || "热门",
          page_limit: "20",
          page_start: "0",
        };
        const result = await doubanApi.getHotList(params);
        if (result && result.length > 0) {
          this.hotList = result;
        } else {
          ElMessage.warning("获取热门列表失败");
        }
      } catch (error: any) {
        ElMessage.error(error?.message || "获取热门列表失败");
      } finally {
        this.loading = false;
      }
    },
    setCurrentParams(currentParams: CurrentParams) {
      this.currentParams = currentParams;
      this.getHotList();
    },
  },
});
