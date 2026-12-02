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
      ['题目ID', '题干', '选项A', '选项B', '选项C', '选项D', '正确答案', '分值'],
      [
        'Q1',
        '示例：进入客户家门前应先做什么？',
        '核对订单与身份信息',
        '直接开始施工',
        '先收取现金',
        '联系客服改期',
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
    anchor.download = '课程考试题库导入模板.csv';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importCsv = async (file: File): Promise<string> => {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const rows = parseCsv(text);
    if (!rows.length) {
      message.warning('导入文件为空');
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
      message.warning('没有解析到有效题目，请检查模板列顺序');
      return Upload.LIST_IGNORE;
    }
    setQuestions((current) => [...current, ...imported]);
    message.success(`已导入 ${imported.length} 道题目`);
    return Upload.LIST_IGNORE;
  };

  const handleSave = async (): Promise<void> => {
    if (!course) return;
    if (!asArray(course.chapters).length) {
      message.error('该课程还没有章节，请先编辑课程添加章节');
      return;
    }
    if (!questions.length) {
      message.warning('请至少添加一道考试题目');
      return;
    }
    await saveMutation.mutateAsync({
      id: course.id,
      data: {
        name: course.name,
        chapters: course.chapters,
        exam: { passScore, questions },
      },
    });
    message.success('考试配置已保存');
    onClose();
  };

  const columns: TableColumnsType<CourseQuestion> = [
    { title: '题目ID', dataIndex: 'id', width: 100 },
    {
      title: '题干',
      dataIndex: 'prompt',
      ellipsis: true,
      render: (value: string) => value || <Tag color="warning">未填写</Tag>,
    },
    {
      title: '正确答案',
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
    { title: '分值', dataIndex: 'score', width: 80, align: 'right' },
    {
      title: '操作',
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
            编辑
          </Button>
          <Popconfirm title="删除该题目？" onConfirm={() => removeQuestion(index)}>
            <Button type="link" size="small" danger>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Modal
        title={`考试配置 · ${String(course?.name ?? '')}`}
        width={960}
        open={open}
        onCancel={onClose}
        onOk={() => void handleSave()}
        okText="保存考试配置"
        confirmLoading={saveMutation.isPending}
        destroyOnHidden
      >
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col span={8}>
            <Card size="small">
              <Statistic
                title="及格分数线"
                value={passScore}
                suffix="%"
                valueStyle={{ color: '#1677ff' }}
              />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small">
              <Statistic title="当前题目总分" value={questionTotal(questions)} suffix="分" />
            </Card>
          </Col>
          <Col span={8}>
            <Card size="small">
              <Statistic title="题目数量" value={questions.length} suffix="题" />
            </Card>
          </Col>
        </Row>

        <Space wrap style={{ marginBottom: 12 }}>
          <TextLabel>及格线</TextLabel>
          <InputNumber
            min={0}
            max={100}
            value={passScore}
            onChange={(value) => setPassScore(numberValue(value, 80))}
            addonAfter="%"
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreateQuestion}>
            添加题目
          </Button>
          <Button icon={<DownloadOutlined />} onClick={downloadTemplate}>
            下载模板
          </Button>
          <Upload
            accept=".csv,text/csv"
            showUploadList={false}
            beforeUpload={(file) => void importCsv(file as unknown as File)}
          >
            <Button icon={<UploadOutlined />}>批量导入</Button>
          </Upload>
        </Space>

        <Table<CourseQuestion>
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={questions}
          pagination={false}
          locale={{ emptyText: '还没有题目，点击「添加题目」或「批量导入」' }}
        />
      </Modal>

      <Modal
        title={editingIndex === null ? '添加题目' : '编辑题目'}
        width={640}
        open={questionOpen}
        onCancel={() => setQuestionOpen(false)}
        onOk={() => void submitQuestion()}
        okText="确认"
        destroyOnHidden
      >
        <Form form={questionForm} layout="vertical" preserve={false}>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item
                name="id"
                label="题目ID"
                rules={[
                  { required: true, message: '请输入题目ID' },
                  {
                    validator: (_, value: string) => {
                      const duplicated = questions.some(
                        (question, index) => index !== editingIndex && question.id === value,
                      );
                      return duplicated
                        ? Promise.reject(new Error('题目ID不能重复'))
                        : Promise.resolve();
                    },
                  },
                ]}
              >
                <Input placeholder="如 Q1" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="answerIndex"
                label="正确答案"
                rules={[{ required: true, message: '请选择正确答案' }]}
              >
                <Select
                  options={ANSWER_LABELS.map((label, index) => ({
                    label: `选项 ${label}`,
                    value: index,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="score"
                label="分值"
                rules={[{ required: true, message: '请输入分值' }]}
              >
                <InputNumber min={1} max={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="prompt"
            label="题干"
            rules={[{ required: true, message: '请输入题干' }]}
          >
            <Input.TextArea rows={2} placeholder="考生看到的题目内容" />
          </Form.Item>
          <Row gutter={12}>
            {(['optionA', 'optionB', 'optionC', 'optionD'] as const).map((field, index) => (
              <Col span={12} key={field}>
                <Form.Item
                  name={field}
                  label={`选项 ${ANSWER_LABELS[index]}`}
                  rules={[{ required: true, message: '请填写该选项' }]}
                >
                  <Input placeholder={`选项 ${ANSWER_LABELS[index]}`} />
                </Form.Item>
              </Col>
            ))}
          </Row>
        </Form>
      </Modal>
    </>
  );
}

function TextLabel({ children }: { children: ReactNode }): JSX.Element {
  return <span style={{ color: '#595959' }}>{children}</span>;
}
