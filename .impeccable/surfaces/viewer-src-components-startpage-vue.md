---
version: 1
slug: "viewer-src-components-startpage-vue"
primary_target: "viewer/src/components/StartPage.vue"
related_targets: ["viewer/src/components/start-page.css"]
---

# 起始頁（digua serve /start）

- 模式：Operate。使用者：MR reviewer、MR 作者，在本機打開 digua 挑專案，再看系統架構或審一個 MR。三種用途（回到用過的專案、貼 MR 連結、看架構）都常用。
- 不能動：viewer 的視覺風格（DESIGN.md）、所有既有功能（資料夾挑選、信任視窗、貼 MR 連結、MR 清單、自己挑 branch、系統架構、分析進度、extractor 與執行程式狀態）。
- 使用者不滿意的舊版：像一張一步一步的表單、東西擠在一欄、沒有 digua 的特色。

## Direction contract

THESIS：起始頁是工作台，不是表單。專案常駐在左邊，右邊永遠是「選中的這個專案現在能做什麼」；拒絕一欄由上而下的步驟精靈。

OWN-WORLD：沿用 viewer：深色底 #1c2128、面板 #22272e、亮藍 #6cb6ff 只做選取與主要動作、MR 編號用等寬墨色（紫色照 Meaning-Only Color Rule 留給往上追）、等寬字只給路徑、branch 和 id，輸入框的 placeholder 用無襯線字。分支一律寫 base → head，跟頂列一致。左欄比主區亮一階，選中專案用 accent-soft 底加完整亮藍框。

STORY：使用者一眼看到用過的專案，點一個，右邊就是它的 MR、系統架構和最近開過的報告；手上有 MR 連結就貼在右上，不必先選專案。

FIRST VIEWPORT：左欄 300px：logo、找專案（多於 3 個專案才出現）、最近用過的專案、清單正下方「從資料夾加入專案」（放在清單旁邊才找得到），最下面是分析環境。860px 以下左欄縮成一列：logo 和加入按鈕一行、專案名稱橫排一行，分析環境全部正常就藏起來。右側：專案名與路徑、右上貼 MR 連結；下面「MR 審核｜系統架構」切換；內容區左邊是清單或表單，右邊 320px「最近開過的報告」。內容區左欄最下面是「專案概況」：最近一份有摘要的架構報告，用 viewer 四區的底色與框線畫成前端 → 後端 → 資料庫／外部服務的分叉；數量是 0 的區只寫「沒有」、用一般框線、不畫進出的箭頭，前端是 0 時縮窄；860px 以下改成直向分叉，箭頭往下，不變成數字方塊。同一份報告只講一次：概況標題只寫時間，最近報告的架構列只寫時間，MR 報告掛 path-group.css 的 `.badge`（tint 底加同色字；DESIGN.md 的 Change pill 寫成實心，跟 code 不一致，以 code 為準）。主要動作是清單列上的「分析」與「打開架構」。

FORM：工作台雙窗格，排序第 2。seed:d9b99e6cec53a102

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
