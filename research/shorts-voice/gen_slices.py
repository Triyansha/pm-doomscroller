# Sprite-stack slice sheet for the "shopping agent" robot (sprite-stack skill method: 1:1 isotropic slices,
# z=0 ground .. z=N-1 crown, columns = slices). Front faces +Y (bottom of each slice image).
from PIL import Image
import math
W = H = 32; N = 40
sheet = Image.new("RGBA", (W * N, H), (0, 0, 0, 0))
px = sheet.load()
cx, cy = 15.5, 15.5
def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)
BODY = (233, 228, 214); DARK = (60, 64, 74); VISOR = (24, 30, 40); EYE = (255, 196, 64)
ACC = (234, 106, 52); WHEEL = (40, 42, 48); BASKET = (68, 130, 220)
def rbox(x, y, hx, hy, r):
    dx = max(abs(x - cx) - (hx - r), 0); dy = max(abs(y - cy) - (hy - r), 0)
    return math.hypot(dx, dy) <= r
for z in range(N):
    lit = 0.78 + 0.22 * z / (N - 1)
    for y in range(H):
        for x in range(W):
            c = None
            ex, ey = x + .5, y + .5
            if z < 5:  # wheels: two axles left/right
                for wy in (9.5, 22.5):
                    for wx in (7.5, 24.5):
                        if abs(ey - wy) < 4 and abs(ex - wx) < 2.2 and math.hypot(ey - wy, (z - 2.2) * 1.4) < 4: c = WHEEL
                if 2 <= z < 5 and rbox(ex, ey, 9, 11, 3): c = DARK
            elif z < 22:  # body
                if rbox(ex, ey, 10, 11, 4):
                    c = BODY
                    edge = not rbox(ex, ey, 9, 10, 4)
                    if z in (5, 6): c = ACC
                    elif 12 <= z <= 17 and ey > cy + 6 and abs(ex - cx) < 6: c = BASKET  # front basket panel
                    elif edge: c = shade(BODY, .86)
            elif z < 24:  # neck
                if math.hypot(ex - cx, ey - cy) < 4: c = DARK
            elif z < 35:  # head
                if rbox(ex, ey, 9, 8, 4):
                    c = BODY
                    front = ey > cy + 4.5
                    if front and 26 <= z <= 32 and abs(ex - cx) < 7.5:
                        c = VISOR
                        if 28 <= z <= 30 and (abs(ex - (cx - 3.5)) < 1.6 or abs(ex - (cx + 3.5)) < 1.6): c = EYE
                    elif z == 34: c = shade(BODY, 1.05)
            elif z < N:  # antenna with orange tip
                d = math.hypot(ex - cx, ey - cy)
                if z < N - 2 and d < 1.2: c = DARK
                if z >= N - 3 and d < 2.2: c = ACC
            if c: px[z * W + x, y] = shade(c, lit)
sheet.save("agent_slices.png")
print(sheet.size)
