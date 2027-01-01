# 把 Poly Haven 的實拍素材（CC0）打包成遊戲用的小檔。用法：python3 -I make/photo.py 素材資料夾 docs/photo [mat|sky|flora]，不寫就全部做
# 每種材質兩張圖：彩色一張；法線 x、法線 y、粗糙度、高度排成四格灰階，才不會被色度壓縮弄糊
import sys, glob, math, subprocess, tempfile, os
import numpy as np
from PIL import Image
SRC, OUT = sys.argv[1:3]; DO = sys.argv[3:] or ['mat', 'sky', 'flora']
rgb = lambda n, s=1024: np.asarray(Image.open(f'{SRC}/{n}.jpg').convert('RGB').resize((s, s), Image.LANCZOS), np.float32) / 255
def webp(a, name, q, *o):
    a = np.clip(a * 255 + .5, 0, 255).astype(np.uint8); t = tempfile.mktemp('.png'); Image.fromarray(a).save(t); subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', *o, t, '-o', f'{OUT}/{name}.webp'], check=True); os.remove(t); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1000, 'KB')
tiles = lambda name, n, rough, h: webp(np.vstack([np.hstack([n[..., 0], n[..., 1]]), np.hstack([rough, h])]), name + '-n', 60)
def stretch(h): a, b = np.percentile(h, [1, 99]); return np.clip((h - a) / (b - a), 0, 1)
def material(name, src, sat=1, gain=1):
    d, n, arm, h = rgb(src + '.Diffuse'), rgb(src + '.nor_gl'), rgb(src + '.arm'), stretch(rgb(src + '.Displacement')[..., 0]); d = d * (.45 + .55 * arm[..., :1]); g = d.mean(2, keepdims=True); d = np.clip((g + (d - g) * sat) * gain, 0, 1)
    webp(d, name, 78); tiles(name, n, arm[..., 1], h)
def atlas(name, src, rough):
    d, n, r = rgb(src + '_diff_1k'), rgb(src + '_nor_gl_1k'), rgb(rough); r = r[..., 1] if 'arm' in rough else r[..., 0]
    webp(d, name, 82); tiles(name, n, r, np.full_like(r, .5))
for a in [] if 'mat' not in DO else [('grass', 'leafy_grass'), ('moss', 'aerial_grass_rock'), ('sand', 'coast_sand_01'), ('cliff', 'rock_face_03'), ('crag', 'aerial_rocks_02'), ('snow', 'snow_02'), ('mesa', 'sandstone_cracks'), ('reef', 'coral_ground_02'), ('bamboo', 'bamboo_wall'), ('plank', 'weathered_brown_planks'), ('rust', 'rusty_metal_02'), ('palm', 'palm_tree_bark'), ('pine', 'pine_bark')]: material(*a)
for a in [] if 'mat' not in DO else [('rockA', 'rock_moss_set_01', 'rock_moss_set_01_rough_1k'), ('rockB', 'rock_moss_set_02', 'rock_moss_set_02_rough_1k'), ('rockC', 'namaqualand_boulder_03', 'namaqualand_boulder_03_arm_1k')]: atlas(*a)

# ───────── 天空：只留上半，亮度取對數存 8 位元 ─────────
def hdr(p):
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); w = b[i:j].split(); H, W = int(w[1]), int(w[3]); i = j + 1; im = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        i += 4
        for c in range(4):
            x = 0
            while x < W:
                n = b[i]; i += 1
                if n > 128: n -= 128; im[y, x:x + n, c] = b[i]; i += 1
                else: im[y, x:x + n, c] = np.frombuffer(b[i:i + n], np.uint8); i += n
                x += n
    return im[..., :3].astype(np.float32) * np.where(im[..., 3] > 0, np.exp2(im[..., 3].astype(np.float32) - 136), 0)[..., None]
for name, src in [] if 'sky' not in DO else [('sky-day', 'kloofendal_48d_partly_cloudy_puresky'), ('sky-dusk', 'belfast_sunset_puresky'), ('sky-snow', 'table_mountain_1_puresky')]:
    h = hdr(f'{SRC}/{src}.hdr'); H, W, _ = h.shape; L = h @ [.2126, .7152, .0722]; y, x = np.unravel_index(L.argmax(), L.shape); h = np.roll(h, W // 2 - x, 1)[:H // 2 + 8]  # 太陽轉到正中央
    print(name, 'sun elevation', round(90 - 180 * (y + .5) / H, 1)); webp(np.log2(1 + np.minimum(h, 8) * 4) / math.log2(33), name, 97)

if 'flora' not in DO: sys.exit()
# ───────── 樹葉：用實拍的單片葉子和枝條，拼成整簇 ─────────
al = lambda n: np.asarray(Image.open(glob.glob(f'{SRC}/{n}.*')[0]).convert('I'), np.float32)
def load(src, alpha):
    a = al(alpha); a = a / (65535 if a.max() > 255 else 255); return np.dstack([rgb(src + '_diff_1k'), a, rgb(src + '_nor_gl_1k')[..., :2]])
leaves, twig, fern, grass = load('island_tree_01_leaves', 'island_leaves_alpha'), load('fir_tree_01_twig', 'fir_twig_alpha'), load('fern_02', 'fern_02_alpha'), load('grass_medium_01', 'grass_alpha')
N = 2048; A = np.zeros((N, N, 6), np.float32); A[..., 4:] = .5; R = np.random.default_rng(7)
def cut(s, x0, y0, x1, y1):  # 只留最大的那一塊，旁邊的碎屑不要
    p = s[int(y0 * 2):int(y1 * 2), int(x0 * 2):int(x1 * 2)].copy(); m = p[..., 3] > .4; seed = np.zeros_like(m); c = np.argwhere(m); mid = c[np.abs(c - np.array(m.shape) / 2).sum(1).argmin()]; seed[tuple(mid)] = True
    for _ in range(900):
        g = seed.copy(); g[1:] |= seed[:-1]; g[:-1] |= seed[1:]; g[:, 1:] |= seed[:, :-1]; g[:, :-1] |= seed[:, 1:]; g[1:, 1:] |= seed[:-1, :-1]; g[:-1, :-1] |= seed[1:, 1:]; g[1:, :-1] |= seed[:-1, 1:]; g[:-1, 1:] |= seed[1:, :-1]; g &= m
        if (g == seed).all(): break
        seed = g
    p[..., 3] *= seed; r = np.argwhere(seed); a, b = r.min(0), r.max(0) + 1; return p[a[0]:b[0], a[1]:b[1]]
def put(box, p, cx, cy, ang, w, h, tone=1, tint=(1, 1, 1)):
    """p 的根部（底邊中央）放在 (cx,cy)，往 ang 方向長（0 朝上，順時針）"""
    w, h = max(2, int(w)), max(2, int(h)); q = [Image.fromarray(p[..., i]).resize((w, h), Image.BOX if h < p.shape[0] else Image.BICUBIC) for i in range(6)]; S = int(2 * math.hypot(w / 2, h)) + 4; o = []
    for i, im in enumerate(q): c = Image.new('F', (S, S), 0. if i < 4 else .5); c.paste(im, (S // 2 - w // 2, S // 2 - h)); o.append(np.asarray(c.rotate(-ang, Image.BICUBIC)))
    o = np.dstack(o); t = math.radians(-ang); nx, ny = o[..., 4] - .5, o[..., 5] - .5; o[..., 4], o[..., 5] = nx * math.cos(t) - ny * math.sin(t) + .5, nx * math.sin(t) + ny * math.cos(t) + .5; o[..., :3] *= np.array(tint) * tone
    bx, by, bw, bh = box; X, Y = int(cx) - S // 2, int(cy) - S // 2; x0, y0, x1, y1 = max(0, X, 4), max(0, Y, 4), min(bw - 4, X + S), min(bh - 4, Y + S)
    if x1 <= x0 or y1 <= y0: return
    s = o[y0 - Y:y1 - Y, x0 - X:x1 - X]; d = A[by + y0:by + y1, bx + x0:bx + x1]; a = np.clip(s[..., 3:4] * 1.3 - .15, 0, 1); d[..., :3] = d[..., :3] * (1 - a) + s[..., :3] * a; d[..., 4:] = d[..., 4:] * (1 - a) + s[..., 4:] * a; d[..., 3:4] = np.maximum(d[..., 3:4], a)
def line(box, x0, y0, x1, y1, w0, w1, c):
    n = int(math.hypot(x1 - x0, y1 - y0)); yy, xx = np.mgrid[0:box[3], 0:box[2]]; dx, dy = (x1 - x0) / n, (y1 - y0) / n; t = np.clip((xx - x0) * dx + (yy - y0) * dy, 0, n); d = np.hypot(xx - x0 - t * dx, yy - y0 - t * dy); a = np.clip((w0 + (w1 - w0) * t / n) - d + .5, 0, 1)[..., None]; D = A[box[1]:box[1] + box[3], box[0]:box[0] + box[2]]; D[..., :3] = D[..., :3] * (1 - a) + np.array(c) * a; D[..., 3:4] = np.maximum(D[..., 3:4], a)
LV = [cut(leaves, *b) for b in [(6, 8, 76, 206), (84, 6, 174, 202), (262, 22, 336, 188), (352, 8, 424, 214), (4, 318, 96, 508), (108, 292, 186, 510), (212, 306, 292, 510)]]
def cluster(box, n, size, spread, tint):  # 從外往內疊，越上層越亮
    w, h = box[2:]; 
    for i in range(7): a = R.uniform(-1.3, 1.3) * 60; line(box, w / 2, h * .62, w / 2 + math.sin(math.radians(a)) * w * .4, h * .62 - math.cos(math.radians(a)) * h * .42, 5, 2, (.2, .15, .09))
    for i in range(n): k = i / n; a = R.uniform(0, 360); r = math.sqrt(R.uniform(0, 1)) * spread; l = R.uniform(.75, 1.15) * size; p = LV[R.integers(len(LV))]; x = w / 2 + math.sin(math.radians(a)) * r * w / 2; y = h / 2 - math.cos(math.radians(a)) * r * h / 2; b = a + R.uniform(-50, 50); x -= math.sin(math.radians(b)) * l * .55; y += math.cos(math.radians(b)) * l * .55; put(box, p, x, y, b, l * p.shape[1] / p.shape[0] * R.uniform(.55, 1), l, .32 + .75 * k + R.uniform(-.1, .1), tint)
cluster((0, 0, 1024, 1024), 400, 165, .84, (.86, 1.08, .8)); cluster((1024, 1536, 512, 512), 260, 74, .84, (1.02, 1.04, .72))
# 冷杉：一整枝，主幹兩側長出小枝
TW = [cut(twig, *b) for b in [(94, 20, 224, 162), (332, 18, 482, 192), (158, 203, 332, 400), (322, 230, 492, 427)]]; B = (1024, 0, 1024, 1024); line(B, 512, 1020, 512, 60, 9, 3, (.17, .12, .08))
for i in range(40): k = i / 39; y = 990 - k * 860; L = (1 - k) ** .8 * 330 + 120; [put(B, TW[R.integers(4)], 512, y, s * (66 - 26 * k + R.uniform(-9, 9)), L * .62, L, .5 + .5 * k + R.uniform(-.1, .15), (.8, .95, .86)) for s in (-1, 1)]
for i in range(18): k = i / 17; put(B, TW[R.integers(4)], 512 + R.uniform(-60, 60) * (1 - k), 860 - k * 720, R.uniform(-34, 34), 190, 250, .8 + .35 * k, (.85, 1, .88))
# 棕櫚葉：把單片葉拉成細長的小葉，沿著葉軸排開
B = (0, 1024, 512, 1024); S = LV[1]
for i in range(84): k = i / 83; y = 1000 - k * 930; L = 262 * math.sin(math.pi * min(1, k * .82 + .18)) ** .55; [put(B, S, 256, y, s * (64 - 38 * k + R.uniform(-5, 5)), R.uniform(15, 21), L, .6 + .4 * R.uniform() + .15 * k, (.95, 1.08, .6)) for s in (-1, 1)]
line(B, 256, 1022, 256, 50, 7, 2.5, (.42, .42, .2))
FN = [cut(fern, *b) for b in [(42, 52, 124, 490), (156, 8, 236, 392)]]
for i, p in enumerate(FN): put((512 + 256 * i, 1024, 256, 1024), p, 128, 1018, 0, 236, 1006, 1.25, (1, 1.05, .8))
# 草叢：五叢實拍的草疊成兩種
GT = [cut(grass, *b) for b in [(98, 378, 258, 457), (298, 384, 408, 442), (12, 446, 102, 510), (118, 450, 256, 510), (302, 446, 394, 510)]]
for j, (bx, by) in enumerate([(1024, 1024), (1536, 1024), (1536, 1536)]):
    for i in range(26): k = i / 25; p = GT[R.integers(5)]; w = R.uniform(190, 330); put((bx, by, 512, 512), p, 256 + R.uniform(-130, 130) * (1 - k * .4), 508, R.uniform(-16, 16), w, R.uniform(260, 470) * (1 - .3 * k), .62 + .5 * k, [(1, 1.06, .72), (1.1, 1.02, .66), (1.5, 1.2, .74)][j])
# 透明處填上附近的顏色，縮小時邊緣才不會發黑
a = A[..., 3:4]; c, w = A[..., :3] * a, a.copy(); fill = np.zeros_like(c); got = np.zeros_like(a); s = 1
while s <= 256:
    f = lambda v: np.asarray([np.asarray(Image.fromarray(v[..., i]).resize((N // s, N // s), Image.BOX).resize((N, N), Image.BILINEAR)) for i in range(v.shape[2])]).transpose(1, 2, 0)
    q, u = f(c), f(w); m = (got < .5) & (u > .004); fill = np.where(m, q / np.maximum(u, 1e-4), fill); got = np.where(m, 1, got); s *= 2
A[..., :3] = np.where(a > .6, A[..., :3], fill); webp(A[..., :4], 'flora', 80, '-exact', '-alpha_q', '90'); webp(np.hstack([A[..., 4], A[..., 5]])[::2, ::2], 'flora-n', 70)
