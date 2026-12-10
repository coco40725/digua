const forbid = (name, comment, from, to) => ({ name, comment, severity: 'error', from, to });

module.exports = {
  forbidden: [
    forbid('no-circular', '不准循環 import：共用的東西搬到下層', {}, { circular: true }),
    forbid('lib-is-pure', 'lib 是純邏輯：不碰 Vue、Vue Flow，也不 import composables、components',
      { path: '^src/lib/' }, { path: ['^node_modules/(vue|@vue|@vue-flow)/', '^src/(composables|components)/'] }),
    forbid('lib-is-pure-reachable', 'lib 連間接都不能碰到 Vue',
      { path: '^src/lib/' }, { path: '^node_modules/(vue|@vue|@vue-flow)/', reachable: true }),
    forbid('view-data-is-pure', 'view-data 只有 ViewData 的型別、解析和查表：不碰 Vue、Vue Flow，也不 import composables、components',
      { path: '^src/view-data/' }, { path: ['^node_modules/(vue|@vue|@vue-flow)/', '^src/(composables|components)/'] }),
    forbid('view-data-is-pure-reachable', 'view-data 連間接都不能碰到 Vue',
      { path: '^src/view-data/' }, { path: '^node_modules/(vue|@vue|@vue-flow)/', reachable: true }),
    forbid('view-data-below-lib', 'view-data 在 lib 下面：lib 可以 import view-data，view-data 只能用 lib 的翻譯',
      { path: '^src/view-data/' }, { path: '^src/lib/', pathNot: '^src/lib/i18n/' }),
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
