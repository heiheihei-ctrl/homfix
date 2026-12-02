# syntax=docker/dockerfile:1

# ---------- 构建阶段 ----------
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
# 生产环境通过 Nginx 同源反代 /api
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ARG VITE_AMAP_KEY
ARG VITE_AMAP_WORLD_MAP_ENABLED=true
RUN npm run build

# ---------- 运行阶段 ----------
FROM nginx:1.27-alpine
ENV TZ=Asia/Kuala_Lumpur
ENV AMAP_SECURITY_JS_CODE=""
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
