import unittest
from datetime import date, timedelta
from unittest.mock import Mock, patch

import numpy as np

from app import ForecastRequest, _long_weekend_dates, _predict, forecast, health


def build_history(
    end: date,
    days: int,
    value_for,
    holidays: dict[str, str] | None = None,
) -> list[dict]:
    points = []
    for offset in range(days - 1, -1, -1):
        day = end - timedelta(days=offset)
        points.append(
            {
                "date": day,
                "bookings": value_for(day, holidays or {}),
            }
        )
    return points


class SarimaxForecastTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = ForecastRequest(history=[], horizon=3, backtest_days=0)

    def test_forecast_uses_sarimax_even_without_booking_history(self) -> None:
        fitted = Mock()
        fitted.forecast.return_value = np.array([0.0, 0.0, 0.0])

        with patch("app.SARIMAX") as sarimax:
            sarimax.return_value.fit.return_value = fitted

            response = forecast(self.request)

        self.assertEqual(response.model, "sarimax")
        self.assertEqual([point.expected_bookings for point in response.forecast], [0, 0, 0])
        sarimax.assert_called_once()

    def test_sarimax_fit_errors_are_not_replaced_with_a_heuristic(self) -> None:
        with patch("app.SARIMAX") as sarimax:
            sarimax.return_value.fit.side_effect = RuntimeError("model fit failed")

            with self.assertRaisesRegex(RuntimeError, "model fit failed"):
                forecast(self.request)

    def test_sarimax_uses_finite_forecast_when_optimization_does_not_converge(self) -> None:
        fitted = Mock()
        fitted.mle_retvals = {"converged": False}
        fitted.forecast.return_value = np.array([1.0, 2.0, 3.0])
        request = ForecastRequest(
            history=[],
            horizon=3,
            backtest_days=0,
            include_holidays=False,
            include_weekends=False,
            as_of_date=date(2026, 1, 1),
        )

        with patch("app.SARIMAX") as sarimax:
            sarimax.return_value.fit.return_value = fitted

            response = forecast(request)

        self.assertEqual(response.model, "sarimax")
        values = [point.expected_bookings for point in response.forecast]
        self.assertTrue(all(np.isfinite(value) and value > 0 for value in values))

    def test_health_reports_the_required_model(self) -> None:
        self.assertEqual(health(), {"ok": True, "model": "sarimax"})

    def test_weekend_multiplier_is_learned_from_history(self) -> None:
        as_of = date(2026, 2, 15)
        history = build_history(
            as_of - timedelta(days=1),
            70,
            lambda day, _: 20.0 if day.weekday() in (4, 5, 6) else 10.0,
        )
        request = ForecastRequest(
            history=history,
            horizon=10,
            backtest_days=0,
            as_of_date=as_of,
        )

        with patch("app._predict", return_value=[10.0] * 10):
            response = forecast(request)

        self.assertGreater(response.multipliers.weekend, 1.22)
        self.assertLessEqual(response.multipliers.weekend, 1.6)
        weekend_points = [
            point for point in response.forecast if point.is_weekend
        ]
        self.assertTrue(weekend_points)
        self.assertEqual(
            [point.factor for point in weekend_points],
            [response.multipliers.weekend] * len(weekend_points),
        )

    def test_holiday_multiplier_is_learned_from_training_history(self) -> None:
        holidays = {
            "2025-12-25": "Christmas Day",
            "2025-12-30": "Rizal Day",
            "2025-12-31": "New Year's Eve",
            "2026-01-01": "New Year's Day",
        }
        as_of = date(2026, 2, 15)
        history = build_history(
            as_of - timedelta(days=1),
            70,
            lambda day, names: 30.0 if day.isoformat() in names else 10.0,
            holidays,
        )
        request = ForecastRequest(
            history=history,
            horizon=3,
            backtest_days=0,
            holidays=holidays,
            as_of_date=as_of,
        )

        with patch("app._predict", return_value=[10.0] * 3):
            response = forecast(request)

        self.assertGreater(response.multipliers.holiday, 1.45)

    def test_long_weekend_multiplier_is_learned_from_a_year_of_history(self) -> None:
        holidays = {
            "2025-12-25": "Christmas Day",
            "2026-01-01": "New Year's Day",
            "2026-04-09": "Araw ng Kagitingan",
            "2026-05-01": "Labor Day",
        }
        end = date(2026, 11, 30)
        long_weekends = _long_weekend_dates(
            ForecastRequest(history=[], holidays=holidays)
        )
        history = build_history(
            end,
            365,
            lambda day, _: 20.0 if day in long_weekends else 10.0,
            holidays,
        )
        request = ForecastRequest(
            history=history,
            horizon=1,
            backtest_days=0,
            holidays=holidays,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[10.0]):
            response = forecast(request)

        self.assertGreater(response.multipliers.long_weekend, 1.0)

    def test_month_multipliers_do_not_relearn_long_weekend_demand(self) -> None:
        holidays = {
            "2026-01-01": "New Year's Day",
            "2026-05-01": "Labor Day",
            "2026-08-21": "Ninoy Aquino Day",
            "2026-11-30": "Bonifacio Day",
            "2026-12-25": "Christmas Day",
        }
        end = date(2026, 12, 31)
        long_weekends = _long_weekend_dates(
            ForecastRequest(history=[], holidays=holidays)
        )
        history = build_history(
            end,
            365,
            lambda day, _: 20.0 if day in long_weekends else 10.0,
            holidays,
        )
        request = ForecastRequest(
            history=history,
            horizon=1,
            backtest_days=0,
            holidays=holidays,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[10.0]):
            response = forecast(request)

        self.assertGreater(response.multipliers.long_weekend, 1.0)
        self.assertEqual(response.multipliers.months, [1.0] * 12)

    def test_season_multipliers_are_learned_from_a_full_year(self) -> None:
        end = date(2026, 11, 30)
        history = build_history(
            end,
            365,
            lambda day, _: 20.0 if day.month in (12, 1, 2, 3, 4, 5) else 10.0,
        )
        request = ForecastRequest(
            history=history,
            horizon=2,
            backtest_days=0,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[10.0, 10.0]):
            response = forecast(request)

        self.assertGreater(
            response.multipliers.dry_season,
            response.multipliers.rainy_season,
        )
        self.assertEqual(response.forecast[0].season, "dry")
        self.assertAlmostEqual(
            response.forecast[0].factor,
            response.multipliers.months[11],
        )

    def test_month_multipliers_learn_year_normalized_january_to_december_patterns(self) -> None:
        end = date(2026, 12, 31)
        history = build_history(
            end,
            730,
            lambda day, _: (10.0 if day.year == 2025 else 20.0)
            * (1.35 if day.month == 1 else 0.8 if day.month == 7 else 1.0),
        )
        request = ForecastRequest(
            history=history,
            horizon=1,
            backtest_days=0,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[10.0]):
            response = forecast(request)

        months = response.multipliers.months
        self.assertEqual(len(months), 12)
        self.assertGreater(months[0], months[6])
        self.assertTrue(all(0.75 <= multiplier <= 1.35 for multiplier in months))

    def test_month_multipliers_remain_neutral_without_annual_coverage(self) -> None:
        end = date(2026, 4, 30)
        history = build_history(end, 120, lambda day, _: 12.0)
        request = ForecastRequest(
            history=history,
            horizon=1,
            backtest_days=0,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[12.0]):
            response = forecast(request)

        self.assertEqual(response.multipliers.months, [1.0] * 12)

    def test_month_multipliers_remain_neutral_with_sparse_paid_stays(self) -> None:
        end = date(2026, 12, 31)
        active_days = {
            date(2026, 1, 5),
            date(2026, 3, 10),
            date(2026, 6, 15),
            date(2026, 9, 20),
            date(2026, 12, 25),
        }
        history = build_history(
            end,
            365,
            lambda day, _: 10.0 if day in active_days else 0.0,
        )
        request = ForecastRequest(
            history=history,
            horizon=1,
            backtest_days=0,
            as_of_date=end,
        )

        with patch("app._predict", return_value=[1.0]):
            response = forecast(request)

        self.assertEqual(response.multipliers.months, [1.0] * 12)

    def test_long_horizon_anchors_to_cutoff_and_ignores_later_history(self) -> None:
        cutoff = date(2026, 12, 31)
        history = [
            {"date": cutoff - timedelta(days=2), "bookings": 10.0},
            {"date": cutoff + timedelta(days=4), "bookings": 999.0},
        ]
        request = ForecastRequest(
            history=history,
            horizon=730,
            backtest_days=0,
            as_of_date=cutoff,
        )

        with patch("app._predict", return_value=[2.0] * 730) as predict:
            response = forecast(request)

        self.assertEqual(len(response.forecast), 730)
        self.assertEqual(response.forecast[0].date, "2027-01-01")
        self.assertEqual(response.forecast[-1].date, "2028-12-30")
        self.assertEqual(len(predict.call_args.args[0]), 3)

    def test_forecast_marks_holiday_long_weekend_dates(self) -> None:
        request = ForecastRequest(
            history=[],
            horizon=1,
            backtest_days=0,
            holidays={"2026-12-25": "Christmas Day"},
            as_of_date=date(2026, 12, 24),
        )

        with patch("app._predict", return_value=[10.0]):
            response = forecast(request)

        self.assertTrue(response.forecast[0].is_long_weekend)
        self.assertEqual(response.forecast[0].season, "dry")

    def test_backtest_uses_as_of_date_and_ignores_later_history(self) -> None:
        as_of = date(2026, 2, 15)
        history = build_history(as_of, 61, lambda day, _: 10.0)
        request = ForecastRequest(
            history=history,
            horizon=3,
            backtest_days=7,
            as_of_date=as_of,
        )

        with patch("app._predict", return_value=[8.0] * 7) as predict:
            response = forecast(request)

        self.assertIsNotNone(response.backtest)
        self.assertEqual(len(response.backtest.points), 7)
        self.assertEqual(response.backtest.points[-1].date, "2026-02-14")
        self.assertEqual(len(predict.call_args_list[-1].args[0]), 53)
        self.assertLessEqual(max(point.date for point in request.history), as_of)

    def test_long_backtest_windows_require_a_full_year_of_training(self) -> None:
        as_of = date(2026, 12, 31)
        history = build_history(
            as_of - timedelta(days=1),
            700,
            lambda day, _: 10.0,
        )
        request = ForecastRequest(
            history=history,
            horizon=3,
            backtest_days=90,
            as_of_date=as_of,
        )

        with patch(
            "app._predict",
            side_effect=lambda values, horizon: [10.0] * horizon,
        ) as predict:
            response = forecast(request)

        fold_training_lengths = [
            len(call.args[0]) for call in predict.call_args_list[1:]
        ]
        self.assertIsNotNone(response.backtest)
        self.assertGreaterEqual(response.backtest.folds, 2)
        self.assertTrue(fold_training_lengths)
        self.assertTrue(all(length >= 365 for length in fold_training_lengths))
        self.assertLessEqual(len(fold_training_lengths), 3)

    def test_backtest_keeps_mape_and_adds_wape(self) -> None:
        as_of = date(2026, 2, 15)
        history = build_history(as_of - timedelta(days=1), 60, lambda day, _: 10.0)
        request = ForecastRequest(
            history=history,
            horizon=3,
            backtest_days=7,
            as_of_date=as_of,
        )

        with patch("app._predict", return_value=[8.0] * 7):
            response = forecast(request)

        self.assertEqual(response.backtest.mape, 20.0)
        self.assertEqual(response.backtest.wape, 20.0)
        self.assertEqual(response.backtest.mae, 2.0)
        self.assertGreaterEqual(response.backtest.folds, 2)
        self.assertEqual(response.backtest.baseline_model, "weekday_seasonal_naive")
        self.assertEqual(response.backtest.baseline_mae, 0.0)
        self.assertEqual(response.backtest.baseline_wape, 0.0)
        self.assertEqual(response.backtest.points[-1].baseline_bookings, 10.0)
        self.assertEqual(response.model, "weekday_seasonal_naive")
        self.assertTrue(
            all(point.expected_bookings == 10.0 for point in response.forecast)
        )

    def test_recent_spikes_are_shrunk_toward_a_robust_level(self) -> None:
        values = [0.0] * 65 + [5.0] * 5
        fitted = Mock()
        fitted.forecast.return_value = np.array([10.0, 10.0, 10.0])

        with patch("app.SARIMAX") as sarimax:
            sarimax.return_value.fit.return_value = fitted
            predicted = _predict(values, 3)

        self.assertEqual(len(predicted), 3)
        self.assertTrue(all(value <= 2.0 for value in predicted))

    def test_stable_history_keeps_most_of_the_sarimax_signal(self) -> None:
        values = [10.0, 20.0] * 35
        fitted = Mock()
        fitted.forecast.return_value = np.array([20.0, 20.0, 20.0])

        with patch("app.SARIMAX") as sarimax:
            sarimax.return_value.fit.return_value = fitted
            predicted = _predict(values, 3)

        self.assertTrue(all(value >= 16.0 for value in predicted))

    def test_backtest_fills_missing_actual_dates_with_zero_demand(self) -> None:
        as_of = date(2026, 2, 15)
        history = build_history(as_of - timedelta(days=1), 61, lambda day, _: 10.0)
        missing = date(2026, 2, 12)
        history = [point for point in history if point["date"] != missing]
        request = ForecastRequest(
            history=history,
            horizon=3,
            backtest_days=7,
            as_of_date=as_of,
        )

        with patch("app._predict", return_value=[8.0] * 7):
            response = forecast(request)

        self.assertIsNotNone(response.backtest)
        self.assertEqual(len(response.backtest.points), 7)
        actuals_by_date = {
            point.date: point.actual_bookings for point in response.backtest.points
        }
        self.assertEqual(actuals_by_date[missing.isoformat()], 0.0)
        self.assertEqual(response.backtest.points[-1].date, "2026-02-14")


if __name__ == "__main__":
    unittest.main()
