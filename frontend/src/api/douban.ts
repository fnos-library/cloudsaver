import request from "@/utils/request";
import { HotListItem, HotListParams } from "@/types/douban";

export interface DiscoverItem {
  id: string;
  title: string;
  rate: string;
  cover: string;
  url: string;
  is_new?: boolean;
  directors?: string[];
  casts?: string[];
}

export interface DiscoverParams {
  sort?: "U" | "S" | "R" | "T";
  range?: string;
  tags?: string;
  genres?: string;
  countries?: string;
  year_range?: string;
  start?: number;
  limit?: number;
}

export const doubanApi = {
  async getHotList(params: HotListParams) {
    const { data } = await request.get<HotListItem[]>("/api/douban/hot", {
      params,
    });
    return data;
  },
  async discover(params: DiscoverParams) {
    const { data } = await request.get<DiscoverItem[]>("/api/douban/discover", {
      params,
    });
    return data || [];
  },
};
