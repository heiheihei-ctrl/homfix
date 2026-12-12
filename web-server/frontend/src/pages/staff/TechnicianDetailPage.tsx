import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Avatar, Button, Card, Col, Descriptions, Empty, Image, List, Modal,
  Progress, Rate, Row, Space, Spin, Statistic, Table, Tabs, Tag, Typography,
} from 'antd';
import dayjs from 'dayjs';

import { type Order, type TechnicianDetail, useTechnicianDetail } from '@/api/modules';
import { request } from '@/api/request';
import PageContainer from '@/components/PageContainer';
import { ORDER_STATUS, TECHNICIAN_STATUS, WORKER_ROLE, workerIdentities } from '@/constants/enums';
import { translate } from '@/i18n';
import OrderDetailDrawer from '@/pages/orders/OrderDetailDrawer';
import { readText } from '@/pages/training/course-utils';

import { TechnicianCreditPanel } from './TechnicianCreditPanel';
const { Text, Title } = Typography;
const CREDENTIAL_PHOTO_ROUTE =
  /^\/api\/technicians\/\d+\/credential-photo\/(?:record|realName|insurance|certs)\/[\w-]+\/\d+$/;
const pagination = { pageSize: 8, hideOnSinglePage: true };
const date = (value?: string | null) => value && dayjs(value).isValid()
  ? dayjs(value).format('D MMM YYYY, h:mm A') : '—';

function credentialStatus(status: string, expiry?: string, approvedLabel = '已认证') {
  if (status === 'APPROVED') {
    const expiration = dayjs(expiry);
    if (expiry && expiration.isValid()) {
      const days = expiration.startOf('day').diff(dayjs().startOf('day'), 'day');
      if (days < 0) return <Tag color="red">{translate('已过期')}</Tag>;
      if (days <= 60) return <Tag color="gold">{translate('即将过期')}</Tag>;
    }
    return <Tag color="green">{translate(approvedLabel)}</Tag>;
  }
  if (status === 'REJECTED') return <Tag color="red">{translate('已驳回')}</Tag>;
  return <Tag color="gold">{translate('待审核')}</Tag>;
}

function requiredCoursesState(courses: TechnicianDetail['courses']) {
  const required = courses.filter((course) => course.type === 'required');
  return { configured: required.length > 0, complete: required.every((course) => course.completed && course.examPassed) };
}

function Overview({ detail }: { detail: TechnicianDetail }) {
  const { profile, identity, overview } = detail;
  const training = requiredCoursesState(detail.courses);
  const trainingKnown = detail.accountLinked && training.configured;
  return (
    <Card>
      <Row align="middle" justify="space-between" gutter={[24, 20]}>
        <Col flex="auto">
          <Space size={18} align="center" wrap>
            <Avatar size={64} style={{ background: '#edf5ff', color: '#1677ff', fontWeight: 700 }}>
              {Array.from(profile.name.trim())[0] ?? '—'}
            </Avatar>
            <Space direction="vertical" size={6}>
              <Space wrap size={8}>
                <Title level={4} style={{ margin: 0 }}>{profile.name}</Title>
                {identity ? credentialStatus(identity.status, undefined, '实名已认证')
                  : <Tag>{translate('未认证')}</Tag>}
                {trainingKnown ? (
                  <Tag color={training.complete ? 'green' : 'gold'}>
                    {translate(training.complete ? '必修课已通过' : '必修课未完成')}
                  </Tag>
                ) : null}
              </Space>
              <Space wrap split={<Text type="secondary">|</Text>}>
                <Text type="secondary">{translate('手机号')} {profile.phone}</Text>
                <Text type="secondary">{translate('工种')} {profile.skills.join('、') || workerIdentities(profile.role).map((role) => WORKER_ROLE[role].label).join(' / ')}</Text>
                <Text type="secondary">{translate('合作中心')} {overview.centerName || '—'}</Text>
              </Space>
            </Space>
          </Space>
        </Col>
        <Col>
          <Space size={28} wrap>
            <Statistic title={translate('综合评分')} value={profile.rating} precision={1} />
            <Statistic title={translate('累计接单')} value={profile.orderCount} />
            <Statistic title={translate('完工率')} value={overview.completionRate ?? '—'} suffix={overview.completionRate === null ? undefined : '%'} />
            <Statistic title={translate(overview.creditGrade ? '信用等级' : '信用分')} value={overview.creditGrade || (overview.creditScore ?? '—')} />
          </Space>
        </Col>
      </Row>
    </Card>
  );
}

function safeImageSource(value: string): string | undefined {
  return /^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(value) ||
    /^\/uploads\//.test(value) || /^https:\/\//i.test(value) ||
    CREDENTIAL_PHOTO_ROUTE.test(value) ? value : undefined;
}

function PhotoTile({ photo, label }: { photo?: string; label: string }) {
  const reference = photo && CREDENTIAL_PHOTO_ROUTE.test(photo) ? photo : undefined;
  const image = useQuery({
    queryKey: ['technician-credential-photo', reference],
    enabled: Boolean(reference),
    retry: false,
    gcTime: 0,
    queryFn: ({ signal }) =>
      request<Blob>({
        url: reference?.slice('/api'.length),
        responseType: 'blob',
        timeout: 60_000,
        signal,
      }),
  });
  const [objectUrl, setObjectUrl] = useState<{ blob: Blob; url: string }>();
  useEffect(() => {
    if (!image.data) return;
    const url = URL.createObjectURL(image.data);
    setObjectUrl({ blob: image.data, url });
    return () => URL.revokeObjectURL(url);
  }, [image.data]);

  const source = reference
    ? objectUrl?.blob === image.data ? objectUrl?.url : undefined
    : photo && safeImageSource(photo);
  return (
    <div style={{
      minHeight: 115, padding: 8, border: '1px dashed #e2e6ed', borderRadius: 8,
      background: '#f6f8fa', display: 'grid', placeItems: 'center',
    }}>
      {source ? <Image src={source} alt={label} height={96} style={{ objectFit: 'contain' }} />
        : image.isFetching ? <Spin size="small" />
        : image.isError ? <Button onClick={() => void image.refetch()}>{translate('重试')}</Button>
        : <Text type="secondary">{label} · {translate('暂无照片')}</Text>}
    </div>
  );
}

function Credentials({ detail }: { detail: TechnicianDetail }) {
  const { profile, identity, insurance, overview, certificates } = detail;
  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Row gutter={[20, 20]}>
        <Col xs={24} xl={12}>
          <Card title={translate('基本信息')} style={{ height: '100%' }}>
            <Descriptions size="middle" column={1}>
              <Descriptions.Item label={translate('真实姓名')}>{identity?.name || '—'}</Descriptions.Item>
              <Descriptions.Item label={translate('证件号码')}>{identity?.maskedId || '—'}</Descriptions.Item>
              <Descriptions.Item label={translate('紧急联系人')}>{overview.emergencyContact || '—'}</Descriptions.Item>
              <Descriptions.Item label={translate('注册时间')}>{date(overview.registeredAt ?? profile.joinedAt)}</Descriptions.Item>
              <Descriptions.Item label={translate('城市')}>{profile.city}</Descriptions.Item>
              <Descriptions.Item label={translate('类型')}>{workerIdentities(profile.role).map((role) => WORKER_ROLE[role].label).join(' / ')}</Descriptions.Item>
              <Descriptions.Item label={translate('状态')}>{TECHNICIAN_STATUS[profile.status].label}</Descriptions.Item>
            </Descriptions>
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title={translate('实名与保险凭证')}>
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <Space wrap>
                {translate(identity?.idType === 'passport' ? '护照' : '身份证照片')}
                {identity ? credentialStatus(identity.status) : null}
                {identity?.rejectReason ? <Text type="danger">{identity.rejectReason}</Text> : null}
              </Space>
              <Image.PreviewGroup>
                <Row gutter={[12, 12]}>
                  {identity?.idType === 'passport' ? (
                    <Col span={24}><PhotoTile photo={identity.photos[0]} label={translate('护照')} /></Col>
                  ) : (
                    <>
                      <Col xs={24} sm={12}><PhotoTile photo={identity?.photos[0]} label={translate('身份证人像面')} /></Col>
                      <Col xs={24} sm={12}><PhotoTile photo={identity?.photos[1]} label={translate('身份证国徽面')} /></Col>
                    </>
                  )}
                </Row>
              </Image.PreviewGroup>
              <Space wrap>
                {translate('个人意外保险')}
                {insurance ? credentialStatus(insurance.status, insurance.validUntil, insurance.validUntil ? '有效期内' : '已认证') : null}
                {insurance?.provider}
                {insurance?.validUntil && translate('有效期至 {0}', [insurance.validUntil])}
              </Space>
              <Image.PreviewGroup>
                <Row gutter={[12, 12]}>
                  {(insurance?.photos.length ? insurance.photos : [undefined]).map((photo, index) => (
                    <Col key={index} xs={24} sm={insurance && insurance.photos.length > 1 ? 12 : 24}>
                      <PhotoTile photo={photo} label={translate('保险凭证')} />
                    </Col>
                  ))}
                </Row>
              </Image.PreviewGroup>
            </Space>
          </Card>
        </Col>
      </Row>
      <Card title={translate('证书认证信息（CIDB 等）')}>
        <Table
          rowKey="id" size="middle" dataSource={certificates} pagination={pagination} scroll={{ x: 600 }}
          columns={[
            { title: translate('证书名称'), render: (_, cert) => readText(cert.name) || '—' },
            { title: translate('证书编号'), dataIndex: 'number' },
            { title: translate('有效期至'), render: (_, cert) => cert.validUntil || '—' },
            {
              title: translate('状态'),
              render: (_, cert) => (
                <Space wrap>
                  {credentialStatus(cert.status, cert.validUntil)}
                  {cert.rejectReason ? <Text type="secondary">{cert.rejectReason}</Text> : null}
                </Space>
              ),
            },
            { title: translate('附件'), render: (_, cert) => <CertificatePhotos photos={cert.photos} /> },
          ]}
        />
      </Card>
    </Space>
  );
}

function CertificatePhotos({ photos }: { photos: string[] }) {
  const images = Array.from(new Set(photos.map(safeImageSource).filter((photo): photo is string => Boolean(photo))));
  const [open, setOpen] = useState(false);
  if (!images.length) return <Text type="secondary">—</Text>;
  return (
    <>
      <Button type="link" size="small" onClick={() => setOpen(true)}>{translate('查看图片')}</Button>
      <Modal
        title={translate('查看图片')}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
      >
        {open ? (
          <Image.PreviewGroup>
            <Space direction="vertical" style={{ width: '100%' }}>
              {images.map((photo) => (
                <PhotoTile key={photo} photo={photo} label={translate('附件')} />
              ))}
            </Space>
          </Image.PreviewGroup>
        ) : null}
      </Modal>
    </>
  );
}

function CourseProgress({ courses, accountLinked }: Pick<TechnicianDetail, 'courses' | 'accountLinked'>) {
  if (!accountLinked) return <Alert type="info" message={translate('该人员尚未绑定技师端账号')} />;
  return (
    <Table
      rowKey="id"
      size="small"
      dataSource={courses}
      pagination={pagination}
      scroll={{ x: 670 }}
      columns={[
        { title: translate('课程名称'), render: (_, course) => (
          <Space direction="vertical" size={2}>
            {readText(course.name) || course.id}
            <Tag>{translate(course.type === 'required' ? '必修' : '选修')}</Tag>
          </Space>
        ) },
        { title: translate('学习进度'), width: 155, render: (_, course) => (
          <div>
            <Progress percent={course.progress} size="small" />
            {course.watchedCount} / {course.chapterCount} {translate('章节')} · {translate(course.completed ? '已完成' : '未完成')}
          </div>
        ) },
        { title: translate('理论考试'), width: 130, render: (_, course) => (
          <Tag color={course.examPassed ? 'green' : undefined}>
            {translate(course.examPassed ? '已通过' : '暂无通过记录')}
          </Tag>
        ) },
        { title: translate('实操考核'), width: 155, render: (_, course) => {
          const status = course.practicalStatus;
          return (
            <Space direction="vertical" size={2}>
              <Tag color={status === 'passed' ? 'green' : status === 'failed' ? 'red' : undefined}>
                {translate(status === 'passed' ? '已通过' : status === 'failed' ? '未通过' : status === 'pending' ? '待处理' : '未申请')}
              </Tag>
              {course.practicalAt ? date(course.practicalAt) : null}
              {course.certificateNumber || null}
            </Space>
          );
        } },
      ]}
    />
  );
}

function Training({ detail }: { detail: TechnicianDetail }) {
  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <Card title={translate('就业辅导学习情况')}>
        {!detail.accountLinked ? <Alert type="info" message={translate('该人员尚未绑定技师端账号')} /> : (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            {(['required', 'elective'] as const).map((type) => {
              const courses = detail.courses.filter((course) => course.type === type);
              const passed = courses.filter((course) => course.completed && course.examPassed).length;
              const complete = courses.length > 0 && passed === courses.length;
              return (
                <div key={type}>
                  <Row justify="space-between">
                    <Text>{translate(type === 'required' ? '必修课进度' : '选修课进度')}</Text>
                    <Text type={complete ? 'success' : 'secondary'}>{passed} / {courses.length} {translate('门')}</Text>
                  </Row>
                  <Progress percent={courses.length ? Math.round(passed * 100 / courses.length) : 0}
                    showInfo={false} strokeColor={complete ? '#10b981' : '#f59e0b'} />
                </div>
              );
            })}
          </Space>
        )}
      </Card>
      <Row gutter={[20, 20]}>
        <Col xs={24} lg={12}>
          <Card title={translate('最近考试记录')} style={{ height: '100%' }}>
            <List
              dataSource={detail.exams}
              locale={{ emptyText: translate('暂无考试记录') }}
              renderItem={(exam) => (
                <List.Item>
                  <Space wrap>
                    <Text>{readText(exam.name) || exam.courseId}</Text>
                    <Text strong>{exam.score}{translate('分')}</Text>
                    <Tag color={exam.passed ? 'green' : 'red'}>{translate(exam.passed ? '通过' : '未通过')}</Tag>
                    <Text type="secondary">{date(exam.takenAt)}</Text>
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title={translate('已获技能标签')} style={{ height: '100%' }}>
            <Space wrap>
              {detail.profile.skills.map((skill) => <Tag color="green" key={skill}>{translate(skill)}</Tag>)}
              {!detail.profile.skills.length ? <Text type="secondary">—</Text> : null}
            </Space>
          </Card>
        </Col>
      </Row>
      {detail.accountLinked ? (
        <Card title={translate('课程明细')}><CourseProgress courses={detail.courses} accountLinked /></Card>
      ) : null}
    </Space>
  );
}

function OrderHistory({ detail }: { detail: TechnicianDetail }) {
  const [orderId, setOrderId] = useState<number>();
  const selected = useQuery({
    queryKey: ['orders', 'detail', orderId], enabled: orderId !== undefined,
    refetchInterval: false,
    queryFn: ({ signal }) => request<Order>({ url: '/orders/' + orderId, signal }),
  });
  const reviews = new Map(detail.reviews.map((review) => [review.orderNo, review]));
  if (!detail.orders.length) return <Card><Empty description={translate('暂无接单记录')} /></Card>;
  return (
    <>
      <List
        dataSource={detail.orders}
        split={false}
        pagination={pagination}
        renderItem={(order) => {
          const review = reviews.get(order.orderNo);
          const status = ORDER_STATUS[order.status];
          return (
            <List.Item key={order.id} style={{ padding: '0 0 14px' }}>
              <Card style={{ width: '100%' }}>
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Row justify="space-between" align="middle" gutter={[8, 8]}>
                    <Space wrap>
                      <Text strong>{order.serviceName}</Text>
                      <Tag color={order.serviceType === 'renovation' ? 'blue' : undefined}>
                        {translate(order.serviceType === 'renovation' ? '局改' : '维修')}
                      </Tag>
                      <Tag color={status.color}>{status.label}</Tag>
                    </Space>
                    <Text type="secondary">{date(order.createdAt)}</Text>
                  </Row>
                  <Space wrap size={16}>
                    <Text type="secondary">{translate('订单号')} {order.orderNo}</Text>
                    <Text type="secondary">{translate('客户')} {order.customerName || '—'}</Text>
                    <Text type="secondary">{translate('派发中心')} {order.centerName || '—'}</Text>
                  </Space>
                  <Card size="small" styles={{ body: { background: '#f8fafc', borderRadius: 8 } }}>
                    <Row justify="space-between" align="middle" gutter={[12, 8]}>
                      <Col flex="auto">
                        {review ? (
                          <Space direction="vertical" size={2}>
                            <Text strong>{translate('客户评价')}</Text>
                            <Text>{review.comment || '—'}</Text>
                            <Text type="secondary">{date(review.reviewedAt)}</Text>
                          </Space>
                        ) : (
                          <Space wrap>
                            <Text strong>{translate(order.status === 'COMPLETED' ? '暂无评价' : '当前进度')}</Text>
                            {order.progressNote && order.status !== 'COMPLETED' ? <Text>{order.progressNote}</Text> : null}
                            {!order.progressNote && order.status !== 'COMPLETED' ? <Text>{status.label}</Text> : null}
                          </Space>
                        )}
                      </Col>
                      <Col>
                        <Space wrap>
                          {review ? <Rate disabled allowHalf value={review.rating} /> : null}
                          <Button loading={orderId === order.id && selected.isFetching}
                            onClick={() => {
                              if (orderId === order.id && selected.isError) void selected.refetch();
                              else setOrderId(order.id);
                            }}>{translate('查看详情')}</Button>
                        </Space>
                      </Col>
                    </Row>
                  </Card>
                </Space>
              </Card>
            </List.Item>
          );
        }}
      />
      <OrderDetailDrawer order={selected.data ?? null} onClose={() => setOrderId(undefined)} />
    </>
  );
}

export default function TechnicianDetailPage(): JSX.Element {
  const { id } = useParams();
  const navigate = useNavigate();
  const technicianId = Number(id);
  const valid = Number.isSafeInteger(technicianId) && technicianId > 0;
  const query = useTechnicianDetail(valid ? technicianId : undefined);
  const detail = query.data;

  return (
    <PageContainer
      title={translate('技师详情')}
      parents={[translate('人员管理')]}
      extra={<Button onClick={() => navigate('/admin/personnel')}>{translate('返回列表')}</Button>}
    >
      {!valid || query.isError ? (
        <Alert type="error" message={translate('加载失败')}
          description={valid ? query.error?.message : translate('人员编号无效')}
          action={valid
          ? <Button size="small" onClick={() => void query.refetch()}>{translate('重试')}</Button>
          : undefined} />
      ) : !detail ? <Spin /> : (
        <>
          <Overview detail={detail} />
          <Tabs
            tabBarStyle={{ background: '#fff', paddingInline: 24, borderRadius: '8px 8px 0 0', marginBottom: 20 }}
            items={[
              { key: 'credentials', label: translate('基本信息与资质'), children: <Credentials detail={detail} /> },
              { key: 'training', label: translate('辅导与技能'), children: <Training detail={detail} /> },
              { key: 'orders', label: translate('接单与评价'), children: <OrderHistory detail={detail} /> },
              { key: 'credit', label: translate('信用分记录'), children: (
                <TechnicianCreditPanel id={detail.profile.id} linked={detail.accountLinked}
                  orderCount={detail.profile.orderCount} />
              ) },
            ]}
          />
        </>
      )}
    </PageContainer>
  );
}
