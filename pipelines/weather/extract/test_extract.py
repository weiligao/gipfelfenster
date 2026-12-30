"""Tests of the extractor's choices, without network: python -m unittest discover pipelines/weather/extract"""

import io
import unittest
import urllib.error
from datetime import datetime, timedelta, timezone
from unittest import mock

import numpy as np

from extract import Run, _search, area_max, cells_within, hourly_amount, map_cells, nearest_cells, picture, picture_max, plan_hours

UTC = timezone.utc


class NearestCellsTest(unittest.TestCase):
    # Four cells around (8.0, 46.0); the one at the place itself lies lowest.
    lon = [8.0, 8.001, 7.999, 8.0, 9.0]
    lat = [46.0, 46.0, 46.0, 46.001, 47.0]
    height = [1200, 2100, 1500, 1900, 2000]

    def test_takes_the_nearest_cell_closest_to_the_elevation(self):
        places = [{"lon": 8.0, "lat": 46.0, "elevationM": 2000}]
        self.assertEqual(nearest_cells(self.lon, self.lat, self.height, places), [1])

    def test_takes_the_nearest_cell_without_an_elevation(self):
        places = [{"lon": 8.0, "lat": 46.0, "elevationM": None}]
        self.assertEqual(nearest_cells(self.lon, self.lat, self.height, places), [0])

    def test_never_takes_a_cell_beyond_the_nearest_few(self):
        # The far cell has the right elevation but isn't among the 4 nearest.
        places = [{"lon": 8.0, "lat": 46.0, "elevationM": 2000}]
        self.assertNotEqual(nearest_cells(self.lon, self.lat, self.height, places, neighbors=4), [4])


class CellsWithinTest(unittest.TestCase):
    # At 46° N: 0.03° of latitude is 3.3 km, 0.06° is 6.7 km; 0.05° of longitude is 3.9 km.
    lon = [8.0, 8.0, 8.0, 8.05, 8.2]
    lat = [46.0, 46.03, 46.06, 46.0, 46.0]

    def test_takes_the_cells_within_5_km(self):
        places = [{"lon": 8.0, "lat": 46.0, "elevationM": 2000}]
        self.assertEqual([list(c) for c in cells_within(self.lon, self.lat, places)], [[0, 1, 3]])

    def test_takes_at_least_the_nearest_cell(self):
        places = [{"lon": 8.2, "lat": 46.3, "elevationM": None}]
        self.assertEqual([list(c) for c in cells_within(self.lon, self.lat, places, radius_km=1)], [[2]])


class AreaMaxTest(unittest.TestCase):
    def test_is_the_highest_known_value_of_each_place(self):
        values = np.array([0.0, 2.5, 9999.0, 0.3])
        self.assertEqual(area_max(values, [np.array([0, 1, 2]), np.array([0, 3])], 9999.0), [2.5, 0.3])

    def test_is_missing_when_every_cell_is(self):
        self.assertEqual(area_max(np.array([9999.0, 9999.0]), [np.array([0, 1])], 9999.0), [None])


class MapCellsTest(unittest.TestCase):
    grid = {"west": 6.0, "east": 8.0, "south": 46.0, "north": 48.0, "width": 2, "height": 2}

    def test_goes_row_by_row_from_the_northwest(self):
        lon, lat = [6.5, 7.5, 6.5, 7.5], [46.5, 46.5, 47.5, 47.5]
        self.assertEqual(list(map_cells(lon, lat, self.grid)), [2, 3, 0, 1])

    def test_spaces_the_rows_as_web_mercator_does(self):
        # The middle between 40° and 60° lies at 51.1° in Web Mercator, not at 50°.
        grid = {"west": 6.0, "east": 8.0, "south": 40.0, "north": 60.0, "width": 1, "height": 1}
        self.assertEqual(list(map_cells([7.0, 7.0], [50.0, 51.1], grid)), [1])


class PictureTest(unittest.TestCase):
    def test_has_nan_where_a_value_is_missing(self):
        pixels = picture(np.array([1.5, 9999.0, 3.0]), 9999.0, np.array([2, 1, 0]))
        self.assertEqual((pixels[0], pixels[2], pixels.dtype.str), (3.0, 1.5, "<f4"))
        self.assertTrue(np.isnan(pixels[1]))


class PictureMaxTest(unittest.TestCase):
    def test_spreads_the_highest_value_5_km_around(self):
        # 21 × 21 pixels of about 1 km; the peak is in the middle, and one value is missing.
        grid = {"width": 21, "height": 21, "north": 46.189, "south": 46.0}
        pixels = np.zeros(21 * 21)
        pixels[10 * 21 + 10] = 3.0
        pixels[10 * 21 + 12] = np.nan
        rows = picture_max(pixels, grid).reshape(21, 21)
        self.assertEqual([rows[10, 14], rows[10, 16], rows[6, 10], rows[14, 14]], [3.0, 0.0, 3.0, 0.0])
        self.assertTrue(np.isnan(rows[10, 12]))


class PlanHoursTest(unittest.TestCase):
    t0 = datetime(2026, 12, 19, 0, tzinfo=UTC)

    def test_takes_the_latest_ch1_run_then_ch2(self):
        runs = [Run("ch1", self.t0), Run("ch1", self.t0 + timedelta(hours=3)), Run("ch2", self.t0)]
        hours = plan_hours(runs, self.t0 + timedelta(hours=1), self.t0 + timedelta(hours=120))
        self.assertEqual(len(hours), 120)
        first, fourth, last_ch1, after = hours[0][1], hours[3][1], hours[35][1], hours[36][1]
        self.assertEqual((first.run.model, first.run.ref.hour, first.step), ("ch1", 0, 1))
        # From the fourth hour on, the newer run covers it.
        self.assertEqual((fourth.run.ref.hour, fourth.step), (3, 1))
        self.assertEqual((last_ch1.run.model, last_ch1.step), ("ch1", 33))
        self.assertEqual((after.run.model, after.step), ("ch2", 37))

    def test_stops_at_the_first_hour_no_run_covers(self):
        runs = [Run("ch1", self.t0)]
        hours = plan_hours(runs, self.t0 + timedelta(hours=1), self.t0 + timedelta(hours=50))
        self.assertEqual(len(hours), 33)

    def test_never_uses_a_runs_first_step_or_an_hour_before_it(self):
        runs = [Run("ch2", self.t0)]
        hours = plan_hours(runs, self.t0 - timedelta(hours=2), self.t0 + timedelta(hours=5))
        self.assertEqual([(hour, source.step) for hour, source in hours][0], (self.t0 + timedelta(hours=1), 1))
        self.assertEqual(len(hours), 5)

    def test_starts_at_the_first_hour_a_run_covers(self):
        # A late run: midnight (23:00 UTC) is only in runs too old to read.
        midnight = self.t0 - timedelta(hours=1)
        runs = [Run("ch1", self.t0), Run("ch2", self.t0)]
        hours = plan_hours(runs, midnight, self.t0 + timedelta(hours=10))
        self.assertEqual(hours[0][0], self.t0 + timedelta(hours=1))
        self.assertEqual(len(hours), 10)


class HourlyAmountTest(unittest.TestCase):
    def test_is_the_difference_to_the_hour_before(self):
        self.assertAlmostEqual(hourly_amount(3.5, 1.25), 2.25)

    def test_never_goes_below_zero(self):
        # GRIB packing can make a total a hair smaller than the one before.
        self.assertEqual(hourly_amount(1.0, 1.0001), 0.0)

    def test_stays_missing_when_a_value_is_missing(self):
        self.assertIsNone(hourly_amount(None, 1.0))
        self.assertIsNone(hourly_amount(1.0, None))


class SearchTest(unittest.TestCase):
    unavailable = urllib.error.HTTPError("https://example.org", 503, "Service Unavailable", None, None)

    @mock.patch("extract.time.sleep")
    @mock.patch("extract.urllib.request.urlopen")
    def test_asks_again_when_the_server_fails_for_a_moment(self, urlopen, _sleep):
        urlopen.side_effect = [self.unavailable, io.BytesIO(b'{"features": [1]}')]
        self.assertEqual(_search({}), [1])

    @mock.patch("extract.time.sleep")
    @mock.patch("extract.urllib.request.urlopen")
    def test_fails_when_the_server_keeps_failing(self, urlopen, _sleep):
        urlopen.side_effect = [self.unavailable] * 3
        with self.assertRaises(urllib.error.HTTPError):
            _search({})


if __name__ == "__main__":
    unittest.main()
