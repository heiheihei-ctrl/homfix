import { translate } from '@/i18n';
import { LocalizedFields, alternateFields } from '@/components/LocalizedFields';
import { useState, type ReactNode } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Image,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import PageContainer from '@/components/PageContainer';
import {
  useDeleteManagementRecord,
  useManagementRecords,
  skillChoices,
  useSkillDictionary,
  useSaveManagementRecord,
  useUploadCourseAsset,
} from '@/api/modules';
import ExamConfigModal from './ExamConfigModal';
import {
  asArray,
  courseChapterCount,
  courseQuestionCount,
  normalizeChapters,
  numberValue,
  readExam,
  readText,
  type CourseChapter,
  type CourseRecord,
} from './course-utils';

const { Text } = Typography;

const COURSE_TYPES = [
  { label: translate('必修'), value: 'required' },
  { label: translate('选修'), value: 'elective' },
];

const COURSE_STATUS = [
  { label: translate('进行中'), value: 'ONGOING' },
  { label: translate('已结课'), value: 'FINISHED' },
];

// 与《Homfix Technician Training Course Enhancement Plan》中的课程分类保持一致
const COURSE_CATEGORIES = [
  translate('水电维修'),
  translate('防水补漏'),
  translate('管道疏通'),
  translate('家电维修'),
  translate('家电清洗'),
  translate('墙面局改'),
  translate('家电安装'),
  translate('门窗家具'),
].map((value) => ({ label: value, value }));

interface ChapterFormValue extends CourseChapter {
  videoUrl?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

interface CourseFormValues {
  name: string;
  nameZhTw?: string;
  nameEn?: string;
  nameMs?: string;
  introZhTw?: string;
  introEn?: string;
  introMs?: string;
  code?: string;
  type: string;
  category?: string;
  skills?: string[];
  lecturer?: string;
  intro: string;
  cover?: string;
  status?: string;
  chapters: ChapterFormValue[];
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

interface AssetUploadProps {
  value?: string;
  onChange?: (value: string) => void;
  accept: string;
  hint: string;
  kind: 'image' | 'video' | 'attachment';
}

/** 课程封面 / 章节视频 / 配套附件上传：先传后端落盘，表单里只保存 /uploads/... 路径 */
function AssetUpload({ value, onChange, accept, hint, kind }: AssetUploadProps): JSX.Element {
  const { message } = App.useApp();
  const upload = useUploadCourseAsset();

  const handleUpload = async (file: File): Promise<void> => {
    if (file.size > 12 * 1024 * 1024) {
      message.error(translate('单个文件不能超过 12MB'));
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const result = await upload.mutateAsync({ dataUrl, fileName: file.name });
      onChange?.(result.url);
      message.success(translate('{0} 上传成功', [file.name]));
    } catch {
      // 请求拦截器已统一提示错误
    }
  };

  return (
    <Space direction="vertical" size={6} style={{ width: '100%' }}>
      <Space size={4} wrap>
        <Upload
          accept={accept}
          showUploadList={false}
          beforeUpload={(file) => {
            void handleUpload(file as unknown as File);
            return Upload.LIST_IGNORE;
          }}
        >
          <Button icon={<UploadOutlined />} loading={upload.isPending}>
            {translate('上传文件')}
          </Button>
        </Upload>
        {value ? (
          <Button type="link" size="small" danger onClick={() => onChange?.('')}>
            {translate('移除')}
          </Button>
        ) : null}
      </Space>
      {value ? (
        kind === 'image' ? (
          <Image
            src={value}
            width={132}
            height={74}
            style={{ objectFit: 'cover', borderRadius: 6 }}
          />
        ) : (
          <Typography.Link href={value} target="_blank" ellipsis style={{ maxWidth: 260 }}>
            {value.split('/').pop()}
          </Typography.Link>
        )
      ) : (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {hint}
        </Text>
      )}
    </Space>
  );
}

interface CourseEditModalProps {
  open: boolean;
  course: CourseRecord | null;
  onClose: () => void;
}

function CourseEditModal({ open, course, onClose }: CourseEditModalProps): JSX.Element {
  const { message } = App.useApp();
  const [form] = Form.useForm<CourseFormValues>();
  const saveMutation = useSaveManagementRecord('courses');
  const dictionary = useSkillDictionary();
  const skillOptions = skillChoices(dictionary.data?.items[0]?.skills, course?.skills);

  // 直接作为 Form 的初始值，避免在弹窗未挂载时 setFieldsValue 导致章节字段丢失
  const initialValues: CourseFormValues = course
    ? {
        name: readText(course.name),
        nameZhTw: readText(course.nameZhTw),
        nameEn: readText(course.nameEn),
        nameMs: readText(course.nameMs),
        introZhTw: readText(course.introZhTw),
        introEn: readText(course.introEn),
        introMs: readText(course.introMs),
        code: String(course.code ?? ''),
        type: String(course.type ?? 'elective'),
        category: String(course.category ?? ''),
        skills: skillChoices(course.skills).map(({ value }) => value),
        lecturer: String(course.lecturer ?? ''),
        intro: readText(course.intro),
        cover: String(course.cover ?? ''),
        status: String(course.status ?? 'ONGOING'),
        chapters: normalizeChapters(course.chapters).map((chapter, index) => ({
          ...chapter,
          titleEn: chapter.titleEn || readText(asArray(course.chapterEn)[index]),
          titleMs: chapter.titleMs || readText(asArray(course.chapterMs)[index]),
        })),
      }
    : {
        name: '',
        code: '',
        type: 'elective',
        lecturer: '',
        intro: '',
        cover: '',
        status: 'ONGOING',
        chapters: [{ name: '', content: '', videoUrl: '', attachmentUrl: '', attachmentName: '' }],
      };

  const handleSave = async (): Promise<void> => {
    const values = await form.validateFields();
    const chapters = values.chapters.map((chapter) => ({
      ...chapter,
      name: chapter.name.trim(),
      content: chapter.content?.trim() ?? '',
    }));
    const data: Record<string, unknown> = {
      name: values.name.trim(),
      nameZhTw: values.nameZhTw?.trim() ?? '',
      nameEn: values.nameEn?.trim() ?? '',
      nameMs: values.nameMs?.trim() ?? '',
      introZhTw: values.introZhTw?.trim() ?? '',
      introEn: values.introEn?.trim() ?? '',
      introMs: values.introMs?.trim() ?? '',
      code: values.code?.trim() || String(course?.code ?? '') || `C${Date.now().toString().slice(-6)}`,
      type: values.type,
      category: values.category?.trim() ?? '',
      skills: values.skills ?? [],
      lecturer: values.lecturer?.trim() ?? '',
      intro: values.intro.trim(),
      cover: values.cover ?? '',
      status: values.status ?? 'ONGOING',
      chapters,
      enrolled: numberValue(course?.enrolled, 0),
      completed: numberValue(course?.completed, 0),
    };
    if (course?.exam) data.exam = course.exam;
    await saveMutation.mutateAsync({ id: course?.id, data });
    message.success(course ? translate('课程已更新') : translate('课程已创建'));
    onClose();
  };

  return (
    <Modal
      title={course ? translate('编辑课程') : translate('新增课程')}
      width={880}
      open={open}
      onCancel={onClose}
      onOk={() => void handleSave()}
      okText={course ? translate('保存课程') : translate('创建课程')}
      confirmLoading={saveMutation.isPending}
      destroyOnHidden
      afterOpenChange={(visible) => {
        if (visible) form.setFieldsValue(initialValues);
      }}
    >
      <Form
        key={course?.id ?? 'create'}
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={initialValues}
      >
        <Row gutter={16}>
          <Col span={12}>
            <Form.Item
              name="name"
              label={translate('课程名称')}
              rules={[{ required: true, message: translate('请输入课程名称') }]}
            >
              <Input placeholder={translate('如 家庭电路故障排查与维修')} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="type" label={translate('课程类型')} rules={[{ required: true }]}>
              <Select options={COURSE_TYPES} />
            </Form.Item>
          </Col>
          <Col span={6}>
            <Form.Item name="code" label={translate('课程编号')}>
              <Input placeholder={translate('留空自动生成')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="category" label={translate('分类')}>
              <Select
                options={COURSE_CATEGORIES}
                placeholder={translate('请选择分类')}
                allowClear
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="lecturer" label={translate('讲师')}>
              <Input placeholder={translate('讲师姓名')} />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item name="status" label={translate('状态')}>
              <Select options={COURSE_STATUS} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="skills" label={translate('课程可获得技能')}>
          <Select mode="multiple" options={skillOptions} loading={dictionary.isLoading}
            placeholder={translate('从技能字典选择，完成课程并通过已配置的考试后授予')} />
        </Form.Item>

        <Form.Item name="intro" label={translate('课程简介')} rules={[{ required: true, whitespace: true }]}>
          <Input.TextArea rows={3} />
        </Form.Item>
        <LocalizedFields label={translate('课程名称')} fields={alternateFields('name')} />
        <LocalizedFields label={translate('课程简介')} fields={alternateFields('intro')} type="textarea" />

        <Form.Item
          name="cover"
          label={translate('封面图')}
          rules={course ? [] : [{ required: true, message: translate('请上传课程封面') }]}
          extra={translate('建议尺寸 800×450，支持 JPG / PNG / WEBP')}
        >
          <AssetUpload kind="image" accept="image/png,image/jpeg,image/webp" hint={translate('点击上传封面图')} />
        </Form.Item>

        <Typography.Title level={5} style={{ marginTop: 8 }}>
          {translate('课程章节')}
        </Typography.Title>
        <Form.List name="chapters">
          {(fields, { add, remove }) => (
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {fields.map((field, index) => {
                const { key, name, ...restField } = field;
                return (
                  <Card
                    key={key}
                    size="small"
                    title={translate('第 {0} 章', [index + 1])}
                    extra={
                      fields.length > 1 ? (
                        <Button
                          type="link"
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => remove(name)}
                        >
                          {translate('删除章节')}
                        </Button>
                      ) : null
                    }
                  >
                    <Form.Item
                      {...restField}
                      name={[name, 'name']}
                      label={translate('章节名称')}
                      rules={[{ required: true, message: translate('请输入章节名称') }]}
                    >
                      <Input placeholder={translate('如 家庭电路排障基础')} />
                    </Form.Item>
                    <Form.Item
                      {...restField}
                      name={[name, 'content']}
                      label={translate('章节内容')}
                      extra={translate('填写学习要点、操作步骤、安全要求与验收标准')}
                    >
                      <Input.TextArea
                        rows={3}
                        placeholder={translate('如 施工前核对订单与图纸、佩戴 PPE、按 CIDB 标准完成验收')}
                      />
                    </Form.Item>
                    <Row gutter={16}>
                      <Col span={12}>
                        <Form.Item {...restField} name={[name, 'videoUrl']} label={translate('章节视频')}>
                          <AssetUpload
                            kind="video"
                            accept="video/mp4,video/webm,video/quicktime"
                            hint={translate('支持 MP4 / WEBM / MOV，单个不超过 12MB')}
                          />
                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item
                          {...restField}
                          name={[name, 'attachmentUrl']}
                          label={translate('配套附件')}
                        >
                          <AssetUpload
                            kind="attachment"
                            accept=".pdf,.ppt,.pptx"
                            hint={translate('支持 PDF / PPT / PPTX 课件')}
                          />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Form.Item {...restField} name={[name, 'attachmentName']} hidden>
                      <Input />
                    </Form.Item>
                    <LocalizedFields label={translate('章节名称')} fields={alternateFields('title', [name])} />
                    <LocalizedFields label={translate('章节内容')} fields={alternateFields('content', [name])} type="textarea" />
                  </Card>
                );
              })}
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={() =>
                  add({
                    name: '',
                    content: '',
                    contentEn: '',
                    contentMs: '',
                    videoUrl: '',
                    attachmentUrl: '',
                    attachmentName: '',
                  })
                }
              >
                {translate('添加新章节')}
              </Button>
            </Space>
          )}
        </Form.List>
      </Form>
    </Modal>
  );
}

export default function CourseManagementPage(): JSX.Element {
  const { message } = App.useApp();
  const query = useManagementRecords('courses');
  const deleteMutation = useDeleteManagementRecord('courses');
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [examCourse, setExamCourse] = useState<CourseRecord | null>(null);

  const courses = (query.data?.items ?? []) as CourseRecord[];
  const requiredCount = courses.filter((course) => String(course.type) !== 'elective').length;
  const electiveCount = courses.filter((course) => String(course.type) === 'elective').length;
  const examCount = courses.filter((course) => courseQuestionCount(course) > 0).length;

  const openCreate = (): void => {
    setEditing(null);
    setEditOpen(true);
  };

  const openEdit = (course: CourseRecord): void => {
    setEditing(course);
    setEditOpen(true);
  };

  const handleDelete = async (course: CourseRecord): Promise<void> => {
    await deleteMutation.mutateAsync(course.id);
    message.success(translate('课程已删除'));
  };

  const columns: TableColumnsType<CourseRecord> = [
    {
      title: translate('封面'),
      dataIndex: 'cover',
      width: 110,
      render: (value: unknown) =>
        value ? (
          <Image src={String(value)} width={76} height={44} style={{ objectFit: 'cover', borderRadius: 4 }} />
        ) : (
          <Tag bordered={false}>{translate('未上传')}</Tag>
        ),
    },
    {
      title: translate('课程名称'),
      dataIndex: 'name',
      width: 260,
      render: (value: unknown, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{readText(value)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {String(record.code ?? record.id)}
          </Text>
        </Space>
      ),
    },
    {
      title: translate('类型'),
      dataIndex: 'type',
      width: 90,
      render: (value: unknown) =>
        String(value) === 'elective' ? (
          <Tag bordered={false}>{translate('选修')}</Tag>
        ) : (
          <Tag bordered={false} color="blue">
            {translate('必修')}
          </Tag>
        ),
    },
    { title: translate('分类'), dataIndex: 'category', width: 100 },
    {
      title: translate('章节'),
      key: 'chapters',
      width: 80,
      align: 'right',
      render: (_, record) => translate('{0} 节', [courseChapterCount(record)]),
    },
    {
      title: translate('报名 / 完成'),
      key: 'progress',
      width: 120,
      align: 'right',
      render: (_, record) =>
        `${numberValue(record.enrolled)} / ${numberValue(record.completed)}`,
    },
    {
      title: translate('考试'),
      key: 'exam',
      width: 150,
      render: (_, record) => {
        const exam = readExam(record.exam);
        return exam.questions.length ? (
          <Space size={4} wrap>
            <Tag bordered={false} color="purple">
              {exam.questions.length} {translate('题')}
            </Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {translate('及格')} {exam.passScore}%
            </Text>
          </Space>
        ) : (
          <Tag bordered={false} color="warning">
            {translate('未配置')}
          </Tag>
        );
      },
    },
    {
      title: translate('状态'),
      dataIndex: 'status',
      width: 100,
      render: (value: unknown) =>
        String(value) === 'FINISHED' ? (
          <Tag color="success">{translate('已结课')}</Tag>
        ) : (
          <Tag color="processing">{translate('进行中')}</Tag>
        ),
    },
    {
      title: translate('操作'),
      key: 'action',
      width: 220,
      fixed: 'right',
      render: (_, record) => (
        <Space size={2}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEdit(record)}
          >
            {translate('编辑')}
          </Button>
          <Button type="link" size="small" onClick={() => setExamCourse(record)}>
            {translate('考试配置')}
          </Button>
          <Popconfirm title={translate('删除该课程？')} onConfirm={() => void handleDelete(record)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              {translate('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <PageContainer
      title={translate('辅导课程')}
      parents={[translate('就业辅导')]}
      description={translate('技师端「就业辅导」展示的课程、章节、视频与配套附件（数据来自数据库）')}
      extra={
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          {translate('新增课程')}
        </Button>
      }
    >
      <Row gutter={16}>
          <Col span={6}>
            <Card variant="borderless">
              <Statistic title={translate('课程总数')} value={courses.length} suffix={translate('门')} />
            </Card>
          </Col>
          <Col span={6}>
            <Card variant="borderless">
              <Statistic title={translate('必修课程')} value={requiredCount} suffix={translate('门')} />
            </Card>
          </Col>
          <Col span={6}>
            <Card variant="borderless">
              <Statistic title={translate('选修课程')} value={electiveCount} suffix={translate('门')} />
            </Card>
          </Col>
          <Col span={6}>
            <Card variant="borderless">
              <Statistic title={translate('已配置考试')} value={examCount} suffix={translate('门')} />
            </Card>
          </Col>
        </Row>

      <Card variant="borderless">
        <Table<CourseRecord>
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={courses}
          loading={query.isFetching}
          scroll={{ x: 1100 }}
          pagination={{ pageSize: 10, showTotal: (total) => translate('共 {0} 门课程', [total]) }}
        />
      </Card>

      {editOpen && (
        <CourseEditModal open={editOpen} course={editing} onClose={() => setEditOpen(false)} />
      )}

      <ExamConfigModal
        open={!!examCourse}
        course={examCourse}
        onClose={() => setExamCourse(null)}
      />
    </PageContainer>
  );
}

/** 保留给未来复用：统一渲染章节附件入口 */
export function ChapterAttachment({ chapter }: { chapter: CourseChapter }): ReactNode {
  if (!chapter.attachmentUrl) return <Text type="secondary">{translate('未上传')}</Text>;
  return (
    <Typography.Link href={chapter.attachmentUrl} target="_blank">
      {chapter.attachmentName || chapter.attachmentUrl.split('/').pop()}
    </Typography.Link>
  );
}
