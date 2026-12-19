# cyparty-online Worker（連線後端）

Cloudflare Workers + Durable Objects 房間轉發，取代公開 MQTT broker。
免費方案即可（Workers Free：每天 10 萬請求；Durable Objects SQLite 免費額度內）。
房主協調邏輯不變，Worker 只轉發訊息：客人→房主、房主廣播、房主→指定客人。

## 部署（需要 li 的 Cloudflare 帳號）

1. 註冊/登入 https://dash.cloudflare.com（免費）。
2. 在 `worker/` 目錄執行：
   ```
   npx wrangler login      # 會開瀏覽器，用 li 的 Cloudflare 帳號授權
   npx wrangler deploy
   ```
3. 部署成功會印出網址，例 `https://cyparty-online.<subdomain>.workers.dev`。
4. 把網址換成 wss 填進前端 `src/online/OnlineSession.ts` 的
   `DEFAULT_SERVER_URL = 'wss://cyparty-online.<subdomain>.workers.dev'`，
   重新 build 上傳遊戲。之後連線優先走 Worker，連不上自動 fallback 公開 MQTT。

## 部署前先試（不用改程式）

遊戲網址加參數即可指定伺服器：
`https://lcylcylcy-lcy.github.io/cy-party/?server=wss://cyparty-online.<subdomain>.workers.dev`
（邀請連結也要帶同樣參數，或先填 DEFAULT_SERVER_URL 再上傳。）

## 本地開發

```
cd worker
npx wrangler dev --port 8787
# 遊戲本機開 ?server=ws://127.0.0.1:8787
```
