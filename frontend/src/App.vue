<template>
  <el-config-provider>
    <router-view />
  </el-config-provider>
</template>

<style>
:root {
  --nf-bg: #141414;
  --nf-bg-deep: #0b0b0b;
  --nf-surface: #181818;
  --nf-surface-hover: #232323;
  --nf-surface-elevated: #262626;
  --nf-border: rgba(255, 255, 255, 0.09);
  --nf-border-strong: rgba(255, 255, 255, 0.22);
  --nf-text: #ffffff;
  --nf-text-secondary: #b3b3b3;
  --nf-text-muted: #777777;
  --nf-red: #e50914;
  --nf-red-hover: #f40612;
  --nf-green: #46d369;

  /* Element Plus Netflix Dark Overrides */
  --el-bg-color: #181818;
  --el-bg-color-overlay: #181818;
  --el-bg-color-page: #141414;
  --el-text-color-primary: #ffffff;
  --el-text-color-regular: #d4d4d4;
  --el-text-color-secondary: #a3a3a3;
  --el-text-color-placeholder: #737373;
  --el-border-color: rgba(255, 255, 255, 0.14);
  --el-border-color-light: rgba(255, 255, 255, 0.1);
  --el-border-color-lighter: rgba(255, 255, 255, 0.07);
  --el-fill-color: rgba(255, 255, 255, 0.07);
  --el-fill-color-light: rgba(255, 255, 255, 0.04);
  --el-fill-color-blank: transparent;
  --el-color-primary: #e50914;
  --el-color-primary-light-3: #f40612;
  --el-color-primary-dark-2: #b20710;
  --el-mask-color: rgba(0, 0, 0, 0.82);
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  width: 100%;
  min-height: 100%;
  font-size: 14px;
  font-family:
    "Netflix Sans",
    "Helvetica Neue",
    "Inter",
    -apple-system,
    BlinkMacSystemFont,
    "PingFang SC",
    "Microsoft YaHei",
    sans-serif;
  line-height: 1.5;
  color: var(--nf-text);
  background-color: var(--nf-bg);
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}

#app {
  min-height: 100vh;
  width: 100%;
  background: var(--nf-bg);
}

::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.18);
  border-radius: 999px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.34);
}

.el-dialog {
  background: #181818 !important;
  border: 1px solid rgba(255, 255, 255, 0.12) !important;
  border-radius: 10px !important;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.85) !important;
}
.el-dialog__title {
  color: #ffffff !important;
  font-weight: 700 !important;
  font-size: 17px !important;
}
.el-dialog__header {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding: 18px 22px 14px !important;
  margin-right: 0 !important;
}
.el-dialog__body {
  padding: 20px 22px !important;
}
.el-dialog__footer {
  padding: 12px 22px 18px !important;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}
.el-message {
  background: #1f1f1f !important;
  border: 1px solid rgba(255, 255, 255, 0.2) !important;
  color: #ffffff !important;
  padding: 14px 22px !important;
  border-radius: 8px !important;
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.78) !important;
  min-width: 280px !important;
}
.el-message--error {
  border-left: 4px solid #e50914 !important;
}
.el-message--success {
  border-left: 4px solid #46d369 !important;
}
.el-message__icon {
  width: 20px !important;
  height: 20px !important;
  font-size: 20px !important;
  margin-right: 10px !important;
  flex-shrink: 0;
}
.el-message__content {
  color: #ffffff !important;
  font-size: 15px !important;
  font-weight: 600 !important;
  line-height: 1.5 !important;
}
</style>
