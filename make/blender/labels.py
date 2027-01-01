# 印刷圖案：飲料罐、衝浪板、水桶貼紙、旗面、道具小圖。用法：python3 labels.py 工作資料夾 [flags]
import sys, math, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W = sys.argv[1]; FONT = next(f for f in ['/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/System/Library/Fonts/Hiragino Sans GB.ttc'] if os.path.exists(f))
font = lambda s, i=8: (lambda t: t)(ImageFont.truetype(FONT, s, index=i if 'PingFang' in FONT else 0))
def wave(d, y, w, c, amp=40, n=3, h=900, ph=0): d.polygon([(0, y + h)] + [(x, y + amp * math.sin(x / w * math.tau * n + ph)) for x in range(0, w + 8, 8)] + [(w, y + h)], fill=c)
def bolt(d, x, y, s, c): d.polygon([(x + a * s, y + b * s) for a, b in [(.12, -1), (-.55, .12), (-.06, .12), (-.2, 1), (.55, -.22), (.06, -.22), (.38, -1)]], fill=c)
def text(d, xy, t, s, c, stroke=0, sc=None): d.text(xy, t, font=font(s), fill=c, anchor='mm', stroke_width=stroke, stroke_fill=sc)
if 'flags' not in sys.argv:
    # 飲料罐：繞一圈 2048×1024
    k = Image.new('RGB', (2048, 1024), '#0fb04a'); d = ImageDraw.Draw(k)
    for i in range(2048): d.line([(i, 0), (i, 1024)], fill=(int(8 + 22 * (.5 + .5 * math.sin(i / 2048 * math.tau * 2))), int(150 + 60 * (.5 + .5 * math.sin(i / 2048 * math.tau * 2 + .6))), 62))
    wave(d, 700, 2048, '#0a7d3a', 46, 4); wave(d, 770, 2048, '#ffffff', 40, 4, ph=.8); wave(d, 800, 2048, '#0b5fb0', 40, 4, ph=.8)
    for x in (512, 1536): bolt(d, x, 400, 300, '#ffffff'); bolt(d, x, 400, 262, '#ffe11a'); text(d, (x, 905), '浪勁', 150, '#ffffff'); 
    for x in (0, 1024, 2048): text(d, (x, 330), '體力', 210, '#ffffff'); text(d, (x, 520), 'SPLASH ENERGY', 62, '#eaffd0'); text(d, (x, 905), '330 mL', 70, '#ffffff')
    k.save(f'{W}/can.png')
    # 衝浪板：寬 512 高 2048，上面是板頭
    k = Image.new('RGB', (512, 2048), '#f6ecd6'); d = ImageDraw.Draw(k)
    for i, c in enumerate(['#0d4f8b', '#1480c4', '#27b3e0', '#7fd8ea']): d.polygon([(0, 2048), (0, 1250 + i * 120), (512, 900 + i * 120), (512, 2048)], fill=c)
    d.ellipse([86, 430, 426, 770], fill='#ff7a2f'); d.ellipse([116, 460, 396, 740], fill='#ffb52e')
    for i in range(4): d.rectangle([60, 640 + i * 34, 452, 650 + i * 34 + i * 3], fill='#f6ecd6')
    def palm(x, y, s, lean):
        for i in range(60): t = i / 59; r = s * .035 * (1.3 - t * .7); X = x + lean * s * t * t; Y = y - s * t; d.ellipse([X - r, Y - r, X + r, Y + r], fill='#12283f')
        for a in range(-200, 30, 33):
            for i in range(40): t = i / 39; L = s * .5; X = x + lean * s + math.cos(math.radians(a)) * L * t; Y = y - s + math.sin(math.radians(a)) * L * t + L * .55 * t * t; r = s * .05 * math.sin(math.pi * min(1, t * .9 + .1)); d.ellipse([X - r, Y - r * .7, X + r, Y + r * .7], fill='#12283f')
    palm(150, 980, 420, .22); palm(330, 940, 300, .3); wave(d, 1010, 512, '#0d4f8b', 26, 2, 60); wave(d, 1060, 512, '#1480c4', 26, 2, 260, 1)
    d.polygon([(0, 150), (512, 60), (512, 140), (0, 230)], fill='#e5352d'); d.polygon([(0, 260), (512, 170), (512, 195), (0, 285)], fill='#0d4f8b'); text(d, (256, 1600), '浪', 300, '#ffffff'); d.line([(256, 0), (256, 2048)], fill='#8a5a34', width=7)
    k.save(f'{W}/surf.png')
    # 水桶貼紙 1024×512，透明底
    k = Image.new('RGBA', (1024, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(k); d.rounded_rectangle([20, 60, 1004, 452], 190, fill='#ffffff'); d.rounded_rectangle([44, 84, 980, 428], 166, fill='#1480c4'); text(d, (512, 250), '水球 ×3', 230, '#ffffff'); k.save(f'{W}/pail.png')
else:
    # 旗面：六格，每格 256×1024；最後一條灰白給旗杆
    C = [('arm', '#e8251b', '武器'), ('energy', '#14a84a', '體力'), ('surf', '#1478e0', '衝刺'), ('ring', '#ffffff', '護身'), ('pail', '#f5a800', '水球'), ('bowl', '#15161c', '陷阱'), ('ask', '#7a3fd0', '驚喜')]; k = Image.new('RGB', (1920, 1024), '#e6eaed'); d = ImageDraw.Draw(k)
    for i, (n, c, t) in enumerate(C):
        x = i * 256; d.rectangle([x, 0, x + 255, 1024], fill=c); ink = '#1b2c52' if n == 'ring' else '#ffffff'
        if n == 'ring': [d.rectangle([x, y, x + 255, y + 26], fill='#1b2c52') for y in (214, 950)]
        d.ellipse([x + 20, 300, x + 236, 516], fill='#ffffff')
        if n == 'ask': text(d, (x + 128, 408), '？', 190, c)
        else: m = Image.open(f'{W}/icon-{"flip" if n == "arm" else n}.png').resize((188, 188), Image.LANCZOS); k.paste(m, (x + 34, 314), m)
        for j, h in enumerate(t): text(d, (x + 128, 620 + j * 150), h, 150, ink)
    k.save(f'{W}/flags.png')
    S = ['flip', 'tuna', 'oar', 'ball', 'energy', 'surf', 'ring', 'pail', 'bowl']; s = Image.new('RGBA', (960, 384), (0, 0, 0, 0))
    for i, n in enumerate(S): m = Image.open(f'{W}/icon-{n}.png').resize((180, 180), Image.LANCZOS); s.alpha_composite(m, (i % 5 * 192 + 6, i // 5 * 192 + 6))
    s.alpha_composite(Image.open(f'{W}/icon-fist.png').resize((180, 180), Image.LANCZOS), (774, 198)); s.save(f'{W}/icons.png')
