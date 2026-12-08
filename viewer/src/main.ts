import '@vue-flow/core/dist/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { DRAWER_HASH } from './composables/useWindowSync';
import { decodeReportText, parseReport } from './lib/parse-report';
import './styles/theme.css';

const PLACEHOLDER = '__DIGUA_DATA__';

const SERVE_PLACEHOLDER = '__DIGUA_SERVE__';

const LOCAL_REPORT_URL = '/demo/local-report.json';

async function readDevReportText(localReports: Record<string, unknown>): Promise<string> {
  if (Object.keys(localReports).length > 0) {
    const response = await fetch(LOCAL_REPORT_URL);

    return response.text();
  }

  const [demo, mock] = await Promise.all([import('../demo/report.json?raw'), import('../demo/mock-extensions.json?raw')]);
  const reportFields: unknown = JSON.parse(demo.default);
  const mockFields: unknown = JSON.parse(mock.default);

  return JSON.stringify({ ...(mockFields as object), ...(reportFields as object) });
}

async function readServedReportText(): Promise<string> {
  const response = await fetch('/api/report', { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`digua serve 讀不到報告：${await response.text()}`);
  }

  return response.text();
}

function isServed(): boolean {
  return document.getElementById('digua-data')?.textContent?.trim() === SERVE_PLACEHOLDER;
}

async function readReportText(): Promise<string> {
  const element = document.getElementById('digua-data');
  const embedded = element?.textContent ?? '';

  if (isServed()) {
    return readServedReportText();
  }

  if (import.meta.env.DEV && embedded.trim() === PLACEHOLDER) {
    return readDevReportText(import.meta.glob('../demo/local-report.json', { query: '?url', import: 'default' }));
  }

  return decodeReportText(embedded, element?.getAttribute('data-encoding') ?? null);
}

const role = location.hash === DRAWER_HASH ? 'drawer' : 'main';

if (role === 'drawer') {
  document.title = 'digua 補充';
}

void readReportText().then((text) => createApp(App, { report: parseReport(text), role, served: isServed() }).mount('#app'));
