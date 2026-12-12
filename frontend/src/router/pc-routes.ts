import type { RouteRecordRaw } from "vue-router";

const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "home",
    component: () => import("@/views/Home.vue"),
    redirect: "/douban",
    children: [
      {
        path: "/douban",
        name: "douban",
        component: () => import("@/views/Douban.vue"),
      },
      {
        path: "/resource",
        name: "resource",
        component: () => import("@/views/ResourceList.vue"),
      },
      {
        path: "/downloads",
        name: "downloads",
        component: () => import("@/views/Downloads.vue"),
      },
      {
        path: "/watchlist",
        name: "watchlist",
        component: () => import("@/views/Watchlist.vue"),
      },
      {
        path: "/library",
        name: "library",
        component: () => import("@/views/Library.vue"),
      },
      {
        path: "/setting",
        name: "setting",
        component: () => import("@/views/Setting.vue"),
      },
    ],
  },
  {
    path: "/login",
    redirect: "/douban",
  },
  {
    path: "/:pathMatch(.*)*",
    redirect: "/douban",
  },
];

export default routes;
