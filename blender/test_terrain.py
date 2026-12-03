import math
import unittest

from terrain import height


class TerrainTest(unittest.TestCase):
    def test_center_is_flat(self):
        for x, y in [(0, 0), (2.9, 0), (0, -2.9), (2, 2)]:
            self.assertEqual(height(x, y), 0.0)

    def test_rim_rises_all_around(self):
        for i in range(36):
            a = math.tau * i / 36
            self.assertTrue(4.0 <= height(18 * math.cos(a), 18 * math.sin(a)) <= 6.0)

    def test_no_sharp_steps(self):
        for i in range(0, 2000):
            r = i * 0.01
            self.assertLess(abs(height(r + 0.01, 0) - height(r, 0)), 0.02)

    def test_deterministic(self):
        self.assertEqual(height(7.3, -4.1), height(7.3, -4.1))


if __name__ == "__main__":
    unittest.main()
