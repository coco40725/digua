const forbid = (name, comment, from, to) => ({ name, comment, severity: 'error', from, to });

module.exports = {
  forbidden: [
    forbid('no-circular', '不准循環 import：共用的東西搬到下層', {}, { circular: true }),
    forbid('lib-is-pure', 'lib 是純邏輯：不碰 Vue、Vue Flow，也不 import composables、components',
      { path: '^src/lib/' }, { path: ['^node_modules/(vue|@vue|@vue-flow)/', '^src/(composables|components)/'] }),
    forbid('lib-is-pure-reachable', 'lib 連間接都不能碰到 Vue',
      { path: '^src/lib/' }, { path: '^node_modules/(vue|@vue|@vue-flow)/', reachable: true }),
    forbid('composables-not-ui', 'composables 不 import 畫面',
      { path: '^src/composables/' }, { path: '^src/components/' }),
    forbid('components-not-app', 'components 不 import App.vue：狀態透過 composable 傳',
      { path: '^src/components/' }, { path: '^src/App\\.vue$' }),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '\\.test\\.ts$|^src/test/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    enhancedResolveOptions: { extensions: ['.ts', '.vue', '.js'] },
  },
};
