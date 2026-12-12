import { createRouter, createWebHistory } from "vue-router";
import routes from "./pc-routes";

// 统一使用一套响应式暗黑影院界面（桌面 + 移动自适应）
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
