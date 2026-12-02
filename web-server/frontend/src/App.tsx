import { App as AntdApp, ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { queryClient } from './api/queryClient';
import { router } from './router';
import ErrorBoundary from './components/ErrorBoundary';
import MessageBridge from './components/MessageBridge';

dayjs.locale('zh-cn');

export default function App(): JSX.Element {
  return (
    <ErrorBoundary>
      <ConfigProvider
        locale={zhCN}
        theme={{
          algorithm: theme.defaultAlgorithm,
          token: {
            colorPrimary: '#1677ff',
            borderRadius: 8,
          },
          components: {
            Layout: { siderBg: '#001529', headerBg: '#ffffff' },
          },
        }}
      >
        <AntdApp>
          {/* 让 Axios 拦截器能使用带主题上下文的 message */}
          <MessageBridge />
          <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} future={{ v7_startTransition: true }} />
          </QueryClientProvider>
        </AntdApp>
      </ConfigProvider>
    </ErrorBoundary>
  );
}
