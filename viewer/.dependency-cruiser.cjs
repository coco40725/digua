const forbid = (name, comment, from, to) => ({ name, comment, severity: 'error', from, to });

const PURE = '^src/(i18n|view-data|filter|layout|place|start|terminal)/';
const VUE = '^node_modules/(vue[^/]*|@vue[^/]*)/';
const onlyBelow = (layer, allowed, comment) =>
  forbid(`${layer}-only-below`, comment, { path: `^src/${layer}/` }, { path: '^src/', pathNot: `^src/(${[layer, ...allowed].join('|')})/` });

module.exports = {
  forbidden: [
    forbid('no-circular', '不准循環 import：共用的東西搬到下層', {}, { circular: true }),
    forbid('pure-layers', 'i18n、view-data、filter、layout、place、start、terminal 是純邏輯：不碰 vue 開頭和 @vue 開頭的套件（Vue、Vue Flow、vue-i18n），也不 import composables、components',
      { path: PURE }, { path: [VUE, '^src/(composables|components)/'] }),
    forbid('pure-layers-reachable', '純邏輯的資料夾連間接都不能碰到 vue 開頭和 @vue 開頭的套件',
      { path: PURE }, { path: VUE, reachable: true }),
    onlyBelow('i18n', [], 'i18n 在最下層，不 import 我們自己的其他資料夾'),
    onlyBelow('view-data', ['i18n'], 'view-data 只用翻譯'),
    onlyBelow('filter', ['view-data', 'i18n'], 'filter 只讀 view-data 和翻譯，不碰排版'),
    onlyBelow('layout', ['filter', 'view-data', 'i18n'], 'layout 可以用 filter、view-data 和翻譯'),
    onlyBelow('place', ['filter', 'view-data'], 'place 是「畫面停在哪裡」和網址的互換，只用 filter、view-data 的型別'),
    onlyBelow('start', ['i18n'], 'start 是起始頁的資料，只用翻譯'),
    onlyBelow('terminal', [], 'terminal 是終端機面板的連線協定與狀態，不 import 我們自己的其他資料夾'),
    forbid('raw-view-data-inside', 'view-data/raw 有 edges、uses、hops、上下層這些關係欄位，只有 view-data 自己能 import',
      { pathNot: '^src/view-data/' }, { path: '^src/view-data/raw/' }),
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
