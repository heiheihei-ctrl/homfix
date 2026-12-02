import { App } from 'antd';
import type { MessageInstance } from 'antd/es/message/interface';
import { useEffect } from 'react';

/**
 * 将 antd App 上下文中的 message 实例暴露给非 React 代码（如 Axios 拦截器）。
 */
let messageApi: MessageInstance | null = null;

export function getMessageApi(): MessageInstance | null {
  return messageApi;
}

export default function MessageBridge(): null {
  const { message } = App.useApp();
  useEffect(() => {
    messageApi = message;
    return () => {
      messageApi = null;
    };
  }, [message]);
  return null;
}
