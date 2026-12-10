import type en from '../en/terminal';

export default {
  panel: {
    title: '終端機',
    label: '終端機面板',
    dockGroup: '面板位置',
    dockRight: '停靠在右邊',
    dockBottom: '停靠在下面',
    restart: '重新啟動',
    collapse: '收起終端機（Ctrl+`）',
    width: '調整終端機面板的寬度',
    height: '調整終端機面板的高度',
    directory: '在 {directory} 執行',
  },
  status: {
    idle: '還沒連線',
    connecting: '連線中',
    running: '執行中',
    reconnecting: '斷線，重新連線中',
    exited: '已結束',
    exitedCode: '已結束，結束碼 {code}',
    exitedSignal: '被訊號 {signal} 停掉',
    failed: '啟動失敗',
  },
  notice: {
    reload: '一直連不上 digua serve。serve 重開過的話，重新載入頁面才連得上。',
    reloadAction: '重新載入頁面',
    failed: '指令啟動失敗：{reason}',
    restartAction: '再試一次',
  },
  rail: {
    show: '打開終端機（Ctrl+`）',
    hide: '收起終端機（Ctrl+`）',
  },
  help: {
    shortcut: '終端機面板跑的是你自己的 claude（或 digua serve --terminal-command 指定的指令）。按 {toggle} 打開或收起，標題列的按鈕可以改停在右邊或下面。',
  },
} satisfies typeof en;
