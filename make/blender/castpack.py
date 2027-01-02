# 把 cast.py 做好的每個人合成遊戲讀的檔案：cast.bin（網格）、kit/cast.webp（十五張臉＋髮絲）、kit/skin.webp（共用皮膚細節）
# 用法：python3 castpack.py 工作資料夾 docs資料夾
import sys, os, re, json, gzip, struct, numpy as np
from PIL import Image
W, OUT = sys.argv[1:3]; HERE = os.path.dirname(os.path.abspath(__file__)); ids = re.findall(r"id: '(\w+)'", open(HERE + '/../../docs/cast.js').read()); os.makedirs(OUT + '/kit', exist_ok=True)
head, chunks, at, atlas = [], [], 0, np.zeros((2048, 2048, 3), np.uint8)
def put(a, t):
    global at
    b = np.asarray(a).astype(t).tobytes(); b += bytes(-len(b) % 4); chunks.append(b); s = at; at += len(b); return [s, int(np.size(a))]
delta = lambda a, k: np.r_[a[:k], a[k:] - a[:-k]]
for i, n in enumerate(ids):
    f = f'{W}/who-{n}.npz'
    if not os.path.exists(f): print('沒有', n); continue
    d = np.load(f); p = np.round(d['pos'] * 16000).astype(int).ravel(); N = len(d['pos']); assert N < 65536, n; x = d['idx'].ravel(); atlas[i // 4 * 512:i // 4 * 512 + 512, i % 4 * 512:i % 4 * 512 + 512] = d['face']
    wrap = lambda a: ((a + 32768) % 65536 - 32768)
    head.append(dict(id=n, n=N, pos=put(wrap(delta(p, 3)), '<i2'), nor=put(np.round(d['nor'] * 127).ravel(), 'i1'), col=put(d['col'].ravel(), 'u1'), mat=put(d['mat'].ravel(), 'u1'), bone=put(d['bone'].ravel(), 'u1'), weight=put(d['weight'].ravel(), 'u1'), uv=put(np.round(np.clip(d['uv'], 0, 1) * 65535).ravel(), '<u2'), idx=put(wrap(delta(x, 1)), '<i2')))
# 髮絲：紅色是明暗，綠色是透明度；四種寬窄，往髮尾變稀
rng = np.random.default_rng(3); S = 512; L, A = np.full((S, S), .5), np.zeros((S, S)); Y = np.arange(S) / S # 0 是髮根（貼圖上緣）
for col in range(4):
    for k in range(95 if col < 2 else 60 if col == 2 else 46):
        x0 = rng.uniform(.06, .94); end = rng.uniform(.55, 1.02) if col else rng.uniform(.75, 1.05); wob = rng.uniform(-.07, .07); ph = rng.uniform(0, 6.3); x = x0 + (.5 - x0) * Y ** 2 * rng.uniform(.0, .45) + wob * np.sin(Y * rng.uniform(2, 5) + ph) * Y * (1 if col < 3 else 2.2); w = rng.uniform(1.1, 2.3) * np.clip((end - Y) * 5, 0, 1) ** .6; b = rng.uniform(.18, .95); beg = rng.uniform(0, .3) if col == 3 else 0; end = rng.uniform(.6, 1) if col == 3 else end; cx = np.clip(x, .02, .98) * 128 + col * 128
        for dx in range(-3, 4): px = np.floor(cx).astype(int) + dx; c = np.clip(w - np.abs(px + .5 - cx) + .5, 0, 1) * (Y < end) * (Y > beg); ok = (px >= col * 128 + 1) & (px < col * 128 + 127) & (c > .3); L[np.arange(S)[ok], px[ok]] = b * (1 - .25 * abs(dx) / 3); A[np.arange(S)[ok], px[ok]] = np.maximum(A[np.arange(S)[ok], px[ok]], c[ok])
atlas[1536:, 1536:] = np.stack([L * 255, A * 255, L * 0], -1); Image.fromarray(atlas).save(OUT + '/kit/cast.webp', quality=88, method=6)
if os.path.exists(W + '/skin-m-normal.png'):
    s = np.zeros((1024, 2048, 3), np.uint8)
    for i, g in enumerate('mf'):
        a = np.asarray(Image.open(f'{W}/skin-{g}-normal.png').convert('RGB')).copy(); c = np.asarray(Image.open(f'{W}/skin-{g}-emit.png').convert('L')); bad = (a[..., 2] < 205) | (c == 0); a[bad] = (128, 128, 255); a[..., 2] = np.where(c == 0, 255, c); s[:, i * 1024:i * 1024 + 1024] = a
    Image.fromarray(s).save(OUT + '/kit/skin.webp', quality=92, method=6)
j = json.dumps(head).encode(); j += b' ' * (-(len(j) + 4) % 4); z = gzip.compress(struct.pack('<I', len(j)) + j + b''.join(chunks), 9); open(OUT + '/cast.bin', 'wb').write(z); print(len(head), '位', round(len(z) / 1e6, 2), 'MB', {k: os.path.getsize(f'{OUT}/kit/{k}.webp') // 1000 for k in ('cast', 'skin')})
