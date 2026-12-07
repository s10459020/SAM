# SAM-Core L01-C01｜Loader ABI 1（L3-R1 固定工程契約）
2026-12-07。僅隔離工程，非發布。權威：Core requirements v18、tasks v26、research v15、record v102；固定 C04 R2 舊證據供重用，非新架構 PASS。

## 責任與邊界
L1 唯一手貼 `SAM.js`，local 或 iCloud 原入口；Loader Manager storage 一律 local documents 下 `SAM-L3-loader-v1/{official,test}/`。Loader 不寫 SAM.js、不讀寫 App payload 或財務資料；只列舉 local 根目錄辨識既有 `SAM-R2-manager`、`SAM-R2` 及 legacy lock 名稱（不解析、不遷移、不清鎖）。L2 可下載完整 Manager GUI/controller/App engine，L3 Apps 延用各自固定入口與資料契約（L02 配對驗收）。Loader 的 namespace 不是 App 寫權或原生 OS 隔離證明。

## 可信來源與 release 協定
- 固定 repo `s10459020/SAM`，ID `1483096369`，HTTPS GitHub API exact endpoint；正式優先、測試須明選、各 channel 分開儲存。`sam-manager-l3-{channel}-v{MAJOR.MINOR.PATCH}`，release 非 draft、prerelease 僅 test，published_at 非空，commit 40 位小寫十六進位；直接 tag ref 指向 commit（不接受 annotated tag）。發布時由 L03 另外確認 develop/main 來源與匿名雙路；本機不自行宣稱 commit 為正式分支。
- Assets `sam-manager-l3-{channel}.js`（上限 1 MiB）、`.manifest.json`（8 KiB）；各唯一 uploaded、正整數 ID、bytes、GitHub SHA256 digest、精確 API asset URL。List 分頁（30×10 上限，不完整拒絕），只接受本 namespace、拒絕重複版本、同版 drift 及降版。核可後重讀 repository identity、exact release、tag、manifest 及 payload bytes，任何 drift/hash/ABI/HTTP/redirect 失敗均在寫入之前拒絕。Metadata 最終 URL 必須等於原 endpoint；asset 可至 GitHub 兩個 release CDN hosts 或原 API endpoint。無 token/私人資料、無任意 URL。SHA 不是獨立簽名。新 ABI 命名與舊 API1/API2 release 分離。
- Manifest exact keys: `{schema:"sam-manager-l3-release/v1",component:"manager",packageId:"sam",channel,version,buildCommit,releaseTag,loaderAbi:"sam-loader/v1",platform:"scriptable-ios",asset:{name,bytes,sha256}}`。兩個固定 `tests/fixtures/synthetic-test-0.0.{1,2}.*` 是明示合成 fixture，非真實產品發行；另有第三版僅驗證淘汰舊原件、official/錯誤衍生 fixture。L03 不使用合成 release/asset IDs。

## L1/L2 執行 ABI
Manager 單檔以 Scriptable `module.exports={describe,health,run}` 匯出，top-level 必須無副作用。`describe()` 同步回傳 `{component:"manager",packageId:"sam",channel,version,buildCommit,loaderAbi:"sam-loader/v1",filename:module.filename}`。`health(ctx)` 同步、唯讀，不開 UI、不做網路、資料或程式寫入；接收上述 identity + nonce + readOnly:true；回傳同 identity、同 nonce、healthy:true、compatible:true、readOnly:true。Loader 在 verified exact immutable path import 後檢查 describe/health、filename、nonce、bytes；不是 OS 沙箱，L02 審查實際程式 top-level 與 health 無副作用。`run(ctx)` 可 async，ctx 包含 frozen `loaderAbi`, `channel`, `identity`（如上）、`entry:{path,storage:"local"|"icloud"}`, `legacy:{managerPresent,managerLock,appRootPresent,appLockPresent}`、`assertCurrent()`、`withCurrent(fn)`。`assertCurrent` 是唯讀檢查，已退出、entry drift、current drift、本代 foreign lock 會拒絕；舊鎖僅供 App 寫入邊界判定。`withCurrent` 是同步短提交 fence，不提供直接 Loader 儲存寫權：在同一 cooperative lock 下重查身份及舊 manager lock（舊鎖存在禁止 App 寫入），fn 必須同步、無等待/網路/UI，不得延後寫入；AsyncFunction 在執行前拒絕，回傳 Promise 也拒絕，但 trusted code 違約仍非沙箱可防。L02 App 真實 mutation 必須在此 fence 中按自身原有 App lock/owner/pending 安全契約確認，不以 legacy flags 缺失證明原生 writer 已停止；存在舊資料時不得盲遷移，未知只讀。Loader 不取得 App 鎖或檢查財務 schema。`run` 僅回傳 `{status:"EXIT"}` 或 `{status:"REQUEST_SAM_UPDATE"}`（不傳任意 target 或 URL）；回傳後 session 關閉。Loader 自行 discovery、顯示精確 target 及明確核可、verify、採用，結果 UPDATED 時明確提示重新開啟同一 SAM。首次安裝完成立即載入，正常已有版先本機啟動（不連網直到明確 request）。沒有背景更新與跨層 queue。

## 最小持久狀態與反例
- 反例 1：原地覆寫可用 program，torn write 會破壞舊版，故不採用。反例 2：每版獨立確認 marker 並以最大版本選用，最新 marker 遺失可誤降版，故不採用；最終只有 `current.json` 一個選用 marker，包含 schema `sam-loader-confirmed/v1`、active `{target,program}`、previous（上一確認版相同形狀或 null）、SHA256(canonical body)。`manager-{version}-{sha256}-{nonce32}.js` 是不可變唯一候選路徑，不重用 path/cache。正常保留當前與一份前版、下一次成功後僅刪除精確已知更舊前版。marker 缺失但程式存在、marker 不完整、active/previous 缺失或 hash 錯誤一律停止，不會選 previous 或自動重建；若整個 namespace 完全被外部刪空，無外部可信證據，無法區別首次安裝與完整刪除。單一 marker 若 torn 仍保留原程式，但需官方流程處理，不聲稱可自動修復或離線啟動。
- 每次操作：local snapshot；discover/明確核可/verify 全部無寫鎖；短鎖下 revalidate entry/current；Loader 獨立目錄不因舊 manager lock 阻擋；新檔寫入+讀回 SHA、同步 health、重核 baseline；最後寫 current marker+讀回；確認後只清理更舊已知原件。普通 health 或寫入錯誤在 marker 未嘗試前，只刪自己 invocation 的唯一候選；一旦 marker 嘗試寫入，不自動回復。程序中止可能留下未選用檔與 token；已有完整 marker 可在無鎖時使用已確認版，初裝未知或 marker/lock 不完整則停止。不自動清理未知材料。正常兩個程式上限，異常未選用檔可能保留，並非歷史版本選單或自動恢復。
- 鎖：local documents `SAM-L3-loader-v1-lock.json`、同名 `-lock-<nonce>.tmp`；先寫 token、copy 到不得覆寫目的、讀回 exact owner；同步短提交；finally 只清自己 exact token，陌生／torn token 不清、不 TTL、不重啟判孤兒。Node COPYFILE_EXCL 與受控 doubles 驗證，不是 iOS 原生跨程序充分性。
- 取消：安裝/更新核可可取消，零持久寫入；網路 discovery/verify 分別 4s deadline（Timer 毫秒及 wall clock、Request idle timeout 4s），timeout 後結果不得進入持久操作。已核可後下載無額外取消 UI；OS 手勢退出是否停止 script 為 L04 原生未知，不宣稱可取消底層 Request；晚到之結果已被測試丟棄。網路或驗證錯誤保留原 marker/program，錯誤 Alert 顯示原始訊息；未知狀態提示保留原件，不清鎖。

## 已核對公開文件（2026-12-07）
- https://docs.scriptable.app/filemanager/ — copy 條款明示目的存在時失敗；move 覆寫，不使用 move。未承諾跨程序原子性。
- https://docs.scriptable.app/timer/ — 時間以毫秒；非重複 timer 可 invalidate。
- https://docs.scriptable.app/request/ — timeoutInterval 是秒數 idle timeout；onRedirect 可回傳 null 且最終 response.url 可驗證。原生 redirect chain、計時及載入 cache 仍實測。

## L04 啟動修正
本代 Loader 只寫 SAM-L3-loader-v1 與其自身 token；舊鎖／舊目錄原樣保留，僅共用 App 寫入仍拒絕。先顯示通道選單；不可見 discovery/verify 各 4 秒，超時提示未切換、可重試；核可後 repo/release/tag 平行查詢仍先驗證再取 manifest/payload。既有 Manager 0.2.0 原件保持不變，App GUI 的可見進度及取消原有機制保留。五秒實機 UX 及原生排他尚須 L04 驗收，不保證同步 OS/網路實際耗時。

## L04 R2 candidate
Loader explicit top-level await, verified local phase progress after exact approval, user dismissal before commit cancels, no fake byte percentages. After confirmed commit, dismiss progress before Manager UI. Explicit test update-only route checks exact release without invoking current GUI; no automatic fallback or reinstall. Manager candidate 0.2.1 confirms HTML bridge and rendered frame with bounded startup and sheet presentation; immutable 0.2.0 is not replaced. No App/data/lock contract changes. Native iOS actual root cause and presentation remain pending.
