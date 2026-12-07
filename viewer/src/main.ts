import '@vue-flow/core/dist/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { DRAWER_HASH } from './composables/useWindowSync';
import { decodeReportText, parseReport } from './lib/parse-report';
import './styles/theme.css';

const PLACEHOLDER = '__DIGUA_DATA__';

async function readReportText(): Promise<string> {
  const element = document.getElementById('digua-data');
  const embedded = element?.textContent ?? '';

  if (import.meta.env.DEV && embedded.trim() === PLACEHOLDER) {
    const [demo, mock] = await Promise.all([import('../demo/report.json?raw'), import('../demo/mock-extensions.json?raw')]);
    const reportFields: unknown = JSON.parse(demo.default);
    const mockFields: unknown = JSON.parse(mock.default);

    return JSON.stringify({ ...(mockFields as object), ...(reportFields as object) });
  }

  return decodeReportText(embedded, element?.getAttribute('data-encoding') ?? null);
}

const role = location.hash === DRAWER_HASH ? 'drawer' : 'main';

if (role === 'drawer') {
  document.title = 'digua 補充';
}

void readReportText().then((text) => createApp(App, { report: parseReport(text), role }).mount('#app'));
