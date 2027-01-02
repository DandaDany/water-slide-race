# 滑水道競速

幾個人比賽就有幾條水道，長短快慢都不同，沒人知道哪條最快。鑽隧道、搶道具、把旁邊的人踢下水，三關定勝負。

**直接玩：<https://dandadany.github.io/water-slide-race/>**（手機、電腦都可以，不用安裝）

## 兩種玩法

| | 怎麼開 | 人數 |
|---|---|---|
| 手機單人版 | 打開上面的網址 | 1 人，對 3 個電腦選手 |
| 大螢幕派對版 | 電腦執行下面的指令，手機掃 QR Code 當手把 | 1–4 人，同一個 Wi-Fi |

```bash
npm install
npm start
```

再用電腦打開 <http://localhost:8090>。手機第一次連線會跳出憑證警告，因為憑證是你的電腦自己產生的；選「進階」再繼續就好。

## 操作

- **起跑**：抓著橫桿等倒數。手機直拿是站，倒數完直接跳進水道；手機平放是躺，會先助跑再跳。倒數 3、2、1 時用力搖手機集氣，氣越滿跳得越高、衝得越快。沒有動作感測時用手指：往上滑是站、往下滑是躺、快速亂滑集氣。
- **閃躲**：慢慢傾斜手機，或手指慢慢左右拖。只在水道裡移動，不會換水道。
- **跳**：手機往上翻一下，或手指往上滑。
- **換水道**：手機大力往左右翻一下，或手指快速左右滑。
- **衝刺**：手機放平，或手指往下拖住。躺下加速，一直燒體力（速度下面那條綠色的）；喝能量飲料補滿。衝刺時轉彎比較鈍。
- **特技**：飛在空中時手機再往上翻一下，或再往上滑。轉完落地加速、補體力、武器加半級；太晚翻會摔。
- **攻擊**：跟別人重疊時頭上會出現 👊，這時上下甩＝踢，左右甩＝打。打中會變慢動作，對方暈倒落後；時速 100 以上直接擊飛出水道。沒打中自己會打滑。
- **武器五級**：空手 → 藍白拖 → 凍鮪魚 → 船槳 → 水球三顆。拿到武器或打中人升一級，摔倒降一級。水球要等前面的人被紅圈鎖定才甩手機丟出去；被鎖定的人可以跳起來躲。
- **加速箭頭**：水道上的黃色箭頭，滑過去就衝一下。常常擺在障礙物旁邊，貼著滑才拿得到。
- **障礙**：都圍著紅白泳圈。每一關主打兩種，一段一段輪流：閃左右、蛇行、找缺口、整排要跳過去。
- **碰撞**：貼著別人側撞會把對方擠開，從後面撞會把前面的人推走。
- **道具**：有人拿著道具站在水道旁，靠過去那一側就拿得到，靠太近會把他一起拉下水。光柱顏色就是種類：紅＝武器、綠＝體力、藍＝衝浪板加速、白＝游泳圈擋一次、黃＝水球桶、紫＝驚喜。黑色光柱是保齡球，不要拿。
- **隧道**：越歪爬得越高，要夠快才上得了天花板。障礙在地上，好東西在上面。
- **視角**：平常從背後看，進隧道、騎水上摩托車、抱到水豚時變第一人稱。
- **終點**：衝過格子門就算完成，飛進水池後直接看成績。
- **震動**：Android 會震。iPhone 的瀏覽器不給網頁震動（iOS 26.5 起連變通方法也擋掉），改用喇叭重低音和閃光。
- **提示字**：每一種只教幾秒，學會就不再出現。想重看就清掉瀏覽器的網站資料。
- **電腦**：空白鍵開始、集氣、跳和特技，← → 閃躲，A／D 換水道；↑ 站 ↓ 躺，比賽中按住 ↓ 衝刺。

## 檔案

- `docs/`：整個遊戲，GitHub Pages 直接發布這個資料夾。`index.html` 是單人版，`party.html` 是大螢幕，`phone.html` 是手把。
- `docs/game.js` 規則、`tracks.js` 賽道、`world.js` 場景與水道、`land.js` 地形與植物、`show.js` 動畫與水花、`body.js` 角色動作、`poses.js` 十五個人各自的姿勢、`lod.js` 遠處自動換簡化模型、`beast.js` 水豚和毛、`kit.js` 載入 Blender 模型、`lens.js` 鏡頭效果（景深、動態模糊、反射、抗鋸齒、調色）、`photo.js` 載入實拍材質、`pad.js` 手機操作。
- `docs/kit/`：在 Blender 做好、烘好貼圖的模型（GLB）。`items` 道具和武器、`beach` 障礙物和水上摩托車、`events` 特殊事件、`scene` 支柱和起點終點、`candy` `sunset` `sky` `ocean` 四個世界的風景（貼圖另外放在同名的 webp，一次只載一個世界）、`arm-*` 章魚腳的皮。
- `make/`：產生模型的程式。水豚 `node make/beast.mjs`，實拍素材 `make/photo.py` 和 `make/rocks.mjs`。
- `make/blender/`：用程式控制 Blender 建模（Blender 5.3，不用開視窗）。最後加 `shots` 只拍照看造型，不烘焙：

```bash
blender -b --factory-startup -P make/blender/events.py -- 輸出資料夾 2048
```

風景一次烘一包（`scene` 用 1024，四個世界用 2048）：

```bash
blender -b --factory-startup -P make/blender/scene.py -- 輸出資料夾 2048 ocean
```

角色分三步：整理人體底模（Blender 官方的 Human Base Meshes v1.4.1，要自己先下載）、捏出十五個人、打包成遊戲讀的檔案。

```bash
blender -b -Y --factory-startup -P make/blender/human.py -- human_base_meshes_bundle.blend 工作資料夾
blender -b --factory-startup -P make/blender/cast.py -- 工作資料夾
python3 make/blender/castpack.py 工作資料夾 docs
```

- `npm test` 跑規則測試；`node sim.js` 看各種打法的勝率。

3D 引擎是 [three.js](https://threejs.org)（MIT 授權，見 `docs/vendor/three-LICENSE.txt`）。天空、地面、岩石、木板等實拍材質來自 [Poly Haven](https://polyhaven.com)（CC0，可自由使用）。人體底模來自 [Blender Human Base Meshes](https://www.blender.org/download/demo-files/)（CC0）。
