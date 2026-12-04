import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_PROXY_TARGET || 'http://localhost:3000';
  const amapProxy = (target: string) => ({
    target,
    changeOrigin: true,
    rewrite(path: string) {
      const url = new URL(`https://amap.invalid${path.slice('/_AMapService'.length)}`);
      url.searchParams.set('jscode', env.AMAP_SECURITY_JS_CODE);
      return url.pathname + url.search;
    },
  });

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      host: true,
      // 开发环境将 /api 代理到 NestJS，后端同时也开启了 CORS，可二选一
      proxy: {
        ...(env.AMAP_SECURITY_JS_CODE && {
          '/_AMapService/v4/map/styles': amapProxy('https://webapi.amap.com'),
          '/_AMapService/v3/vectormap': amapProxy('https://fmap01.amap.com'),
          '/_AMapService/': amapProxy('https://restapi.amap.com'),
        }),
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        // 后台上传的分类图标等静态资源
        '/uploads': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    build: {
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        input: {
          admin: fileURLToPath(new URL('./index.html', import.meta.url)),
          arrivalMap: fileURLToPath(new URL('./arrival-map.html', import.meta.url)),
        },
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            antd: ['antd', '@ant-design/icons'],
          },
        },
      },
    },
  };
});
