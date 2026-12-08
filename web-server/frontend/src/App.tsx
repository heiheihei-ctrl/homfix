import { App as AntdApp, ConfigProvider, theme } from 'antd';
import enGB from 'antd/locale/en_GB';
import msMY from 'antd/locale/ms_MY';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/en-gb';
import 'dayjs/locale/ms';
import 'dayjs/locale/zh-cn';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { queryClient } from './api/queryClient';
import { router } from './router';
import ErrorBoundary from './components/ErrorBoundary';
import MessageBridge from './components/MessageBridge';
import { language } from './i18n';

const locales = { zh: zhCN, en: enGB, ms: msMY };
dayjs.locale({ zh: 'zh-cn', en: 'en-gb', ms: 'ms' }[language]);

export default function App(): JSX.Element {
  return (
    <ErrorBoundary>
      <ConfigProvider
        locale={locales[language]}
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
