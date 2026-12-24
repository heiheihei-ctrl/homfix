import { translate } from '@/i18n';
import { useState } from 'react';
import { Alert, Button, Card, Checkbox, Form, Input, Typography, App as AntdApp } from 'antd';
import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi, type LoginParams } from '@/api/auth';
import { ApiError } from '@/api/request';
import { useAuthStore } from '@/stores/auth';
import { safeRedirect } from '@/utils/role';
import LanguageSelector from '@/components/LanguageSelector';

const { Title, Text } = Typography;

export default function LoginPage(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { message } = AntdApp.useApp();
  const setAuth = useAuthStore((state) => state.setAuth);
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const [changingPassword, setChangingPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const redirect = searchParams.get('redirect');

  // 已登录直接进入目标页；回跳地址不属于当前角色时回到该角色首页
  if (token) {
    return <Navigate to={safeRedirect(user?.role, redirect)} replace />;
  }

  const handleSubmit = async (values: LoginParams & { remember?: boolean }): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      // 只提交后端 DTO 声明的字段（remember 仅为前端偏好）
      const result = await authApi.login({ username: values.username, password: values.password, newPassword: values.newPassword });
      setAuth(result.accessToken, result.user);
      message.success(translate('欢迎回来，{0}', [result.user.username]));
      // 换账号登录时，旧账号留下的?redirect= 可能指向另一种角色的页面，需要按新角色纠正
      navigate(safeRedirect(result.user.role, redirect), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.body?.code === 'password_change_required') setChangingPassword(true);
      setError(err instanceof ApiError ? err.message : translate('登录失败，请稍后重试'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        background: 'linear-gradient(135deg, #001529 0%, #0b2b4a 45%, #123c63 100%)',
      }}
    >
      {/* 左侧品牌区 */}
      <div
        style={{
          flex: '0 0 64%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '0 8%',
          color: '#fff',
        }}
      >
        <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: 2 }}>
          <span
            style={{
              display: 'inline-flex',
              width: 40,
              height: 40,
              borderRadius: 10,
              background: '#1677ff',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 12,
              fontSize: 20,
            }}
          >
            H
          </span>
          HOMFIX
        </div>
        <Title level={2} style={{ color: '#fff', marginTop: 28, marginBottom: 8 }}>
          {translate('家居维修服务平台 · 后台管理')}
        </Title>
        <Text style={{ color: 'rgba(255,255,255,.72)', fontSize: 15 }}>
          {translate('订单派单、服务履约、人员资源池与财务结算，一站式管理马来西亚本地业务。')}
        </Text>
        <div style={{ marginTop: 36, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {['KUALA LUMPUR', 'PENANG', 'IPOH', 'JOHOR BAHRU'].map((city) => (
            <span
              key={city}
              style={{
                padding: '6px 14px',
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,.28)',
                color: 'rgba(255,255,255,.85)',
                fontSize: 12,
                letterSpacing: 1,
              }}
            >
              {city}
            </span>
          ))}
        </div>
      </div>

      {/* 右侧登录表单 */}
      <div
        style={{
          flex: '0 0 36%',
          minWidth: 360,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          background: '#f5f7fa',
        }}
      >
        <Card style={{ width: '100%', maxWidth: 412, boxShadow: '0 10px 30px rgba(0,21,41,.08)' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}>
            <LanguageSelector />
          </div>
          <Title level={3} style={{ marginBottom: 4 }}>
            {translate('登录')}
          </Title>
          <Text type="secondary">{translate('请使用后台账号登录系统')}</Text>

          {error && <Alert type="error" message={error} showIcon style={{ marginTop: 16 }} />}

          <Form<LoginParams & { remember?: boolean }>
            layout="vertical"
            size="large"
            style={{ marginTop: 20 }}
            initialValues={{ remember: true }}
            onValuesChange={(values) => { if ('username' in values) setChangingPassword(false); }}
            onFinish={(values) => void handleSubmit(values)}
          >
            <Form.Item
              name="username"
              label={translate('用户名')}
              rules={[{ required: true, message: translate('请输入用户名') }]}
            >
              <Input prefix={<UserOutlined />} placeholder={translate('请输入用户名')} autoComplete="username" />
            </Form.Item>

            <Form.Item
              name="password"
              label={translate('密码')}
              rules={[
                { required: true, message: translate('请输入密码') },
                { min: 6, message: translate('密码至少 6 位') },
              ]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder={translate('请输入密码')}
                autoComplete="current-password"
              />
            </Form.Item>

            {changingPassword && (
              <Form.Item name="newPassword" label={translate('新密码')} preserve={false}
                rules={[{ required: true, min: 8, max: 64, message: translate('新密码需为 8 至 64 位') }]}>
                <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
              </Form.Item>
            )}

            <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 12 }}>
              <Checkbox>{translate('记住我')}</Checkbox>
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={loading} block>
              {translate('登录')}
            </Button>
          </Form>


        </Card>
      </div>
    </div>
  );
}
