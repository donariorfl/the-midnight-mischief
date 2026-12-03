"""Layout of the old stone village on the back rim. Pure math, no bpy."""

import math
import random
from typing import NamedTuple


class House(NamedTuple):
    x: float
    y: float
    w: float
    d: float
    h: float
    yaw: float
    wall: int
    tower: bool


class Window(NamedTuple):
    x: float
    y: float
    lift: float  # height above the house floor
    house: int
    yaw: float
    w: float
    h: float
    arched: bool
    seed: int


# x, y, width, depth, wall height
_PLOTS = [
    (-4.7, 17.6, 1.9, 1.7, 1.5),
    (-2.4, 18.6, 1.6, 1.5, 2.3),
    (-0.6, 16.0, 2.1, 1.8, 1.4),
    (1.9, 18.2, 1.2, 1.2, 4.1),
    (3.7, 16.2, 2.0, 1.7, 2.0),
    (5.9, 18.0, 1.7, 1.6, 1.8),
    (7.5, 15.2, 2.0, 1.8, 1.7),
    (10.3, 15.6, 1.8, 1.7, 1.3),
    (12.0, 12.4, 1.7, 1.6, 1.1),
    (-3.9, 15.0, 1.5, 1.4, 1.0),
    (1.2, 14.6, 1.5, 1.4, 0.95),
]
# Plot numbering starts at 1: plot 0 was the corner house the wolf replaced, and the rest keep their looks.
_FIRST = 1
_TOWER = 4


def houses():
    return [
        House(x, y, w * 1.12, d * 1.12, h * 1.15, -math.atan2(x, y) * 0.75 + (0.42, -0.3, 0.12, -0.46)[i % 4], i % 2, i == _TOWER)
        for i, (x, y, w, d, h) in enumerate(_PLOTS, start=_FIRST)
    ]


def place(house, lx, ly):
    """Local house coordinates (front faces -y) to world x, y."""
    c, s = math.cos(house.yaw), math.sin(house.yaw)
    return house.x + lx * c - ly * s, house.y + lx * s + ly * c


def windows():
    rng = random.Random(1224)
    found = []
    for index, house in enumerate(houses()):
        floors = max(1, int((house.h - 0.15) / 0.62))
        columns = 1 if house.tower else max(2, int(house.w / 0.6))
        # Front face, plus whichever side face turns toward the middle of the valley.
        side = -1.0 if house.x > 0 else 1.0
        faces = [(house.yaw, columns, house.w, None), (house.yaw + side * math.pi / 2, 1, house.d, side)]
        for yaw, count, span, which in faces:
            nx, ny = math.sin(yaw), -math.cos(yaw)
            if nx * -house.x + ny * (-12.0 - house.y) <= 0.15 * math.hypot(house.x, house.y + 12):
                continue
            for floor in range(floors):
                for column in range(count):
                    offset = (column + 0.5) / count * span - span / 2
                    if which is None:
                        x, y = place(house, offset, -house.d / 2)
                    else:
                        x, y = place(house, which * house.w / 2, offset)
                    if rng.random() < 0.12:
                        continue
                    arched = house.tower or rng.random() < 0.3
                    found.append(Window(x, y, 0.38 + floor * 0.62, index, yaw, 0.2, 0.34 if arched else 0.29,
                                        arched, rng.randrange(1, 100_000)))
    return found
