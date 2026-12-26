# RiDEA 多人同時編輯的連線主機

「文件」「試算表」「簡報」的「一起編輯」要靠這個小程式轉傳。放在你自己的 Cloudflare 帳號，免費方案就能跑。

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cyndi04592/raby-suite/tree/main/relay)

1. 按上面的按鈕，登入 Cloudflare，照畫面按部署。
2. 部署好會有一個網址，像 `https://ridea-relay.你的名字.workers.dev`。
3. 把網址填進 `shared/coui.js` 的 `RABY_RELAY`，「一起編輯」按鈕就會出現。

- 內容在瀏覽器裡就加密了，鑰匙只在分享連結 `#` 後面，不會送到這裡，所以主機看不到內容。
- 只接受 `src/index.js` 開頭 `OK` 裡的網址連進來。換網域要一起改。
- 一份最多 30 人、80 MB；兩週沒人打開就清掉。
- 免費方案每天有用量上限，用完會連不上，台灣早上 8 點重算。
