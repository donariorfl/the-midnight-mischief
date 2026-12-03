"""Shape of the snow valley and where its rocks sit. Pure math, no bpy, so it can be tested outside Blender."""

import math
import random
from typing import NamedTuple

from village import houses

FLAT_RADIUS = 3.0
RIM_RADIUS = 18.0
SIDE_RADIUS = 14.0
SIDE_HEIGHT = 5.5
BACK_HEIGHT = 2.4
FRONT_HEIGHT = 1.0
HALF = 20.0


class Rock(NamedTuple):
    x: float
    y: float
    size: float
    squash: float
    yaw: float
    seed: int


def _smoothstep(edge0, edge1, value):
    t = min(1.0, max(0.0, (value - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _lattice(ix, iy):
    n = (ix * 374761393 + iy * 668265263) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) / 0xFFFFFFFF * 2.0 - 1.0


def _noise(x, y):
    """Smooth value noise in the range -1..1."""
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    ux, uy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    low = _lattice(ix, iy) * (1 - ux) + _lattice(ix + 1, iy) * ux
    high = _lattice(ix, iy + 1) * (1 - ux) + _lattice(ix + 1, iy + 1) * ux
    return low * (1 - uy) + high * uy


def height(x, y):
    r = math.hypot(x, y)
    if r <= FLAT_RADIUS:
        return 0.0
    # +y is away from the camera. Sides climb sooner and higher than back and front.
    side = (x / r) ** 2
    low = BACK_HEIGHT if y > 0 else FRONT_HEIGHT
    reach = RIM_RADIUS + (SIDE_RADIUS - RIM_RADIUS) * side
    rim = (low + (SIDE_HEIGHT - low) * side) * _smoothstep(FLAT_RADIUS, reach, r)
    mounds = 0.7 * _noise(x * 0.33 + 11.3, y * 0.33 + 4.7) * _smoothstep(FLAT_RADIUS, 6.5, r)
    bumps = 0.22 * _noise(x * 0.95 + 3.1, y * 0.95 + 8.9) * _smoothstep(FLAT_RADIUS, 4.5, r)
    return rim + mounds + bumps


# Hand-placed foreground: a ridge along the bottom of the frame, high in the corners, low in the middle.
_FOREGROUND = [
    Rock(-6.4, -5.2, 2.5, 0.74, 0.4, 1),
    Rock(-4.2, -6.2, 1.8, 0.62, 2.1, 2),
    Rock(-2.4, -5.0, 1.75, 0.6, 1.2, 3),
    Rock(0.2, -5.5, 1.5, 0.55, 4.0, 4),
    Rock(2.3, -5.1, 1.7, 0.6, 5.3, 5),
    Rock(-0.9, -6.4, 0.9, 0.6, 2.7, 8),
    Rock(1.4, -6.0, 0.7, 0.7, 0.2, 9),
    Rock(4.4, -6.0, 1.9, 0.62, 0.9, 6),
    Rock(6.5, -5.0, 2.6, 0.72, 3.3, 7),
]


def _blocks_village(x, y, size):
    if y > 8 and -7 < x < 14 and size > 0.75:
        return True
    # The wolf's ridge stays clear (and the rest of the rocks stay where they were).
    if math.hypot(x + 15.4, y - 10.6) < size + 1.258:
        return True
    return any(math.hypot(x - h.x, y - h.y) < size + 0.5 * max(h.w, h.d) + 0.25 for h in houses())


def _scatter(rng, count, near, far, sizes, squash):
    rocks = []
    while len(rocks) < count:
        angle = rng.uniform(0, math.tau)
        radius = math.sqrt(rng.uniform(near * near, far * far))
        x, y = radius * math.cos(angle), radius * math.sin(angle)
        size = rng.uniform(*sizes)
        # Keep the ball area clear and leave the foreground to the hand-placed ridge.
        if radius - size <= FLAT_RADIUS + 0.2 or (y < -3.5 and abs(x) < 8 and size > 0.35) or _blocks_village(x, y, size):
            continue
        rocks.append(Rock(x, y, size, rng.uniform(*squash), rng.uniform(0, math.tau), rng.randrange(1, 10_000)))
    return rocks


def rock_layout():
    rng = random.Random(24)
    return (
        _FOREGROUND
        + _scatter(rng, 26, 8.0, 19.0, (0.9, 2.1), (0.45, 0.75))
        + _scatter(rng, 90, 5.0, 19.0, (0.3, 0.75), (0.45, 0.8))
        + _scatter(rng, 200, 3.4, 17.0, (0.05, 0.2), (0.5, 0.9))
    )


def rock_footing(rock):
    """
    (base height, slope x, slope y): a plane lying on or just under the ground beneath the rock.
    The web tilts the rock onto it, so it neither hovers over a slope nor gets buried in it.
    """
    reach = 0.7 * rock.size
    slope_x = (height(rock.x + reach, rock.y) - height(rock.x - reach, rock.y)) / (2 * reach)
    slope_y = (height(rock.x, rock.y + reach) - height(rock.x, rock.y - reach)) / (2 * reach)
    base = height(rock.x, rock.y)
    for i in range(8):
        dx = reach * math.cos(math.tau * i / 8)
        dy = reach * math.sin(math.tau * i / 8)
        base = min(base, height(rock.x + dx, rock.y + dy) - slope_x * dx - slope_y * dy)
    return base, slope_x, slope_y


def rock_top(rock):
    return rock_footing(rock)[0] + rock.size * rock.squash * 1.45


def surface_height(x, y, rocks=None):
    """Ground including rock domes, used for the cursor light and for where snowflakes land."""
    top = height(x, y)
    for rock in rocks if rocks is not None else rock_layout():
        if rock.size < 0.3:
            continue
        d = math.hypot(x - rock.x, y - rock.y) / rock.size
        if d < 1.0:
            ground = rock_footing(rock)[0]
            top = max(top, ground + (rock_top(rock) - ground) * math.sqrt(1.0 - d * d))
    return top


def heightmap(size=161, half=HALF):
    """Row-major grid in web coordinates: column = x, row = three.js z (Blender y = -z)."""
    rocks = rock_layout()
    step = 2 * half / (size - 1)
    return [
        round(surface_height(-half + i * step, half - j * step, rocks), 3)
        for j in range(size)
        for i in range(size)
    ]


def groundmap(size=161, half=HALF):
    """Same grid as heightmap but bare ground, so snow on rocks can meet the snow around them."""
    step = 2 * half / (size - 1)
    return [round(height(-half + i * step, half - j * step), 3) for j in range(size) for i in range(size)]


def rock_instances():
    """What the web needs to place scanned rocks, in three.js coordinates (y up)."""
    placed = []
    for index, rock in enumerate(rock_layout()):
        variant = 4 if rock.size < 0.3 else (rock.seed + index) % 4
        # The craggy scans look like broken shards up close, so the front row gets the rounded ones.
        if index < len(_FOREGROUND):
            variant = (0, 2)[index % 2]
        base, slope_x, slope_y = rock_footing(rock)
        length = math.sqrt(1 + slope_x * slope_x + slope_y * slope_y)
        # Up vector of the footing plane in three.js axes.
        normal = (-slope_x / length, 1 / length, slope_y / length)
        placed.append([round(v, 3) for v in (rock.x, math.floor(base * 1000) / 1000, -rock.y, rock.size, rock.squash, rock.yaw)]
                      + [variant] + [round(v, 4) for v in normal])
    return placed
