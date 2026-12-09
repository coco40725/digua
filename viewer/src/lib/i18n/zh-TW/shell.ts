import type en from '../en/shell';

export default {
  main: {
    reportUnreadable: 'digua serve 讀不到報告：{detail}',
    drawerTitle: 'digua 補充',
  },
  topBar: {
    architecture: '系統架構',
    modes: '模式',
    modeReview: 'MR 審核',
    modeArchitecture: '系統架構',
    units: '檢視單位',
    unitPage: '頁面',
    unitApi: 'API',
    search: '找頁面、API、方法（/）',
    dock: '收回補充視窗',
    dockTitle: '補充抽屜在另一個視窗，按這裡收回來',
    fullCanvas: '全畫布',
    fullCanvasTitle: '全畫布：收起左邊清單、關掉細節（F）',
    help: '說明',
  },
} satisfies typeof en;
