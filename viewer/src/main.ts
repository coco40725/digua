import '@vue-flow/core/dist/style.css';
import { createApp } from 'vue';
import App from './App.vue';
import { i18n } from './i18n-plugin';
import { currentLocale, writeLocaleCookie } from './i18n/locale';
import { translate } from './i18n/translate';
import StartPage from './components/StartPage.vue';
import { DRAWER_HASH } from './composables/useWindowSync';
import { createPlaceRouter } from './composables/usePlaceHistory';
import { decodeReportText, parseViewData } from './view-data/parse-view-data';
import { selectServedView, parseServeSession, type ServeSession } from './start/start-page';
import './styles/theme.css';
import { provideCanvasTextMeasurer } from './text-measurer';

const PLACEHOLDER = '__DIGUA_DATA__';

const SERVE_PLACEHOLDER = '__DIGUA_SERVE__';

const LOCAL_REPORT_URL = '/demo/local-report.json';

async function readDevReportText(localReports: Record<string, unknown>): Promise<string> {
  if (Object.keys(localReports).length > 0) {
    const response = await fetch(LOCAL_REPORT_URL);

    return response.text();
  }

  const demo = await import('../demo/report.json?raw');

  return demo.default;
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
provideCanvasTextMeasurer();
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
  const app = createApp(App, { report: parseViewData(text), role, served: isServed(), startPage: session.startPage }).use(i18n);

  if (role === 'main') {
    const router = createPlaceRouter();

    app.use(router);
    await router.isReady();
  }

  app.mount('#app');
}

function renderStartError(error: unknown): void {
  const target = document.getElementById('app');

  if (target !== null) {
    target.textContent = error instanceof Error ? error.message : String(error);
  }
}

startApp().catch(renderStartError);
