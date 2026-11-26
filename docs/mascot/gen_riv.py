import math
import struct
import sys

BLUE = 0xFF0A6CF0
WHITE = 0xFFFFFFFF
FPS = 60
TAU = math.pi * 2


def varuint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def enc(kind, v):
    if kind == 'u':
        return varuint(int(v))
    if kind == 's':
        b = v.encode()
        return varuint(len(b)) + b
    if kind == 'd':
        return struct.pack('<f', float(v))
    if kind == 'c':
        return struct.pack('<I', v)
    if kind == 'b':
        return bytes([1 if v else 0])
    raise ValueError(kind)


def obj(type_key, *props):
    out = bytearray(varuint(type_key))
    for key, kind, v in props:
        out += varuint(key) + enc(kind, v)
    out += varuint(0)
    return bytes(out)


class Artboard:
    def __init__(self, name, w, h):
        self.parts = [obj(1, (4, 's', name), (7, 'd', w), (8, 'd', h))]
        self.count = 1
        self.tail = []

    def add(self, type_key, parent, *props):
        self.parts.append(obj(type_key, (5, 'u', parent), *props))
        self.count += 1
        return self.count - 1

    def node(self, parent, x, y, *props):
        return self.add(2, parent, (13, 'd', x), (14, 'd', y), *props)

    def shape(self, parent, x=0, y=0):
        return self.add(3, parent, (13, 'd', x), (14, 'd', y))

    def fill(self, shape, color):
        f = self.add(20, shape)
        self.add(18, f, (37, 'c', color))

    def stroke(self, shape, color, width):
        s = self.add(24, shape, (47, 'd', width), (48, 'u', 1), (49, 'u', 1))
        self.add(18, s, (37, 'c', color))

    def rect(self, parent, cx, cy, w, h, r, color):
        s = self.shape(parent, cx, cy)
        self.add(7, s, (20, 'd', w), (21, 'd', h), (31, 'd', r))
        self.fill(s, color)
        return s

    def dot(self, parent, cx, cy, d, color):
        s = self.shape(parent, cx, cy)
        self.add(4, s, (20, 'd', d), (21, 'd', d))
        self.fill(s, color)
        return s

    def glyph(self, parent, *paths):
        s = self.shape(parent)
        for pts in paths:
            p = self.add(16, s, (32, 'b', False))
            for x, y in pts:
                self.add(5, p, (24, 'd', x), (25, 'd', y))
        self.stroke(s, WHITE, 9)
        return s


def animation(name, frames, tracks):
    out = [obj(31, (55, 's', name), (56, 'u', FPS), (57, 'u', frames), (59, 'u', 1))]
    by_obj = {}
    for (target, prop), keys in tracks.items():
        by_obj.setdefault(target, []).append((prop, keys))
    for target, props in by_obj.items():
        out.append(obj(25, (51, 'u', target)))
        for prop, keys in props:
            out.append(obj(26, (53, 'u', prop)))
            for frame, value in keys:
                out.append(obj(30, (67, 'u', frame), (68, 'u', 1), (70, 'd', value)))
    return b''.join(out)


def sampled(fn, frames, step=2):
    keys = [(f, fn(f)) for f in range(0, frames, step)]
    keys.append((frames, fn(0)))
    return keys


def build():
    a = Artboard('Prompt', 200, 200)
    root = a.node(0, 100, 172)
    body = a.node(root, 0, -10)
    face = a.node(body, 1, -59, (16, 'd', 1.14), (17, 'd', 1.14))
    leye = a.node(face, -21, 0)
    reye = a.node(face, 21, 0)
    gt = [(-8, -15), (8, 0), (-8, 15)]
    hat = [(-13, 7), (0, -8), (13, 7)]
    cross = [[(-9, -9), (9, 9)], [(9, -9), (-9, 9)]]
    dash = [(-10, 4), (10, 4)]
    g = {
        'l_gt': a.glyph(leye, gt), 'l_hat': a.glyph(leye, hat), 'l_x': a.glyph(leye, *cross), 'l_dash': a.glyph(leye, dash),
        'r_block': a.rect(reye, 0, 0, 18, 32, 4, WHITE), 'r_hat': a.glyph(reye, hat), 'r_x': a.glyph(reye, *cross),
        'r_dash': a.glyph(reye, dash), 'r_check': a.glyph(reye, [(-13, 1), (-4, 10), (13, -10)]),
    }
    dots = [a.dot(reye, (i - 1) * 14 - 2, 11, 9.6, WHITE) for i in range(3)]
    for i, d in enumerate(dots):
        g['dot%d' % i] = d
    a.rect(body, 0, -59, 152, 118, 34, BLUE)
    foot_l = a.rect(root, -27, -8, 26, 28, 11, BLUE)
    foot_r = a.rect(root, 27, -8, 26, 28, 11, BLUE)

    X, Y, ROT, SX, SY, OP = 13, 14, 15, 16, 17, 18
    shown = {
        'idle': ['l_gt', 'r_block'], 'listen': ['l_gt', 'r_block'], 'working': ['l_gt', 'dot0', 'dot1', 'dot2'],
        'done': ['l_gt', 'r_check'], 'happy': ['l_hat', 'r_hat'], 'oops': ['l_x', 'r_x'], 'sleep': ['l_dash', 'r_dash'],
    }

    def base(mood):
        t = {(g[k], OP): [(0, 1.0 if k in shown[mood] else 0.0)] for k in g}
        t.update({
            (root, X): [(0, 100)], (root, Y): [(0, 172)], (root, ROT): [(0, 0)],
            (body, SX): [(0, 1)], (body, SY): [(0, 1)],
            (face, X): [(0, 1)], (face, Y): [(0, -59)], (face, SY): [(0, 1.14)],
            (foot_l, Y): [(0, -8)], (foot_r, Y): [(0, -8)], (leye, X): [(0, -21)],
        })
        for d in dots:
            t[(d, Y)] = [(0, 11)]
        return t

    def breathe(t, frames, period, amount):
        t[(body, SY)] = sampled(lambda f: 1 + amount * math.sin(TAU * f / period), frames, 4)
        t[(body, SX)] = sampled(lambda f: 1 - amount * 0.6 * math.sin(TAU * f / period), frames, 4)

    def cursor(t, frames, period):
        def lit(f):
            p = f % period
            edge = 4
            on = period * 0.6
            if p < on - edge:
                return 1.0
            if p < on:
                return 1.0 - 0.88 * (p - (on - edge)) / edge
            if p < period - edge:
                return 0.12
            return 0.12 + 0.88 * (p - (period - edge)) / edge
        t[(g['r_block'], OP)] = sampled(lit, frames, 1)

    anims = []

    t = base('idle')
    breathe(t, 408, 204, 0.012)
    cursor(t, 408, 68)
    t[(face, SY)] = sampled(lambda f: 1.14 * (1 - 0.88 * math.sin(math.pi * (f - 150) / 10)) if 150 <= f <= 160 else 1.14, 408, 1)

    def glance(f):
        if 250 <= f < 270:
            return 1 + 5 * (1 - math.cos(math.pi * (f - 250) / 20)) / 2
        if 270 <= f < 320:
            return 6
        if 320 <= f < 340:
            return 1 + 5 * (1 + math.cos(math.pi * (f - 320) / 20)) / 2
        return 1
    t[(face, X)] = sampled(glance, 408, 2)
    anims.append(animation('idle', 408, t))

    t = base('listen')
    breathe(t, 204, 204, 0.012)
    cursor(t, 204, 68)
    t[(root, ROT)] = [(0, math.radians(-5))]
    t[(face, X)] = [(0, -6)]
    t[(face, Y)] = [(0, -56)]
    anims.append(animation('listen', 204, t))

    t = base('working')
    t[(leye, X)] = [(0, -25)]
    t[(foot_l, Y)] = sampled(lambda f: -8 - 3.5 * max(0, math.sin(TAU * f / 36)), 72, 1)
    t[(foot_r, Y)] = sampled(lambda f: -8 - 3.5 * max(0, math.sin(TAU * f / 36 + math.pi)), 72, 1)
    for i, d in enumerate(dots):
        t[(d, Y)] = sampled(lambda f, i=i: 11 - 3.4 * max(0, math.sin(TAU * f / 72 - i * 0.9)), 72, 1)
    breathe(t, 72, 36, 0.006)
    anims.append(animation('working', 72, t))

    t = base('done')
    breathe(t, 204, 204, 0.012)
    t[(root, Y)] = sampled(lambda f: 172 + (4 * math.sin(math.pi * f / 26) if f <= 26 else 0), 204, 1)
    anims.append(animation('done', 204, t))

    t = base('happy')
    t[(root, ROT)] = sampled(lambda f: math.radians(2.4) * math.sin(TAU * f / 90), 90, 2)
    t[(root, Y)] = sampled(lambda f: 172 - 8 * abs(math.sin(math.pi * f / 45)), 90, 1)
    t[(body, SY)] = sampled(lambda f: 1 + 0.035 * math.cos(TAU * f / 45), 90, 1)
    t[(body, SX)] = sampled(lambda f: 1 - 0.02 * math.cos(TAU * f / 45), 90, 1)
    anims.append(animation('happy', 90, t))

    t = base('oops')
    t[(root, X)] = sampled(lambda f: 100 + (7 * math.sin(f / 36 * math.pi * 7) * (1 - f / 36) if f <= 36 else 0), 180, 1)
    breathe(t, 180, 180, 0.01)
    anims.append(animation('oops', 180, t))

    t = base('sleep')
    breathe(t, 312, 312, 0.03)
    t[(root, ROT)] = [(0, math.radians(3))]
    t[(root, Y)] = [(0, 174)]
    t[(face, Y)] = [(0, -56)]
    anims.append(animation('sleep', 312, t))

    moods = ['idle', 'listen', 'working', 'done', 'happy', 'oops', 'sleep']
    first = 3
    sm = [obj(53, (55, 's', 'Mood')), obj(56, (138, 's', 'mood'), (140, 'd', 0)), obj(57, (138, 's', 'Face'))]
    sm.append(obj(62))
    for i in range(len(moods)):
        sm.append(obj(65, (151, 'u', first + i), (158, 'u', 220)))
        sm.append(obj(70, (155, 'u', 0), (156, 'u', 0), (157, 'd', i)))
    sm.append(obj(63))
    sm.append(obj(65, (151, 'u', first)))
    sm.append(obj(64))
    for i in range(len(moods)):
        sm.append(obj(61, (149, 'u', i)))

    header = b'RIVE' + varuint(7) + varuint(0) + varuint(4201) + varuint(0)
    return header + obj(23) + b''.join(a.parts) + b''.join(anims) + b''.join(sm)


if __name__ == '__main__':
    data = build()
    open(sys.argv[1], 'wb').write(data)
    print(len(data), 'bytes')
