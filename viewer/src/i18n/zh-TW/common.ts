import type en from '../en/common';

export default {
  change: {
    added: '新增',
    removed: '刪除',
    modified: '修改',
  },
  entrypoint: {
    page: '頁面',
    job: '背景工作',
  },
  edge: {
    calls: '呼叫',
    implements: '實作',
    overrides: '覆寫',
    renders: '畫出',
    requests: '送出請求',
    reads: '讀取',
    writes: '寫入',
  },
  language: {
    label: '語言',
    en: 'English',
    zhTW: '繁體中文',
  },
} satisfies typeof en;
