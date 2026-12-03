import math
import unittest

from terrain import rock_layout
from village import houses, windows


class VillageTest(unittest.TestCase):
    def test_deterministic(self):
        self.assertEqual(houses(), houses())
        self.assertEqual(windows(), windows())

    def test_village_sits_behind_the_basin(self):
        for h in houses():
            self.assertGreater(h.y, 9.0)
            self.assertLess(math.hypot(h.x, h.y), 19.6)

    def test_moon_stays_uncovered(self):
        self.assertFalse([h for h in houses() if -12 < h.x < -5.5])

    def test_there_is_one_tower_above_the_roofs(self):
        towers = [h for h in houses() if h.tower]
        self.assertEqual(len(towers), 1)
        self.assertGreater(towers[0].h, 1.5 * max(h.h for h in houses() if not h.tower))

    def test_windows_face_the_viewer(self):
        found = windows()
        self.assertTrue(40 <= len(found) <= 160)
        for w in found:
            # Outward normal for yaw is (sin, -cos); the camera is at (0, -12).
            to_camera = (-w.x, -12.0 - w.y)
            self.assertGreater(math.sin(w.yaw) * to_camera[0] - math.cos(w.yaw) * to_camera[1], 0)

    def test_rocks_do_not_grow_through_houses(self):
        for h in houses():
            for rock in rock_layout():
                self.assertGreater(math.hypot(rock.x - h.x, rock.y - h.y), rock.size + 0.5 * min(h.w, h.d))


if __name__ == "__main__":
    unittest.main()
