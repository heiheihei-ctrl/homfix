import { translate } from '@/i18n';
import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';

export default function NotFoundPage(): JSX.Element {
  const navigate = useNavigate();
  const role = useAuthStore((state) => state.user?.role);
  return (
    <Result
      status="404"
      title="404"
      subTitle={translate('页面不存在，或你没有访问权限')}
      extra={
        <Button
          type="primary"
          onClick={() => navigate(role === 'branch' ? '/branch/home' : '/admin/home', { replace: true })}
        >
          {role === 'branch' ? translate('返回业务中心首页') : translate('返回管理后台首页')}
        </Button>
      }
    />
  );
}
