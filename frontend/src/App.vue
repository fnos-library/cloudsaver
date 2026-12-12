<template>
  <el-config-provider>
    <router-view />
  </el-config-provider>
</template>

<style>
:root {
  --cs-bg: #0b0f19;
  --cs-bg-elevated: #111827;
  --cs-surface: #151e31;
  --cs-surface-hover: #1d2942;
  --cs-border: rgba(255, 255, 255, 0.08);
  --cs-border-strong: rgba(255, 255, 255, 0.16);
  --cs-text: #f8fafc;
  --cs-text-secondary: #94a3b8;
  --cs-text-muted: #64748b;
  --cs-red: #e50914;
  --cs-red-hover: #f6121d;
  --cs-indigo: #6366f1;
  --cs-indigo-soft: rgba(99, 102, 241, 0.16);
  --cs-blue: #3b82f6;
  --cs-emerald: #10b981;
  --cs-amber: #f59e0b;

  /* Element Plus Dark Theme Overrides */
  --el-bg-color: #151e31;
  --el-bg-color-overlay: #151e31;
  --el-bg-color-page: #0b0f19;
  --el-text-color-primary: #f8fafc;
  --el-text-color-regular: #cbd5e1;
  --el-text-color-secondary: #94a3b8;
  --el-text-color-placeholder: #64748b;
  --el-border-color: rgba(255, 255, 255, 0.1);
  --el-border-color-light: rgba(255, 255, 255, 0.08);
  --el-border-color-lighter: rgba(255, 255, 255, 0.06);
  --el-fill-color: rgba(255, 255, 255, 0.06);
  --el-fill-color-light: rgba(255, 255, 255, 0.04);
  --el-fill-color-blank: transparent;
  --el-color-primary: #e50914;
  --el-color-primary-light-3: #f43f5e;
  --el-color-primary-dark-2: #b91c1c;
  --el-mask-color: rgba(5, 8, 16, 0.78);
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  font-size: 15px;
  font-family:
    "Inter",
    -apple-system,
    BlinkMacSystemFont,
    "PingFang SC",
    "Microsoft YaHei",
    "Segoe UI",
    sans-serif;
  line-height: 1.55;
  color: var(--cs-text);
  background-color: var(--cs-bg);
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

#app {
  min-height: 100vh;
  width: 100%;
  background:
    radial-gradient(ellipse 80% 45% at 50% -10%, rgba(99, 102, 241, 0.16), transparent 65%),
    radial-gradient(ellipse 60% 35% at 85% 0%, rgba(229, 9, 20, 0.12), transparent 60%),
    var(--cs-bg);
}

/* Custom Dark Scrollbar */
::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(148, 163, 184, 0.25);
  border-radius: 999px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(148, 163, 184, 0.42);
}

/* Element Plus Dialog / Message Dark Polish */
.el-dialog {
  background: #131c2e !important;
  border: 1px solid rgba(255, 255, 255, 0.1) !important;
  border-radius: 16px !important;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65) !important;
}
.el-dialog__title {
  color: #f8fafc !important;
  font-weight: 700 !important;
}
.el-dialog__header {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding-bottom: 14px !important;
  margin-right: 0 !important;
}
.el-message {
  background: #182236 !important;
  border-color: rgba(255, 255, 255, 0.12) !important;
  color: #f8fafc !important;
}
.el-checkbox__label {
  color: #e2e8f0 !important;
}
</style>
