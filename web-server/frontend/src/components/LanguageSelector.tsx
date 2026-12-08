import { App, Select } from 'antd';
import { language, languages, selectLanguage, translate, type Language } from '@/i18n';

export default function LanguageSelector(): JSX.Element {
  const { message } = App.useApp();
  return (
    <Select<Language>
      aria-label={translate('语言')}
      value={language}
      options={[...languages]}
      style={{ width: 150 }}
      onChange={(value) => {
        if (!selectLanguage(value)) message.error(translate('无法保存语言偏好'));
      }}
    />
  );
}
