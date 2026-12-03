import math
import unittest

from terrain import height


class TerrainTest(unittest.TestCase):
    def test_center_is_flat(self):
        for x, y in [(0, 0), (2.9, 0), (0, -2.9), (2, 2)]:
            self.assertEqual(height(x, y), 0.0)

    def test_sides_rise_high(self):
        for x in (18, -18):
            self.assertTrue(4.5 <= height(x, 0) <= 6.5)

    def test_back_stays_low_enough_for_sky(self):
        self.assertTrue(1.6 <= height(0, 18) <= 3.2)

    def test_front_stays_out_of_the_camera_view(self):
        for i in range(0, 130):
            self.assertLess(height(0, -i / 10), 1.8)

    def test_every_direction_is_a_bowl(self):
        for i in range(36):
            a = math.tau * i / 36
            self.assertGreater(height(18 * math.cos(a), 18 * math.sin(a)), 0.5)

    def test_no_sharp_steps(self):
        for i in range(0, 2000):
            r = i * 0.01
            self.assertLess(abs(height(r + 0.01, 0) - height(r, 0)), 0.02)

    def test_deterministic(self):
        self.assertEqual(height(7.3, -4.1), height(7.3, -4.1))


if __name__ == "__main__":
    unittest.main()
