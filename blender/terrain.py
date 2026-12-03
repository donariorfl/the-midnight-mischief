"""Shape of the snow valley. Pure math, no bpy, so it can be tested outside Blender."""

import math

FLAT_RADIUS = 3.0
RIM_RADIUS = 18.0
SIDE_HEIGHT = 5.5
BACK_HEIGHT = 2.4
FRONT_HEIGHT = 1.2
SIDE_RADIUS = 14.0
DRIFT_HEIGHT = 0.6


def _smoothstep(edge0, edge1, value):
    t = min(1.0, max(0.0, (value - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def _drifts(x, y):
    """Soft snow drifts in the range -1..1."""
    return (
        0.5 * math.sin(0.55 * x + 1.3) * math.cos(0.47 * y - 0.8)
        + 0.3 * math.sin(0.9 * (x + y) * 0.7 + 2.1)
        + 0.2 * math.sin(1.3 * x - 0.9 * y)
    )


def height(x, y):
    r = math.hypot(x, y)
    if r <= FLAT_RADIUS:
        return 0.0
    # +y is away from the camera. Sides climb sooner and higher than back and front.
    side = (x / r) ** 2
    low = BACK_HEIGHT if y > 0 else FRONT_HEIGHT
    reach = RIM_RADIUS + (SIDE_RADIUS - RIM_RADIUS) * side
    rim = (low + (SIDE_HEIGHT - low) * side) * _smoothstep(FLAT_RADIUS, reach, r)
    drift = DRIFT_HEIGHT * _smoothstep(FLAT_RADIUS, 8.0, r) * _drifts(x, y)
    return rim + drift
