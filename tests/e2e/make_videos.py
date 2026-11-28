"""テスト用の画像から、カメラの代わりに流す動画（y4m, 1280x720, 2秒）を作る。
- pose_sitting      : 1人（元の写真）
- two_people        : 同じ写真を左右に2つ並べた「2人」の合成（複数人の読み取りを確かめる）
- pose_sitting_move : 1人が横にゆっくり動く（マントがついてくるかを確かめる）
使い方: python3 tests/e2e/make_videos.py
"""
import pathlib
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
out = HERE / 'videos'; out.mkdir(exist_ok=True)
W, H = 1280, 720
src = Image.open(HERE / 'images' / 'pose_sitting.jpg').convert('RGB')

def fit(im, w, h):
    s = min(w / im.width, h / im.height); return im.resize((int(im.width * s), int(im.height * s)))

def write(name, frames):
    with open(out / (name + '.y4m'), 'wb') as f:
        f.write(f'YUV4MPEG2 W{W} H{H} F15:1 Ip A1:1 C420jpeg\n'.encode())
        for fr in frames:
            y, u, v = fr.convert('YCbCr').split()
            f.write(b'FRAME\n' + y.tobytes() + u.resize((W // 2, H // 2)).tobytes() + v.resize((W // 2, H // 2)).tobytes())
    print('video:', name)

# カメラは鏡写しで表示されるので、元の向きに戻すため左右反転して入れる
one = fit(src, W, H).transpose(Image.FLIP_LEFT_RIGHT)
bg = Image.new('RGB', (W, H), (200, 200, 200)); bg.paste(one, ((W - one.width) // 2, (H - one.height) // 2))
write('pose_sitting', [bg] * 30)
half = fit(src, W // 2, H).transpose(Image.FLIP_LEFT_RIGHT)
two = Image.new('RGB', (W, H), (200, 200, 200))
for k in range(2): two.paste(half, (k * W // 2 + (W // 2 - half.width) // 2, (H - half.height) // 2))
write('two_people', [two] * 30)
small = fit(src, W * 0.7, H)
frames = []
for i in range(60):
    fr = Image.new('RGB', (W, H), (200, 200, 200)); fr.paste(small, (int((W - small.width) * (0.5 + 0.4 * __import__('math').sin(i / 60 * 6.283))), (H - small.height) // 2)); frames.append(fr)
write('pose_sitting_move', frames)
