# 构建前端项目
FROM node:20-alpine AS frontend-build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm install --registry=https://registry.npmmirror.com
COPY frontend/ ./
RUN npm run build

# 构建后端项目
FROM node:20-alpine AS backend-build
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --registry=https://registry.npmmirror.com
COPY backend/ ./
RUN rm -f database.sqlite
RUN npm run build

# 生产环境镜像（内置 Nginx + Node 后端 + BaiduPCS-Go）
FROM node:20-alpine

ARG BAIDUPCS_VERSION=v4.0.2
ARG TARGETARCH=amd64

# 安装 Nginx 与基础工具，下载静态编译的 BaiduPCS-Go
RUN apk add --no-cache nginx curl unzip ca-certificates \
  && ARCH="${TARGETARCH}" \
  && curl -fsSL "https://github.com/qjfoidnh/BaiduPCS-Go/releases/download/${BAIDUPCS_VERSION}/BaiduPCS-Go-${BAIDUPCS_VERSION}-linux-${ARCH}.zip" -o /tmp/baidupcs.zip \
  && unzip -q /tmp/baidupcs.zip -d /tmp/baidupcs \
  && mv /tmp/baidupcs/BaiduPCS-Go-${BAIDUPCS_VERSION}-linux-${ARCH}/BaiduPCS-Go /usr/local/bin/BaiduPCS-Go \
  && chmod +x /usr/local/bin/BaiduPCS-Go \
  && rm -rf /tmp/baidupcs /tmp/baidupcs.zip

WORKDIR /app

# 创建配置、数据、BaiduPCS 配置及下载挂载目录
RUN mkdir -p /app/config /app/data /app/pcs-config /downloads/movies /downloads/concerts

# 复制前端构建产物到 Nginx
COPY --from=frontend-build /app/dist /usr/share/nginx/html

# 复制 Nginx 配置文件
COPY nginx.conf /etc/nginx/nginx.conf

# 复制后端构建产物到生产环境镜像
COPY --from=backend-build /app/package*.json /app/
COPY --from=backend-build /app/dist /app/dist
COPY --from=backend-build /app/.env.example /app/.env.example

# 安装生产环境依赖
RUN npm install --omit=dev --registry=https://registry.npmmirror.com

VOLUME ["/app/config", "/app/data", "/app/pcs-config", "/downloads/movies", "/downloads/concerts"]

EXPOSE 8008

COPY docker-entrypoint.sh /app/
RUN chmod +x /app/docker-entrypoint.sh

ENTRYPOINT ["/app/docker-entrypoint.sh"]
