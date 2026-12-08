import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { htmlLanguage, translate } from './i18n';
import './styles/global.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('找不到根节点 #root');
}

document.documentElement.lang = htmlLanguage;
document.title = translate('Homfix 后台');

ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
