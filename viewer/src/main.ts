import '@vue-flow/core/dist/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { i18n } from './i18n-plugin';
import { currentLocale, writeLocaleCookie } from './lib/i18n/locale';
import { translate } from './lib/i18n/translate';
import StartPage from './components/StartPage.vue';
import { DRAWER_HASH } from './composables/useWindowSync';
import { decodeReportText, parseReport } from './lib/parse-report';
import { selectServedView, parseServeSession, type ServeSession } from './lib/start-page';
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
    throw new Error(translate('shell.main.reportUnreadable', { detail: await response.text() }));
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

document.documentElement.lang = currentLocale;
writeLocaleCookie(currentLocale);

const role = location.hash === DRAWER_HASH ? 'drawer' : 'main';

if (role === 'drawer') {
  document.title = translate('shell.main.drawerTitle');
}

async function readServeSession(): Promise<ServeSession> {
  if (!isServed()) {
    return { startPage: false, reportTitle: null };
  }

  const response = await fetch('/api/session', { cache: 'no-store' });

  return response.ok ? parseServeSession(await response.text()) : { startPage: false, reportTitle: null };
}

async function startApp(): Promise<void> {
  const session = await readServeSession();

  if (role === 'main' && selectServedView(session, location.pathname) === 'start') {
    document.title = 'digua';
    createApp(StartPage, { reportTitle: session.reportTitle }).use(i18n).mount('#app');
    return;
  }

  const text = await readReportText();

  createApp(App, { report: parseReport(text), role, served: isServed(), startPage: session.startPage }).use(i18n).mount('#app');
}

void startApp();
