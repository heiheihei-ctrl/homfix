import { Col, Form, Input, Row, Select } from 'antd';

export const contentLanguages = [
  ['zh', '简体中文'],
  ['zh-TW', '繁體中文'],
  ['en', 'English'],
  ['ms', 'Bahasa Melayu'],
] as const;

export type ContentLanguage = (typeof contentLanguages)[number][0];

export function LocalizedFields({
  label,
  fields,
  maxLength,
  type = 'text',
}: {
  label: string;
  fields: Partial<Record<ContentLanguage, (string | number)[]>>;
  maxLength?: number;
  type?: 'text' | 'textarea' | 'tags';
}) {
  return (
    <Row gutter={12}>
      {contentLanguages.map(([locale, language]) => {
        const name = fields[locale];
        if (!name) return null;
        return (
          <Col key={locale} xs={24} sm={12}>
            <Form.Item name={name} label={`${label} · ${language}`}>
              {type === 'tags' ? (
                <Select mode="tags" tokenSeparators={[',', '\n']} />
              ) : type === 'textarea' ? (
                <Input.TextArea rows={3} maxLength={maxLength} showCount />
              ) : (
                <Input maxLength={maxLength} />
              )}
            </Form.Item>
          </Col>
        );
      })}
    </Row>
  );
}

export function alternateFields(field: string, root: (string | number)[] = []) {
  return { 'zh-TW': [...root, field + 'ZhTw'], en: [...root, field + 'En'], ms: [...root, field + 'Ms'] };
}

export function translatedFields(field: string, base: (string | number)[] = [field], root: (string | number)[] = ['localizedContent']) {
  return { zh: base, 'zh-TW': [...root, field, 'zh-TW'], en: [...root, field, 'en'], ms: [...root, field, 'ms'] };
}
