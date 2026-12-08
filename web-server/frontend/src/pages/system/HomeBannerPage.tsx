import { translate } from '@/i18n';
import { useEffect, useState } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  Input,
  Row,
  Space,
  Typography,
  Upload,
} from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import {
  useAppContent,
  useSaveAppContent,
  type HomeBannerConfig,
} from '@/api/modules';

const { Text, Paragraph } = Typography;

const BANNER_KEY = 'home_banner';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const COMPRESS_MAX_WIDTH = 1242;

/** 把上传的图片压到适合移动端横幅的尺寸，避免超大 base64 撑爆首页接口 */
async function compressImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new window.Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('decode failed'));
    element.src = dataUrl;
  });
  const scale = Math.min(
    1,
    COMPRESS_MAX_WIDTH / (image.naturalWidth || COMPRESS_MAX_WIDTH),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((image.naturalWidth || COMPRESS_MAX_WIDTH) * scale);
  canvas.height = Math.round((image.naturalHeight || 0) * scale);
  const context = canvas.getContext('2d');
  if (!context) return dataUrl;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.86);
}

export default function HomeBannerPage(): JSX.Element {
  const { message } = App.useApp();
  const contentQuery = useAppContent<HomeBannerConfig>(BANNER_KEY);
  const saveContent = useSaveAppContent<HomeBannerConfig>(BANNER_KEY);
  const [imageUrl, setImageUrl] = useState('');

  useEffect(() => {
    setImageUrl(contentQuery.data?.value?.imageUrl ?? '');
  }, [contentQuery.data]);

  const pickImage = (file: File) => {
    if (!file.type.startsWith('image/')) {
      message.error(translate('请选择图片文件'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      message.error(translate('图片不能超过 8MB'));
      return Upload.LIST_IGNORE;
    }
    void compressImage(file)
      .then((url) => setImageUrl(url))
      .catch(() => message.error(translate('图片读取失败，请换一张试试')));
    return Upload.LIST_IGNORE;
  };

  const submit = async () => {
    await saveContent.mutateAsync({ imageUrl: imageUrl.trim() });
    message.success(translate('首页 Banner 已保存'));
  };

  return (
    <PageContainer
      title={translate('首页运营')}
      parents={[translate('运营')]}
      description={translate('维护 App 首页顶部横幅；金刚区、主题版块与热销商品卡由分类管理和服务管理自动生成')}
      extra={
        <Space>
          <Button
            onClick={() => {
              setImageUrl('');
              message.info(translate('已清空，保存后生效'));
            }}
          >
            {translate('清空')}
          </Button>
          <Button
            type="primary"
            loading={saveContent.isPending}
            onClick={() => void submit()}
          >
            {translate('保存')}
          </Button>
        </Space>
      }
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}>
          <Card
            variant="borderless"
            title={translate('横幅图片')}
            loading={contentQuery.isLoading}
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Upload.Dragger
                accept="image/*"
                maxCount={1}
                showUploadList={false}
                beforeUpload={pickImage}
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">
                  {translate('点击或拖拽图片到此处上传（不超过 8MB，自动压缩）')}
                </p>
                <p className="ant-upload-hint">
                  {translate('建议比例 2:1（如 1200×600），文案已画在图上时直接上传整图即可')}
                </p>
              </Upload.Dragger>
              <Input
                value={imageUrl}
                onChange={(event) => setImageUrl(event.target.value)}
                placeholder={translate('或直接填写图片地址 https://...')}
                allowClear
              />
            </Space>
          </Card>
        </Col>

        <Col xs={24} xl={10}>
          <Card variant="borderless" title={translate('预览')}>
            <div
              style={{
                aspectRatio: '2 / 1',
                borderRadius: 18,
                overflow: 'hidden',
                background: 'linear-gradient(135deg, #4CAF50 0%, #2E7D32 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 13,
              }}
            >
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={translate('首页横幅预览')}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <span>{translate('未上传，App 将显示内置插画')}</span>
              )}
            </div>
            <Paragraph
              type="secondary"
              style={{ marginTop: 12, marginBottom: 0, fontSize: 12 }}
            >
              <Text strong>{translate('提示：')}</Text>
              {translate('横幅是一整张图，请把文案一起设计在图中；保存后客户端下拉刷新即可看到。')}
            </Paragraph>
            <Paragraph
              type="secondary"
              style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}
            >
              <Text strong>{translate('首页版块：')}</Text>
              {translate('金刚区第一排来自「分类管理」勾选的大图标分类；下方小图标、暖冬专区、门窗修换和热销商品卡来自「服务管理」的首页快捷入口\r\n              / 展示板块设置。')}
            </Paragraph>
          </Card>
        </Col>
      </Row>
    </PageContainer>
  );
}
