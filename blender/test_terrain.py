import math
import unittest

from terrain import FLAT_RADIUS, height, groundmap, heightmap, rock_instances, rock_layout, rock_top, surface_height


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

    def test_ground_has_mounds(self):
        ring = [height(9 * math.cos(math.tau * i / 90), 9 * math.sin(math.tau * i / 90)) for i in range(90)]
        wiggles = sum(1 for a, b, c in zip(ring, ring[1:], ring[2:]) if (b - a) * (c - b) < 0)
        self.assertGreaterEqual(wiggles, 8)


class RockTest(unittest.TestCase):
    def test_deterministic(self):
        self.assertEqual(rock_layout(), rock_layout())

    def test_ball_area_stays_clear(self):
        for rock in rock_layout():
            self.assertGreater(math.hypot(rock.x, rock.y) - rock.size, FLAT_RADIUS)

    def test_foreground_frames_both_corners(self):
        front = [r for r in rock_layout() if r.y < -4 and r.size >= 1.5]
        self.assertTrue(any(r.x < -4 for r in front))
        self.assertTrue(any(r.x > 4 for r in front))

    def test_foreground_centre_does_not_hide_the_ball(self):
        for rock in rock_layout():
            if abs(rock.x) < 3 and rock.y < -3:
                self.assertLess(rock_top(rock), 1.8)

    def test_foreground_uses_only_the_rounded_scans(self):
        front = [row for row in rock_instances() if row[2] > 4 and abs(row[0]) < 7 and row[3] >= 1.4]
        self.assertTrue(front)
        self.assertTrue(all(row[6] in (0, 2) for row in front))

    def test_no_rock_floats_above_a_slope(self):
        # The footing plane given to the web must stay at or under the real ground all around.
        for rock, row in zip(rock_layout(), rock_instances()):
            nx, ny, nz = row[7:10]
            for i in range(8):
                angle = math.tau * i / 8
                dx, dy = 0.7 * rock.size * math.cos(angle), 0.7 * rock.size * math.sin(angle)
                # three.js z is Blender -y.
                plane = row[1] - (nx * dx + nz * -dy) / ny
                self.assertLessEqual(plane, height(rock.x + dx, rock.y + dy) + 0.02)

    def test_rocks_stand_proud_of_the_ground(self):
        buried = [r for r in rock_layout() if rock_top(r) - height(r.x, r.y) < 0.6 * r.size * r.squash]
        self.assertLess(len(buried), len(rock_layout()) * 0.1)

    def test_groundmap_ignores_rocks(self):
        grid = groundmap(size=41, half=20.0)
        self.assertAlmostEqual(grid[20 * 41 + 38], height(18.0, 0.0), places=2)

    def test_surface_includes_rock_domes(self):
        big = max(rock_layout(), key=lambda r: r.size)
        self.assertGreater(surface_height(big.x, big.y), height(big.x, big.y) + 0.3)

    def test_heightmap_is_in_web_coordinates(self):
        grid = heightmap(size=41, half=20.0)
        self.assertEqual(len(grid), 41 * 41)
        # Row j is three.js z = -20 + j, which is Blender y = -z.
        self.assertAlmostEqual(grid[0 * 41 + 20], surface_height(0.0, 20.0), places=2)
        self.assertAlmostEqual(grid[20 * 41 + 38], surface_height(18.0, 0.0), places=2)


if __name__ == "__main__":
    unittest.main()
