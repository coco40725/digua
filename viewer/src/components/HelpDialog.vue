<script setup lang="ts">
import { onMounted, ref } from 'vue';

const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();

onMounted(() => dialog.value?.showModal());
</script>

<template>
  <dialog ref="dialog" class="help-dialog" @close="emit('close')">
    <h2>怎麼看這份報告</h2>
    <ul>
      <li>「MR 審核」看這次 MR 碰到的頁面和 API；「系統架構」看整個系統的結構，跟這次 MR 無關。</li>
      <li>左邊是受影響的頁面或 API。一頁打的每一支 API 是一條路徑，畫布畫出它從頁面、前端元件、後端一路到資料表的完整路線；改動沒落在任何 API 路線上的，收成一條「沒接到已知 API 的前端改動」。一張卡是一個類別或檔案，掛著「修改」「新增」「刪除」標籤的那一列是這次改到的方法。</li>
      <li>左邊的「路徑」預設只勾第一條，勾選別條就一起畫；滑過一條路徑，只有那條會亮。前端、後端區的標題可以調展開到第幾層；收起的卡片寫著底下還有幾個檔案、幾個有改動，點了再往下開一層。「系統架構」列出整個專案的入口，勾路徑就畫在圖上。</li>
      <li>左邊切到「檔案」看專案的資料夾，有改動的檔案標成新增、修改、刪除。點檔案，畫布會移到那張卡片；目前的圖上沒有這個檔案時，那一列是淡的。</li>
      <li>兩頁平常都只畫卡片。點方法，畫出經過這個方法的那條鏈；點卡片，畫出卡片上所有方法的鏈。可以複選，再點一次取消，按 Esc 或點空白處全部取消。左邊「畫布」分頁可以替每個選取切換「下游」（它直接呼叫到哪裡）、「上游」（誰直接呼叫它）、「全部」。「系統架構」裡選了東西，畫布會換成只有它和直接相連類別的焦點圖，按「回到全圖」回到地圖。</li>
      <li>要看細節，按卡片標題或方法右邊的 ⓘ：方法看 diff、SQL 和碰到的欄位，資料表看欄位。點「資料庫」標題看完整的資料表結構。</li>
      <li>按 <kbd>/</kbd> 搜尋，<kbd>F</kbd> 收起左右兩邊，<kbd>Esc</kbd> 取消選取。</li>
      <li>影響範圍是靜態分析算出來的。reflection、event、跨服務呼叫這類地方追不到；「追不到入口」只代表 digua 沒找到，不代表沒有影響。</li>
    </ul>
    <form method="dialog">
      <button>知道了</button>
    </form>
  </dialog>
</template>

<style scoped>
.help-dialog {
  max-width: 520px;
  padding: 20px 24px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--ink);
}

.help-dialog::backdrop {
  background: var(--backdrop);
}

h2 {
  margin: 0 0 8px;
  font-size: var(--text-lg);
}

ul {
  padding-left: 18px;
  color: var(--text);
  line-height: 1.7;
}

kbd {
  padding: 0 4px;
  border: 1px solid var(--border-strong);
  border-radius: 4px;
  font-family: var(--font-code);
}

form {
  text-align: right;
}

button {
  height: 30px;
  padding: 0 14px;
  border: 0;
  border-radius: 6px;
  background: var(--accent);
  color: var(--on-accent);
  font-weight: 600;
  cursor: pointer;
}
</style>
