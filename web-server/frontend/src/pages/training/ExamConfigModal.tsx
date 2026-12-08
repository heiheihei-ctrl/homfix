import { translate } from '@/i18n';
import { LocalizedFields, translatedFields } from '@/components/LocalizedFields';
import { useEffect, useState, type ReactNode } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Upload,
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { useSaveManagementRecord } from '@/api/modules';
import {
  asArray,
  numberValue,
  questionTotal,
  readExam,
  type CourseQuestion,
  type CourseRecord,
} from './course-utils';

interface Props {
  course: CourseRecord | null;
  open: boolean;
  onClose: () => void;
}

interface QuestionFormValues {
  localizedContent?: CourseQuestion['localizedContent'];
  id: string;
  prompt: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  answerIndex: number;
  score: number;
}

const ANSWER_LABELS = ['A', 'B', 'C', 'D'];

function emptyQuestion(index: number): CourseQuestion {
  return {
    id: `Q${index + 1}`,
    prompt: '',
    options: ['', '', '', ''],
    answerIndex: 0,
    score: 10,
  };
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((item) => item.trim())) rows.push(row);
  return rows;
}

export default function ExamConfigModal({ course, open, onClose }: Props): JSX.Element {
  const { message } = App.useApp();
  const saveMutation = useSaveManagementRecord('courses');
  const [passScore, setPassScore] = useState(80);
  const [questions, setQuestions] = useState<CourseQuestion[]>([]);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [questionForm] = Form.useForm<QuestionFormValues>();

  useEffect(() => {
    if (!open || !course) return;
    const exam = readExam(course.exam);
    setPassScore(exam.passScore);
    setQuestions(exam.questions);
    setQuestionOpen(false);
    setEditingIndex(null);
  }, [open, course]);

  const openCreateQuestion = (): void => {
    const draft = emptyQuestion(questions.length);
    const used = new Set(questions.map((question) => question.id));
    let suffix = 1;
    while (used.has(draft.id)) {
      draft.id = `Q${questions.length + suffix}`;
      suffix += 1;
    }
    setEditingIndex(null);
    questionForm.setFieldsValue({
      id: draft.id,
      localizedContent: {},
      prompt: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      answerIndex: 0,
      score: 10,
    });
    setQuestionOpen(true);
  };

  const openEditQuestion = (question: CourseQuestion, index: number): void => {
    setEditingIndex(index);
    questionForm.setFieldsValue({
      id: question.id,
      prompt: question.prompt,
      localizedContent: question.localizedContent ?? {},
      optionA: question.options[0] ?? '',
      optionB: question.options[1] ?? '',
      optionC: question.options[2] ?? '',
      optionD: question.options[3] ?? '',
      answerIndex: question.answerIndex,
      score: question.score,
    });
    setQuestionOpen(true);
  };

  const submitQuestion = async (): Promise<void> => {
    const values = await questionForm.validateFields();
    const options = [values.optionA, values.optionB, values.optionC, values.optionD].map(
      (option) => option?.trim() ?? '',
    );
    const next: CourseQuestion = {
      id: values.id.trim(),
      prompt: values.prompt.trim(),
      localizedContent: values.localizedContent,
      options,
      answerIndex: Math.min(values.answerIndex, options.length - 1),
      score: numberValue(values.score, 10) || 10,
    };
    setQuestions((current) =>
      editingIndex === null
        ? [...current, next]
        : current.map((question, index) => (index === editingIndex ? next : question)),
    );
    setQuestionOpen(false);
    setEditingIndex(null);
  };

  const removeQuestion = (index: number): void => {
    setQuestions((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const downloadTemplate = (): void => {
    const rows = [
      [translate('题目ID'), translate('题干'), translate('选项A'), translate('选项B'), translate('选项C'), translate('选项D'), translate('正确答案'), translate('分值')],
      [
        'Q1',
        translate('示例：进入客户家门前应先做什么？'),
        translate('核对订单与身份信息'),
        translate('直接开始施工'),
        translate('先收取现金'),
        translate('联系客服改期'),
        'A',
        '10',
      ],
    ];
    const csv = `\uFEFF${rows
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
      .join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = translate('课程考试题库导入模板.csv');
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async (file: File): Promise<string> => {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const rows = parseCsv(text);
    if (!rows.length) {
      message.warning(translate('导入文件为空'));
      return Upload.LIST_IGNORE;
    }
    const start = /题目\s*ID/i.test(rows[0][0] ?? '') ? 1 : 0;
    const used = new Set(questions.map((question) => question.id));
    const imported: CourseQuestion[] = [];
    rows.slice(start).forEach((cells, rowIndex) => {
      if (!cells.some((cell) => cell.trim())) return;
      const prompt = (cells[1] ?? '').trim();
      if (!prompt) return;
      const options = [2, 3, 4, 5].map((index) => (cells[index] ?? '').trim());
      if (!options.some(Boolean)) return;
      const baseId = (cells[0] ?? '').trim() || `Q${questions.length + rowIndex + 1}`;
      let id = baseId;
      let suffix = 1;
      while (used.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      used.add(id);
      const answer = (cells[6] ?? 'A').trim().toUpperCase();
      const answerIndex = ANSWER_LABELS.indexOf(answer);
      imported.push({
        id,
        prompt,
        options,
        answerIndex: answerIndex >= 0 ? Math.min(answerIndex, options.length - 1) : 0,
        score: numberValue(cells[7], 10) || 10,
      });
    });
    if (!imported.length) {
      message.warning(translate('没有解析到有效题目，请检查模板列顺序'));
      return Upload.LIST_IGNORE;
    }
    setQuestions((current) => [...current, ...imported]);
    message.success(translate('已导入 {0} 道题目', [imported.length]));
    return Upload.LIST_IGNORE;
  };

  const handleSave = async (): Promise<void> => {
    if (!course) return;
    if (!asArray(course.chapters).length) {
      message.error(translate('该课程还没有章节，请先编辑课程添加章节'));
      return;
    }
    if (!questions.length) {
      message.warning(translate('请至少添加一道考试题目'));
      return;
    }
    await saveMutation.mutateAsync({
      id: course.id,
      data: {
        name: course.name,
        chapters: course.chapters,
        exam: { passScore, questions: questions.map(({ localizedContent, ...question }) => {
          const localized = (base: string, field: string) => ({
            zh: base,
            ...Object.fromEntries(['zh-TW', 'en', 'ms'].flatMap((locale) => {
              const value = localizedContent?.[field]?.[locale]?.trim();
              return value ? [[locale, value]] : [];
            })),
          });
          return {
            ...question,
            prompt: localized(question.prompt, 'prompt'),
            options: question.options.map((option, index) => localized(option, 'option' + 'ABCD'[index])),
          };
        }) },
      },
    });
    message.success(translate('考试配置已保存'));
    onClose();
  };

  const columns: TableColumnsType<CourseQuestion> = [
    { title: translate('题目ID'), dataIndex: 'id', width: 100 },
    {
      title: translate('题干'),
      dataIndex: 'prompt',
      ellipsis: true,
      render: (value: string) => value || <Tag color="warning">{translate('未填写')}</Tag>,
    },
    {
      title: translate('正确答案'),
      key: 'answer',
      width: 220,
      render: (_, record) => {
        const option = record.options[record.answerIndex] ?? '';
        return (
          <Tag color="success" bordered={false}>
            {ANSWER_LABELS[record.answerIndex] ?? 'A'}
            {option ? ` · ${option}` : ''}
          </Tag>
        );
      },
    },
    { title: translate('分值'), dataIndex: 'score', width: 80, align: 'right' },
    {
      title: translate('操作'),
      key: 'action',
      width: 130,
      render: (_, record, index) => (
        <Space size={2}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEditQuestion(record, index)}
          >
            {translate('编辑')}
          </Button>
          <Popconfirm title={translate('删除该题目？')} onConfirm={() => removeQuestion(index)}>
            <Button type="link" size="small" danger>
              {translate('删除')}
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Modal
        title={translate('考试配置 · {0}', [String(course?.name ?? '')])}
        width={960}
        open={open}
        onCancel={onClose}
        onOk={() => void handleSave()}
        okText={translate('保存考试配置')}
        confirmLoading={saveMutation.isPending}
        destroyOnHidden
      >
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={8}>
            <Card size="small">
              <Statistic
                title={translate('及格分数线')}
                value={passScore}
                suffix="%"
                valueStyle={{ color: '#1677ff' }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small">
              <Statistic title={translate('当前题目总分')} value={questionTotal(questions)} suffix={translate('分')} />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small">
              <Statistic title={translate('题目数量')} value={questions.length} suffix={translate('题')} />
            </Card>
          </Col>
        </Row>

        <Space wrap style={{ marginBottom: 12 }}>
          <TextLabel>{translate('及格线')}</TextLabel>
          <InputNumber
            min={0}
            max={100}
            value={passScore}
            onChange={(value) => setPassScore(numberValue(value, 80))}
            addonAfter="%"
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateQuestion}>
            {translate('添加题目')}
          </Button>
          <Button icon={<DownloadOutlined />} onClick={downloadTemplate}>
            {translate('下载模板')}
          </Button>
          <Upload
            accept=".csv,text/csv"
            showUploadList={false}
            beforeUpload={(file) => void importCsv(file as unknown as File)}
          >
            <Button icon={<UploadOutlined />}>{translate('批量导入')}</Button>
          </Upload>
        </Space>

        <Table<CourseQuestion>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={questions}
          pagination={false}
          locale={{ emptyText: translate('还没有题目，点击「添加题目」或「批量导入」') }}
        />
      </Modal>

      <Modal
        title={editingIndex === null ? translate('添加题目') : translate('编辑题目')}
        width={640}
        open={questionOpen}
        onCancel={() => setQuestionOpen(false)}
        onOk={() => void submitQuestion()}
        okText={translate('确认')}
        destroyOnHidden
      >
        <Form form={questionForm} layout="vertical" preserve={false}>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item
                name="id"
                label={translate('题目ID')}
                rules={[
                  { required: true, message: translate('请输入题目ID') },
                  {
                    validator: (_, value: string) => {
                      const duplicated = questions.some(
                        (question, index) => index !== editingIndex && question.id === value,
                      );
                      return duplicated
                        ? Promise.reject(new Error(translate('题目ID不能重复')))
                        : Promise.resolve();
                    },
                  },
                ]}
              >
                <Input placeholder={translate('如 Q1')} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="answerIndex"
                label={translate('正确答案')}
                rules={[{ required: true, message: translate('请选择正确答案') }]}
              >
                <Select
                  options={ANSWER_LABELS.map((label, index) => ({
                    label: translate('选项 {0}', [label]),
                    value: index,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="score"
                label={translate('分值')}
                rules={[{ required: true, message: translate('请输入分值') }]}
              >
                <InputNumber min={1} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="prompt"
            label={translate('题干')}
            rules={[{ required: true, message: translate('请输入题干') }]}
          >
            <Input.TextArea rows={2} placeholder={translate('考生看到的题目内容')} />
          </Form.Item>
          <Row gutter={12}>
            {(['optionA', 'optionB', 'optionC', 'optionD'] as const).map((field, index) => (
              <Col span={12} key={field}>
                <Form.Item
                  name={field}
                  label={translate('选项 {0}', [ANSWER_LABELS[index]])}
                  rules={[{ required: true, message: translate('请填写该选项') }]}
                >
                  <Input placeholder={translate('选项 {0}', [ANSWER_LABELS[index]])} />
                </Form.Item>
              </Col>
            ))}
          </Row>
          <LocalizedFields label={translate('题干')} type="textarea"
            fields={{ ...translatedFields('prompt'), zh: undefined }} />
          {(['optionA', 'optionB', 'optionC', 'optionD'] as const).map((field, index) => (
            <LocalizedFields key={field} label={translate('选项 {0}', [ANSWER_LABELS[index]])}
              fields={{ ...translatedFields(field), zh: undefined }} />
          ))}
        </Form>
      </Modal>
    </>
  );
}

function TextLabel({ children }: { children: ReactNode }): JSX.Element {
  return <span style={{ color: '#595959' }}>{children}</span>;
}
