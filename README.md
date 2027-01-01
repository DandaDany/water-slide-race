# 滑水道競速

五條水道各有長短、快慢，沒人知道哪條最快。閃障礙、騰空、換水道，三關定勝負。

**直接玩：<https://dandadany.github.io/water-slide-race/>**（手機、電腦都可以，不用安裝）

## 兩種玩法

| | 怎麼開 | 人數 |
|---|---|---|
| 手機單人版 | 打開上面的網址 | 1 人，對 5 個電腦選手 |
| 大螢幕派對版 | 電腦執行下面的指令，手機掃 QR Code 當手把 | 1–4 人，同一個 Wi-Fi |

```bash
npm install
npm start
```

再用電腦打開 <http://localhost:8090>。手機第一次連線會跳出憑證警告，因為憑證是你的電腦自己產生的；選「進階」再繼續就好。

## 操作

- **閃躲**：慢慢傾斜手機，或手指慢慢左右拖。只在水道裡移動，不會換水道。
- **跳**：手機往上翻一下，或手指往上滑。
- **換水道**：手機大力往左右翻一下，或手指快速左右滑。畫面出現綠色箭頭時跳得過去。
- **視角**：預設第一人稱，大廳可改成「身後」；大螢幕的鍵盤玩家按 V 切換。
- **姿勢**：自動。一秒沒動作會躺平加速，一操作就起身。
- **電腦**：空白鍵開始和跳，← → 閃躲，A／D 換水道。

## 檔案

- `docs/`：整個遊戲，GitHub Pages 直接發布這個資料夾。`index.html` 是單人版，`party.html` 是大螢幕，`phone.html` 是手把。
- `docs/game.js` 規則、`tracks.js` 賽道、`world.js` 場景與水道、`land.js` 地形與植物、`show.js` 動畫與水花、`body.js` 角色動作、`pad.js` 手機操作。
- `make/`：產生角色模型的程式。改完執行 `node make/cast.mjs`。
- `npm test` 跑規則測試；`node sim.js` 看各種打法的勝率。

3D 引擎是 [three.js](https://threejs.org)（MIT 授權，見 `docs/vendor/three-LICENSE.txt`）。
