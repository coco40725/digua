import '@vue-flow/core/dist/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { DRAWER_HASH } from './composables/useWindowSync';
import { decodeReportText, parseReport } from './lib/parse-report';
import './styles/theme.css';

const PLACEHOLDER = '__DIGUA_DATA__';

type RawReportLoaders = Record<string, () => Promise<string>>;

async function readDevReportText(localReports: RawReportLoaders): Promise<string> {
  const loadLocalReport = Object.values(localReports)[0];

  if (loadLocalReport) {
    return loadLocalReport();
  }

  const [demo, mock] = await Promise.all([import('../demo/report.json?raw'), import('../demo/mock-extensions.json?raw')]);
  const reportFields: unknown = JSON.parse(demo.default);
  const mockFields: unknown = JSON.parse(mock.default);

  return JSON.stringify({ ...(mockFields as object), ...(reportFields as object) });
}

async function readReportText(): Promise<string> {
  const element = document.getElementById('digua-data');
  const embedded = element?.textContent ?? '';

  if (import.meta.env.DEV && embedded.trim() === PLACEHOLDER) {
    return readDevReportText(import.meta.glob<string>('../demo/local-report.json', { query: '?raw', import: 'default' }));
  }

  return decodeReportText(embedded, element?.getAttribute('data-encoding') ?? null);
}

const role = location.hash === DRAWER_HASH ? 'drawer' : 'main';

if (role === 'drawer') {
  document.title = 'digua 補充';
}

void readReportText().then((text) => createApp(App, { report: parseReport(text), role }).mount('#app'));
