import { translate } from '@/i18n';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Result } from 'antd';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** 全局错误边界：捕获渲染期异常，避免整页白屏 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // 生产环境可在此上报 Sentry 等监控平台
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = (): void => {
    this.setState({ error: null });
    window.location.reload();
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <Result
          status="error"
          title={translate('页面出错了')}
          subTitle={this.state.error.message || translate('发生未知错误，请刷新重试')}
          extra={
            <Button type="primary" onClick={this.handleReload}>
              {translate('刷新页面')}
            </Button>
          }
        />
      );
    }
    return this.props.children;
  }
}
