# SAM-Core L10-C02｜Manager 自我更新隔離工程（SELF-R1）

## 基準與工程範圍
- 固定 C01 `/SAM/core/L10-C01-contract.md` SHA256 `4305cbdb978ea2be8a30d94942d79a7d099942475e86f8ed02b6a5e22f6ece03`；SELF-R1 正式 requirements20/research17/tasks28，RECORD122。
- R4 Develop `60a27f0e88890a6e96e803cc01f7a5825a0bd56d` 工件內 v0.2.3 Manager `base.js` SHA256 `d740df72f80c258e292fbef658e7f46597c22ce71dd0ed6e4f1b4f33842a6aab`；從真實單檔 bundle 取出模組，hash/source/entry/app-source/app-engine 原模組內容逐字保留，未重寫 App API1 或資料交易。
- 新 `src/self-source.js` 重用既有 Loader 來源驗證與 Manager 共用 source/hash primitives，固定 repo ID 1483096369，release/tag/commit/asset ID/bytes/digest、manifest schema、ABI、通道驗證；不跟隨任意 URL。`sam-manager-l3-v2-{channel}`/`sam-manager-l3-release/v2` 為本工程候選固定配對，C03 應接同規格或明示同步變更；不是已存在的遠端 release。沒有相容發行不冒稱已最新；同版 metadata 漂移拒絕；正常更新可跨多版。
- 新 `src/self-engine.js` 控制 discover/approval/reverify/stages/guarded adopt，使用 host v2 self interface，不直接寫任何檔案、不經 App adapter。採用前重新核對精確 baseline、操作仍有效、session 及新 bytes；採用結果不明禁後續操作並保留原件。controller 及 page 實際提供 Manager 內更新、確認、進度、取消及錯誤；獨立 Manager/App 操作路由共用 GUI operation guard；網路 timeout wall-clock 與 scope 防晚到。Native 保持 App 寫入範圍、不新增 Manager root 寫入口。`manager.js` 拒絕 v1/缺失 self 能力 context。
- 未修改 R4 Loader、GitHub、Pages、Release、手機或真實財務。`manager-fixture.js` 為可重現隔離 bundle，預設版本 0.0.0 與全零 commit，非產品 release，不可發布；測試用 0.0.1/0.0.2/0.0.3 及 official 9.0.0 均是合成 HTTP fixture。

## C03 需配對的 Manager 端實際接口
`ctx.loaderAbi='sam-loader/v2'`, `ctx.identity`（component/packageId/channel/version/buildCommit/loaderAbi/filename）、`ctx.sessionToken`（宿主有效不透明字串）、`ctx.assertCurrent`、`ctx.withCurrent`、`ctx.entry`，以及 `ctx.self` 的 `readState/adopt/confirm/cleanup`。保持 C01 既定安全語義。`readState()` 是可序列化固定快照，含 `confirmed`, `pending` (nullable), `cleanup` (nullable)，每個 record 至少 `{target,program}`；host 可附受控 owner/epoch 等欄位，Manager 將完整 expected 原樣傳回並比較 canonical equality。當運行新版 pending 時，readState/assertCurrent 須只在該合法 session 可用；App writes 必須等 confirm，舊 session 在 adopt 後失效。
- `adopt(expected,target,verifiedBytes,operationToken)` 同步；回 `{status:'PENDING'}` 只在宿主已驗證/寫入/讀回 pending 且安全撤銷舊 writer 時。throw/非 PENDING 屬提交未知，不能宣稱未寫。Manager 回 `{status:'HANDOFF'}`（非 `REQUEST_SAM_UPDATE`）；宿主在舊 run 真實收束後負責讀取已採用狀態及啟動新 session，不做日常遠端更新。
- 新版初始 GUI render 不觸發確認。Manager 在首個合法、當前 frame 的正常使用者交互時自動 `confirm(expected, sessionToken)`，要求同步 `CONFIRMED` 且獨立讀回 confirmed=old pending、pending=null、cleanup=old confirmed。這是 C02 保守判準，非額外版本管理按鈕；C04 可依真機證據調整，使用者不交互時原版暫留。`cleanup(expected,sessionToken)` 同步 `CLEANED`，讀回新 confirmed 不變且 cleanup=null。若清理失敗但已確認版與待清理 record 可確證不變，GUI 顯示待重試、後續合法 session 首次正常操作重試；不清未知狀態、不堆疊新版本。App 在正常使用前須通過 ready 判斷；host 仍須獨立 enforce pending 限制及所有寫點、排他、owner/session、候選 health、精確清理與故障處理。此包不實作持久宿主原語。
- `native.run` 保留真實 WebView present 生命週期；提交後停止舊 GUI 操作並保留 HANDOFF 結果，等 presentation 自然結束才返回。沒有可證明的 Scriptable 主動 dismiss/無縫接替 API；native 測試替身模擬 present 結束，**不等於 iPhone 自動退場**。C03/C04 研究同流程自動接替與安全宿主；若需下次啟動退化，必須依 C01 提出證據並核可，不能把本隔離包當已接受人工關頁方案。提交後 GUI 異常保留提交結果及原件，不報成未提交。C04 需完整受影響持久寫點、跨程序/原生排他、真實成對程式、原生 cache 與失敗恢復，L06 驗真正不同合法版本。

## 可重現檢查
在包根目錄：`python build.py`；`node --check manager-fixture.js`；`node test-bundle.js`；`node test.js`；`python browser-test.py`（Python Playwright + `/usr/bin/chromium`）。`test.js` 產生 GUI 實際 controller frames，供 browser 測試使用。包內 test.log/browser.log/build.log/bundle.log 來自實際本輪執行。Node v22.16.0；Chromium 測試不是 iOS。實際原生 Manager run 在 FileManager/Data/UUID/Timer/Request/WebView 替身下跑舊/新 session；實際 App-engine 讀取帶非空合成資料且未知 owner 的 App root，安全停止 App 寫入，Manager self update 獨立成功，無 App/Loader 檔案寫入；測試 host 採用/確認/清理使用 in-memory record 及 synthetic payload，不冒認 C03 真實持久宿主。其他合成資料、Loader 與 Widget 入口逐項雜湊一致。此包含完整 Manager 模組及 bundle，非 GitHub branch/CI 發布工件。

## C02 正式評估
30/30 Node（含 native doubles integration）+ 5/5 Chromium GUI group；bundle describe/health/ABI reject PASS；可重現 bundle CMP PASS，原 App 模組 5/5 原樣。Manager 端來源、確認、驗證、階段 GUI、取消晚到、host adoption/handoff、new session confirm/cleanup 與 App 隔離均有實際工程及隔離測試證據，C02 依其 Manager 工程範圍 PASS。C03/C04/C05 不認列；iPhone 自動交接、持久寫點與原生安全未證。C02 本地自驗，非第三方；人工作業工時、額度未知。使用者未要求 GitHub integration，此階段依 L10-C05 後置整合。

2026-12-07 C04：native.js 已增有限 presentation lease 的接替路徑；Manager 自己載入 HTML、主導更新，正常共享 view 接替不等待使用者關頁。其成對實際工程驗收與真機限制見相鄰 loader/README.md 末節。原 C02 證據及 manifest 以初始 GitHub commit 定位，非當前維護封裝。
