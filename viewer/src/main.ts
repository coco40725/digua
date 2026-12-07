import { createApp } from 'vue';
import App from './App.vue';
import { parseReport } from './lib/parse-report';
import './styles/theme.css';

const report = parseReport(document.getElementById('digua-data')?.textContent ?? '');

createApp(App, { report }).mount('#app');
