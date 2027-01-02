# 2027-01-02 開發交接｜角色工作台與荒唐海灘盃
## 使用者需求
角色與場景畫質升級、動作連貫且可以獨立檢視；新玩法跑酷 + 競速、更多整人機關、互相陷害；保留原有共同水道/主路、分流出場及隨機傳送、獨立攻擊鍵與全身選角。參考與設計見 PARKOUR_DESIGN.md。
## 現在可用的入口
- docs/studio.html：15 位原始角色的實際骨架動作檢視；15 種動作、四種視角、拖曳旋轉、重播、暫停、0.25/1/1.5 倍速、進度軸連續展示。共用 docs/motions.js。
- docs/motion-gallery.jpg：同一實際骨架計算的 15 個關鍵幀，在 Blender 離線渲染供檢視姿勢；**並非即時 WebGL 截圖**。保留原角色材質近似，不能拿它證明遊戲渲染品質。
- docs/parkour.html：四人同跑道（單機玩家 + 三 AI），16 道機關，移動、衝刺、跳、滑鏟、攻擊、肥皂設陷（可能害自己）、左跳越出場回軌或右傳送；有攻擊冷卻、障礙提示、受擊免疫與名次。低欄滑鏟、閘門翻越，踩到彈床加速。現階段只有這一條跑酷賽道；舊滑水道與多人手把玩法保留。
- docs/index.html：加入兩個新入口，原來滑水道遊戲本體未改。
## 工作與驗收
- 先依兩支參考影片的說明及轉錄研究：環境光/材質、角色檢視、動作迭代。Claude Code 已收到需求，但兩次執行未留下可驗證的程式變更；後續由本喵直接接手完成本版，沒有把它冒稱 Claude 的交付。
- 骨架共用原先 15 角色的網格；新增時序、關鍵姿勢插值、過渡、地面接觸修正。15 個動作是工作台可檢視的獨立 clips，並非 15 個已完全對應遊戲指令。
- 渲染工作台採用物理材質的環境反射、程序化柔光棚、接觸影子及 ACES 色調映射；賽道使用日間環境照明、水面、材質、沙灘道具與機關。這是即時原型，不是 AAA 的承諾。臉、服裝幾何、皮膚與角色美術尚未重製。
- node motion-test.js：15 角色 × 15 動作、15525 幀的實際 CPU 骨架/座標檢查。關節有限值、相鄰旋轉角、抽樣地面穿透 < 3 cm；抽樣不能保證所有三角形及動作看起來自然。
- node parkour-test.js：80 個 seed 共320名 AI 完賽；32.30–100.92 秒，16 道機關、4 種傳送結果、攻擊與自陷有效。AI 純規則模擬，不是人工試玩；回起點可能拉長時間，傳終點前可能很快。
- npm test：原水道全套 135 人次完賽 44.3–61.5 秒，原模式回歸通過。
- 雲端瀏覽器無法建立 WebGL context，不能宣稱實際著色器、畫質、手機 FPS、手感、多人手把的新跑酷模式已通過。需要手機或 GPU 裝置驗收。
## 下一步
1. 用工作台確認跑跳滑鏟的實際連貫性，逐幀再修。針對臉部、眼睛、衣服輪廓、材質與鞋/配件優先做一名角色新版資產，固定鏡位前後對照；不是只加濾鏡。
2. 真實試玩跑酷，調整相機、機關預警時間、碰撞及節奏；讓每個機關都具備反制。再做新手把多人版與更多關卡。

### 2027-01-02 — carried-forward parkour selection and input QA
- Race lobby displays the actual selected full-body 3D mesh with idle motion and previous/next navigation; the same Body object is transferred into the race. The published roster/art remains unchanged (the separate private art A/B is not included).
- Jump, slide, attack and soap presses latch until the next simulation tick; releasing early does not drop the press; held steering/boost remain continuous. Rules still enforce cooldown, stun and eligibility; cancellation, blur and hidden-tab events clear input.
- Regression: `node parkour-input-test.js` exercises short taps while steering, cooldown, repeated keydown, cancellation and selection keyboard. `node parkour-test.js`: 80 seeds, 320 finishers; unchanged hazard results.
- Chrome headless isolated profile with WebGL software rendering: 390×844 mobile viewport, full body visible before Start, next selection changes from 阿海 to 小夏, Start shows race controls; attack and soap quick key down/up in a single JS turn both activate their cooldown, no runtime exceptions. This is not physical-phone touch or FPS validation; mobile party multiplayer remains separate.

## 2027-01-02 21:35 台北：A 美術定案，重做跑步／衝刺
使用者否決半寫實 C，選 A 卡通原造型；不使用 C 或 B 的私有模型／貼圖。公開 cast.bin、cast.js、kit/ 保持逐位元原樣。上一版 79678ff 的短按、選角、機關、傳送、AI 競速規則不動。
- docs/gait.js: 僅 MotionPlayer 角色使用 runtime 新增左右踝、腕共4骨；舊 Bone bind 維持、分配權重時保留原父骨權重（新增關節在中立位不改原姿態）。依支撐／擺腿相位求踝目標，雙節腿 IK、腳跟/腳尖滾動、反側擺臂、骨盆和胸口前傾反扭；非步態動作額外骨歸零。從 jog 到 sprint 不重設跑步相位，連續融合參數。實際競速依速度/身高調整週期和支撐比例；縱向支撐腳在 root 真實前移時鎖定，傳送清除錨點。橫向急轉仍未完全做獨立腳底鎖定。
- docs/gait-run.jpg、docs/gait-sprint.jpg 是隔離 Chrome 真實 WebGL A 版每個動作的八個等距相位截圖（攝影機固定），不是 AI 概念圖。studio 速度 1x/.25x 自由切換。舊 motion-gallery.jpg 的跑步衝刺照片不再代表現況。
- 測試：node gait-qa.mjs（15 角色×5 組 3 週期；實際整腳網格最低 .003m、支撐 .005m；平放腳掌的縱向逐幀平均滑移四捨五入至 0.0000m、踝位置誤差最大 .0001m、綁定 IK reach clamp 0；run/sprint 有騰空期、walk 不騰空）；node gait-transition-qa.mjs（15角色×210幀，6.9→7.75→6.9 m/s 實際位置連續移動，支撐腳中段最大逐幀縱向滑移四捨五入至 0.0000m、reach clamps 0、最低 .0032m）。原 225 個動作採樣 15,510 幀仍通過，最差 -.0110m 在阿海 roll（非 gait）。80 種子 320 NPC 完賽及短按測試維持通過。正版 Mac Chrome 隔離 WebGL 軟體 GPU 捕獲 42 側面 + 8 三分之四視角真實畫面；手機尺寸預覽、開賽、短按攻擊，0 JS 例外。未實測物理手機 FPS、觸控、玩家手感；不能稱為完成商用美術/所有姿勢。手部原 A 握拳形狀和固定臉未變。
- 因原 Mac/Cloud 有 private sample 及各代理未合併內容，只從上一個公開 tree 加入以下列出的 gait／studio 檔案，不回寫 C/B，也不覆蓋別的工作。其他機關及跑酷項目依原設計繼續。

### 2027-01-02: All-action motion pass
Preserve A. See `MOTION_REFERENCE.md` for exact source IDs and 15 action recipes; the Agent Sprite Forge 2D review method has been adapted to the live 3D skeleton. Never substitute synthetic contact sheets for real game rendering. Repeat the independent `motion-sample-test.mjs`, `forge-motion-qa.mjs`, gait tests, and visible contact-sheet/playback checks before further changes. Keep walk/run/sprint phase continuous; for one-shots, explicitly time preparation, impact, follow-through and recovery. User expects every action to be checked, not only the gait loops.

### 2027-01-02: Accepted repeat action continuity
An accepted second slide can begin before the previous visual clip ends (0.88 s physics vs 1.04 s visual). Simulation now emits an incrementing action instance when attack, jump, slide, trampoline or vault actually starts; `syncRaceMotion` consumes a new instance once and restarts only same-name one-shots, not idle/gait cycles. No gameplay timing or hit/cooldown changes. `node parkour-motion-test.mjs` verifies the actual A skeleton on the repeat-slide case (0.8833 s → 0.0167 s), no duplicate restart, continuing gait phase and rejected cooldown. All original inputs and 80 seeded races pass; the 362,641 race ticks had identical gameplay state against the prior revision. The existing 15 motion photo sets/rig are unchanged.
