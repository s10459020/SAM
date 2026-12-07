# SAM-Core L10-C03｜最小穩定 Loader v2 與自更種子配對（SELF-R1）

## 固定來源
- 正式 SELF-R1 requirements20/research17/tasks28，RECORD123；C01 SHA256 `4305cbdb978ea2be8a30d94942d79a7d099942475e86f8ed02b6a5e22f6ece03`。
- C02 固定工程 ZIP `cd1800b60c5ab75803d89b0eed9ef4c28101383f4758f6e9ef25f2ea8c63fdeb` 原樣內附，不修改 Manager 源碼。R4 Loader 原件 `d5dcb40291eb7776c5b1991f477232936cd73f11c623407d0ee39d2f35dec97d`，來源 Develop 60a27f0e88890a6e96e803cc01f7a5825a0bd56d。
- 以 C02 hash/source/self-source 原始 bytes 作 Loader 的信任及來源驗證；R4 native adapter/短鎖、唯一版本檔、唯讀 describe/health 原則重用。新 Loader `SAM.js` 24198 bytes SHA256 `ca6e46032ae329e5780d75f9a1bf70032e14e329c8c55c0a129bc0dd658d42a2`；固定 v2 工程候選，尚非 GitHub Pages 發布原件。

## 實作契約
1. **Bootstrap**：單一 SAM.js 入口，local/iCloud 精確身分與執行期指紋核對；正式／測試分離。只在空白合法 v2 入口 discover/approve/verify 初裝，固定 repo ID 1483096369、`sam-loader/v2`、`sam-manager-l3-v2-{channel}-v{version}`、`sam-manager-l3-release/v2`、相同 stem 的 JS/manifest、release/tag/commit/asset ID/bytes/SHA256。沿 C02 來源驗證；v1 或跨通道不冒充 v2。來源 namespace 代表受信任產品自更契約，describe/health/run 核對不是任意程式行為證明；合法公開種子須以 C05 的實際 C02/C03 配對產品建置及驗收取得，不發布合成 fixture。初裝不必固定最新版號，現行 discovery 選最新合法相容 release；已有確認版正常啟動完全不連網。
2. **窄本機宿主**：`self.readState/adopt/confirm/cleanup` 依 C02 實際 record/return shape 與 sessionToken 配對；`assertCurrent/withCurrent` 保留 App 接口，pending 禁 App writes。Manager 主導日常查詢、下載、驗證及 GUI；Loader 不再提供日常遠端更新選單。host 僅在舊 run 收束並收到合法 HANDOFF 後載入精確 pending 檔；不返回 Loader 選單，不循環遠端更新。有限同流程最多兩個 run；若再次提交可保留 pending，下一次啟動接續，非宣稱原生無縫接替。
3. **持久狀態**：獨立 `SAM-L3-loader-v2/{official,test}`、canonical `sam-loader-confirmed/v2` checksum marker，owner=(entry path,storage,channel)、epoch、confirmed/pending/cleanup。唯一版本檔含 version/hash/nonce；精確列舉及讀回，不掃描刪除未知 orphan。初裝確認的是合法 bytes/health（無舊版可保留），不等同 GUI 原生驗收。更新先完整寫/讀及 health，短鎖下核對 expected、owner、epoch、entry、通道及 target，持久 pending 保留 confirmed。提交後舊 session 撤銷；epoch 比較使跨 host 舊 session 在恢復原版後也不復活。confirm 僅有效 pending session，按 C02 首個正常交互觸發，持久新 confirmed+舊 cleanup；cleanup 核對無引用、owned bytes、有效 session，精確移除並讀回，已刪但記錄未清時可重試。正常僅一份，過渡最多兩份。未確認／清理未完成不堆版。
4. **明確恢復**：待確認候選 run 失敗或退出未確認時，native 可明確詢問恢復舊確認版；只有 marker/兩份合法原件/owner/短鎖均可確證、舊版 health 通過，才在重驗 expected 後增加 epoch、選回原 confirmed、將失敗候選標記 cleanup。後續正常 Manager 操作精確清理；拒絕則保留 pending，不自行降版；不連網、不碰 App。未知/torn/缺檔/未知鎖則安全停止，沒有通用修復或自動清鎖。此為有限工程恢復，原生排他與撕裂故障仍 C04/L06 待驗。
5. **v1 過渡**：需要一次性替換同名 SAM.js，C05 才核可 Pages 及手機操作。v1 root/marker/program/lock 保留，v1 未知鎖拒絕 v2 啟動，不藉 v2 新根越權；存在 v1 footprint 時 v2 自身可合法初裝/啟動、自更，但共享 App 寫入保守拒絕 `V1_APP_WRITER_UNPROVEN`。這不是最終 App 准入方案：C04/C05 必須建立實際入口及舊 writer 停止的充分證據，核對 local/iCloud 重複入口、舊鎖、App root/owner/既有 adapter；不可單以重啟、換根或時間解除。此階段不實作猜測性清除或自動遷移、不重新貼 App、不寫財務。既有 App API1 和原 C02 Manager 全部 bytes 不變。

## 配對與測試（實際執行）
- Node `test.js` 15/15 PASS，真實臨時本機檔案、exclusive-copy FS port、合成 GitHub HTTP metadata/payload、Scriptable native WebView/Request/FileManager doubles。實際 C02 build v0.0.1→v0.0.3，兩份 bundle 在同一固定 Loader 完成合法種子初裝、離線確認版啟動、Manager 內更新/確認/採用、host HANDOFF、新版正常事件 confirm/cleanup，最終一份。另有 official v0.0.1 fixture 隔離驗收。均為合成版本，不存在實際遠端發布，不可發布。
- 實際執行單檔 SAM.js 的 native main (AsyncFunction + Scriptable doubles)，初裝及跨版流程共兩次入口執行，Loader 原件不變；不是僅測 mock host。覆蓋缺相容 release、取消、repo/hash 拒絕、v1 假 v2 health 拒絕、owner mismatch、v1/v2 unknown lock、v1 footprint 共享寫拒絕、pending App write、錯 expected/token、失敗恢復/取消、跨 instance 舊 epoch 不復活。每組均核對 SAM.js、MoneyWidget-Test.js、非空 schema2 合成 test App data 與 schema1 official data 原件不變；official/test 安裝根另有隔離檢查。完整結果見 test.log。
- `python build.py` 重複建置 CMP PASS，`node --input-type=module --check < SAM.js` PASS；`python build-fixtures.py` 從精確 C02 ZIP 重建三個 fixture CMP PASS。fixture hashes 見 fixture-build.log。Node 版本實際見 validation.log。C02 包未重做其已通過的全部回歸。
- 原生 WebView doubles 在 HANDOFF 階段自動模擬 dismiss；**不證明 iPhone 能主動退場或真正無需使用者關閉**。未核可人工關頁或下次啟動退化。Scriptable file copy 排他/原子性、跨程序同時 writer、所有持久寫點撕裂/中斷、原生 cache、iCloud、舊 writer 解除及 App 真實准入未證；C04 完整故障回歸／能力界線，C05 正式合法過渡及種子，L06 實機不同版自更。現行短鎖僅沿 R4 工程原則，不聲稱 OS 排他。

## C03 評估
C03 最小 Loader、固定種子契約、實際雙 bundle 與固定單檔入口、合法合成初裝/離線/通道隔離/明確恢復及精確過渡安全界線均已交付且隔離測試通過，判定 C03 PASS（工程 Check，非發布或原生驗收）。C04/C05/L06 尚未完成；不將 v1 保留與寫入停止冒認已遷移或 App 已可寫。未修改 GitHub、Pages、正式規範、手機及真實財務；沒有新增 CI 或監測制度。本地自驗，非第三方，人工工時/額度未知。下一步 C04，重用本包與固定 C02 源碼，必要修正後再整合 C05。

## 2026-12-07｜GitHub 原生保存及 C04 局部回歸
- 來源：本分支初始 commit `7fc98068e4dea60575ca8490d95da4d5a61e4afd` 的 45 個原始解封檔案，與 C02/C03 固定包的每一非嵌套 ZIP 成員 Git blob SHA 一致；C03 內的 C02 ZIP 是原 C02 的逐位元重複。舊 ZIP 路徑只屬歷史引用。`build-fixtures.py` 改由相鄰 `manager/src`、`build.py`、`base.js` 重建，三個 fixture 比對 PASS，無需 ZIP。所有原始源碼與測試日誌仍可由初始 commit 定位。不是產品整合或發布。
- 本輪本機 `node test.js` 15/15；`node c04-fault.js` 90/90（5 個階段合計 30 個實際持久變更點，before/after/torn；mkdir/remove 的 torn 為 after 模擬，非實際撕裂）；`node c04-crash.js` 60/60（30 點前後直接終止子程序，無 finally，重新讀取）；`node c04-lifecycle.js` 4/4（競爭鎖、重入/跨 session、錯 cache 身分及不關頁反例）。Node 真實檔案＋Scriptable doubles，不是 iOS 物理原子性證據。使用原 App 合成資料（schema1/2）與入口保全。已有 C02 來源、取消晚到及 Chromium 證據引用，不重跑無改動模組。
- 反例：保留 WebView present 未完成時，pending 已提交且原版仍在，但新版未載入；模擬關閉後才接替。公開 API `https://docs.scriptable.app/webview/` 有 loadHTML/present/evaluateJavaScript，present 的 Promise 在關閉後完成，無明載程式化 dismiss。現行工程不符合無人工關頁目標；下一輪研究同一 WebView 由新 session 接替的有限宿主介面（不把 GUI 移回 Loader）；未採用人工關頁/下次啟動退化。原生排他/實機資料准入/舊 v1 writer 解除仍未知；不清未知鎖、不操作手機。C04 OPEN。
