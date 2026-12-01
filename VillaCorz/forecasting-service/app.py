from __future__ import annotations

from datetime import date, timedelta

import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel, Field
from statsmodels.tsa.statespace.sarimax import SARIMAX


app = FastAPI(title="VillaCorz Forecasting Service")

DEFAULT_WEEKEND_MULTIPLIER = 1.22
DEFAULT_HOLIDAY_MULTIPLIER = 1.45
ROBUST_WINDOW_DAYS = 28
MAX_STABILIZING_WEIGHT = 0.9
MAX_FORECAST_HORIZON_DAYS = 730
SARIMAX_MAX_ITERATIONS = 200
MAX_BACKTEST_FOLDS = 8
BACKTEST_LOOKBACK_DAYS = 365
MIN_TRAINING_DAYS = 28
MIN_LONG_WINDOW_TRAINING_DAYS = 365
MIN_MONTH_SAMPLES = 14
MIN_MONTH_ACTIVE_DAYS = 3
MIN_ANNUAL_ACTIVE_DAYS = 30
MIN_YEAR_COVERAGE_MONTHS = 9


class HistoryPoint(BaseModel):
    date: date
    bookings: float = Field(ge=0, allow_inf_nan=False)


class ForecastRequest(BaseModel):
    history: list[HistoryPoint]
    holidays: dict[str, str] = Field(default_factory=dict)
    active_services: int = Field(default=1, ge=1)
    horizon: int = Field(default=30, ge=1, le=MAX_FORECAST_HORIZON_DAYS)
    backtest_days: int = Field(default=14, ge=0, le=90)
    include_holidays: bool = True
    include_weekends: bool = True
    as_of_date: date | None = None


class Multipliers(BaseModel):
    weekend: float
    holiday: float
    long_weekend: float
    dry_season: float
    rainy_season: float
    months: list[float] = Field(min_length=12, max_length=12)


class ForecastPoint(BaseModel):
    date: str
    expected_bookings: float
    expected_occupancy: float
    factor: float
    is_weekend: bool
    is_long_weekend: bool
    season: str
    holiday: str | None = None


class BacktestPoint(BaseModel):
    date: str
    actual_bookings: float
    predicted_bookings: float
    baseline_bookings: float


class BacktestSummary(BaseModel):
    window_days: int
    model: str
    folds: int
    mae: float
    mape: float | None
    wape: float | None
    baseline_model: str
    baseline_mae: float
    baseline_wape: float | None
    points: list[BacktestPoint]


class ForecastResponse(BaseModel):
    model: str
    forecast: list[ForecastPoint]
    backtest: BacktestSummary | None = None
    multipliers: Multipliers


def _is_weekend_day(target: date) -> bool:
    return target.weekday() in (4, 5, 6)


def _is_dry_season(target: date) -> bool:
    return target.month in (12, 1, 2, 3, 4, 5)


def _long_weekend_dates(request: ForecastRequest) -> set[date]:
    if not request.include_holidays:
        return set()

    dates: set[date] = set()
    for holiday_key in request.holidays:
        holiday = date.fromisoformat(holiday_key)
        weekday = holiday.weekday()
        if weekday == 0:
            start, end = holiday - timedelta(days=2), holiday
        elif weekday == 1:
            start, end = holiday - timedelta(days=3), holiday
        elif weekday == 3:
            start, end = holiday, holiday + timedelta(days=3)
        elif weekday == 4:
            start, end = holiday, holiday + timedelta(days=2)
        else:
            continue

        cursor = start
        while cursor <= end:
            dates.add(cursor)
            cursor += timedelta(days=1)

    return dates


def _holiday_name(target: date, request: ForecastRequest) -> str | None:
    if not request.include_holidays:
        return None
    return request.holidays.get(target.isoformat())


def _robust_limit(values: list[float]) -> float:
    if not values:
        return 0.0

    array = np.asarray(values, dtype="float64")
    median = float(np.median(array))
    median_absolute_deviation = float(np.median(np.abs(array - median))) * 1.4826
    scale = (
        median_absolute_deviation
        if median_absolute_deviation > 0
        else float(np.std(array))
    )
    return max(2.0, median + 2.5 * scale)


def _stabilized_values(values: list[float]) -> list[float]:
    limit = _robust_limit(values)
    return [min(max(0.0, value), limit) for value in values]


def _robust_level(values: list[float]) -> float:
    window = values[-ROBUST_WINDOW_DAYS:] if values else []
    if not window:
        return 0.0
    return float(np.mean(window))


def _stabilizing_weight(values: list[float]) -> float:
    if not values:
        return 0.0

    limit = _robust_limit(values)
    zero_share = sum(value <= 0 for value in values) / len(values)
    outlier_share = sum(value > limit for value in values) / len(values)
    if zero_share < 0.2 and outlier_share < 0.02:
        return 0.15

    return min(MAX_STABILIZING_WEIGHT, 0.5 + 5 * outlier_share)


def _learned_ratio(
    points: list[tuple[date, float]],
    predicate,
    default: float,
    minimum_samples: int,
    lower: float,
    upper: float,
) -> float:
    selected = [value for day, value in points if predicate(day)]
    if len(selected) < minimum_samples:
        return default

    baseline = [value for day, value in points if not predicate(day)]
    if not baseline:
        return default

    selected_mean = sum(selected) / len(selected)
    baseline_mean = sum(baseline) / len(baseline)
    if baseline_mean <= 0:
        if selected_mean > 0:
            return upper
        return default

    raw_ratio = selected_mean / baseline_mean
    confidence = len(selected) / (len(selected) + 4)
    multiplier = 1.0 + (raw_ratio - 1.0) * confidence

    return round(min(upper, max(lower, multiplier)), 2)


def _learn_multipliers(
    history: list[HistoryPoint],
    request: ForecastRequest,
) -> Multipliers:
    raw_values = [max(0.0, float(point.bookings)) for point in history]
    values = [
        (point.date, stabilized)
        for point, stabilized in zip(history, _stabilized_values(raw_values))
    ]

    weekend = _learned_ratio(
        values,
        _is_weekend_day,
        DEFAULT_WEEKEND_MULTIPLIER,
        minimum_samples=6,
        lower=0.8,
        upper=1.6,
    )

    weekdays = [(day, value) for day, value in values if not _is_weekend_day(day)]
    holiday = _learned_ratio(
        weekdays,
        lambda day: _holiday_name(day, request) is not None,
        DEFAULT_HOLIDAY_MULTIPLIER,
        minimum_samples=2,
        lower=0.9,
        upper=2.0,
    )

    long_weekend_dates = _long_weekend_dates(request)
    adjusted_points = []
    for day, value in values:
        divisor = 1.0
        if request.include_weekends and _is_weekend_day(day):
            divisor *= weekend
        if _holiday_name(day, request) is not None:
            divisor *= holiday
        adjusted_points.append((day, value / divisor))

    long_weekend = _learned_ratio(
        adjusted_points,
        lambda day: day in long_weekend_dates,
        1.0,
        minimum_samples=6,
        lower=0.8,
        upper=1.6,
    )
    annual_points = [
        (day, value / long_weekend if day in long_weekend_dates else value)
        for day, value in adjusted_points
    ]
    months = _learn_month_multipliers(annual_points)
    dry_season = sum(months[month - 1] for month in (12, 1, 2, 3, 4, 5)) / 6
    rainy_season = sum(months[month - 1] for month in (6, 7, 8, 9, 10, 11)) / 6

    return Multipliers(
        weekend=weekend,
        holiday=holiday,
        long_weekend=long_weekend,
        dry_season=round(dry_season, 2),
        rainy_season=round(rainy_season, 2),
        months=months,
    )


def _learn_month_multipliers(points: list[tuple[date, float]]) -> list[float]:
    values_by_year: dict[int, dict[int, list[float]]] = {}
    for day, value in points:
        values_by_year.setdefault(day.year, {}).setdefault(day.month, []).append(value)

    month_ratios: dict[int, list[tuple[float, int]]] = {
        month: [] for month in range(1, 13)
    }
    for months in values_by_year.values():
        covered = {
            month: values
            for month, values in months.items()
            if len(values) >= MIN_MONTH_SAMPLES
        }
        if len(covered) < MIN_YEAR_COVERAGE_MONTHS:
            continue

        year_values = [value for values in months.values() for value in values]
        if sum(value > 0 for value in year_values) < MIN_ANNUAL_ACTIVE_DAYS:
            continue

        year_mean = sum(year_values) / len(year_values)
        if year_mean <= 0:
            continue

        for month, values in covered.items():
            if sum(value > 0 for value in values) < MIN_MONTH_ACTIVE_DAYS:
                continue

            month_mean = sum(values) / len(values)
            month_ratios[month].append((month_mean / year_mean, len(values)))

    multipliers = [1.0] * 12
    sample_counts = [0] * 12
    for month, samples in month_ratios.items():
        sample_count = sum(count for _, count in samples)
        if sample_count < MIN_MONTH_SAMPLES:
            continue

        raw_ratio = sum(ratio * count for ratio, count in samples) / sample_count
        confidence = sample_count / (sample_count + 60)
        multipliers[month - 1] = 1.0 + (raw_ratio - 1.0) * confidence
        sample_counts[month - 1] = sample_count

    supported_months = [
        month_index
        for month_index, count in enumerate(sample_counts)
        if count > 0
    ]
    if supported_months:
        total_samples = sum(sample_counts[index] for index in supported_months)
        weighted_mean = sum(
            multipliers[index] * sample_counts[index]
            for index in supported_months
        ) / total_samples
        if weighted_mean > 0:
            for index in supported_months:
                multipliers[index] /= weighted_mean

    return [
        round(min(1.35, max(0.75, multiplier)), 2)
        for multiplier in multipliers
    ]


def _as_of(request: ForecastRequest, history: list[HistoryPoint]) -> date:
    if request.as_of_date is not None:
        return request.as_of_date
    if history:
        return max(point.date for point in history)
    return date.today()


def _complete_history(
    history: list[HistoryPoint],
    through_date: date | None = None,
) -> list[HistoryPoint]:
    if not history:
        return []

    by_date = {point.date: max(0.0, float(point.bookings)) for point in history}
    start = min(by_date)
    end = through_date if through_date is not None else max(by_date)
    completed: list[HistoryPoint] = []
    cursor = start
    while cursor <= end:
        completed.append(
            HistoryPoint(date=cursor, bookings=by_date.get(cursor, 0.0))
        )
        cursor += timedelta(days=1)
    return completed


def _continuous_series(history: list[HistoryPoint]) -> list[float]:
    if not history:
        return [0.0] * 90

    by_date = {point.date: float(point.bookings) for point in history}
    start = min(by_date)
    end = max(by_date)
    values: list[float] = []
    cursor = start
    while cursor <= end:
        values.append(by_date.get(cursor, 0.0))
        cursor += timedelta(days=1)
    return values


def _seasonal_naive(values: list[float], horizon: int) -> list[float]:
    result: list[float] = []
    n = len(values)
    for step in range(1, horizon + 1):
        target_index = n + step - 1
        weekday = target_index % 7
        samples = [values[i] for i in range(n) if i % 7 == weekday]
        samples = samples[-4:]
        result.append(float(sum(samples) / len(samples)) if samples else 0.0)
    return result


def _normalized_continuous_series(
    points: list[HistoryPoint],
    request: ForecastRequest,
    multipliers: Multipliers,
    through_date: date | None = None,
) -> list[float]:
    if not points:
        return [0.0] * 90

    by_date = {point.date: max(0.0, float(point.bookings)) for point in points}
    start = min(by_date)
    end = min(max(by_date), through_date) if through_date is not None else max(by_date)
    long_weekend_dates = _long_weekend_dates(request)
    values: list[float] = []
    cursor = start
    while cursor <= end:
        raw = by_date.get(cursor, 0.0)
        multiplier, _, _, _, _ = _demand_multiplier(
            cursor, request, multipliers, long_weekend_dates
        )
        if multiplier and multiplier > 0:
            raw = raw / multiplier
        values.append(max(0.0, float(raw)))
        cursor += timedelta(days=1)
    return values


def _predict(values: list[float], horizon: int) -> list[float]:
    stabilized = _stabilized_values(values)
    series = pd.Series(stabilized, dtype="float64")
    model = SARIMAX(
        series,
        order=(1, 1, 1),
        seasonal_order=(1, 0, 1, 7),
        enforce_stationarity=False,
        enforce_invertibility=False,
    )
    fitted = model.fit(disp=False, maxiter=SARIMAX_MAX_ITERATIONS)
    convergence = getattr(fitted, "mle_retvals", None)
    if isinstance(convergence, dict):
        converged = convergence.get("converged")
        if converged is not None and not bool(converged):
            raise RuntimeError("SARIMAX optimization did not converge")

    predicted = np.asarray(fitted.forecast(steps=horizon), dtype="float64")
    if predicted.size != horizon or not np.isfinite(predicted).all():
        raise RuntimeError("SARIMAX returned an invalid forecast")



    level = _robust_level(stabilized)
    weight = _stabilizing_weight(values)
    adjusted = predicted * (1.0 - weight) + level * weight

    if stabilized:
        zero_share = sum(value <= 0 for value in stabilized) / len(stabilized)
        forecast_mean = float(np.mean(adjusted))
        if zero_share > 0.5 and forecast_mean > 0:
            adjusted = adjusted * min(4.0, max(1.0, 1.0 / forecast_mean))

    return [max(0.0, float(value)) for value in adjusted]


def _demand_multiplier(
    target: date,
    request: ForecastRequest,
    multipliers: Multipliers,
    long_weekend_dates: set[date] | None = None,
) -> tuple[float, bool, str | None, bool, str]:
    is_weekend = request.include_weekends and _is_weekend_day(target)
    holiday = _holiday_name(target, request)
    is_long_weekend = target in (
        long_weekend_dates
        if long_weekend_dates is not None
        else _long_weekend_dates(request)
    )
    season = "dry" if _is_dry_season(target) else "rainy"

    multiplier = 1.0
    if is_weekend:
        multiplier *= multipliers.weekend
    if holiday:
        multiplier *= multipliers.holiday
    if is_long_weekend:
        multiplier *= multipliers.long_weekend
    multiplier *= multipliers.months[target.month - 1]

    return multiplier, is_weekend, holiday, is_long_weekend, season


def _backtest(history: list[HistoryPoint], request: ForecastRequest) -> BacktestSummary | None:
    days = request.backtest_days
    minimum_training_days = (
        MIN_LONG_WINDOW_TRAINING_DAYS
        if days >= 60
        else MIN_TRAINING_DAYS
    )
    today = _as_of(request, history)
    usable = _complete_history(
        [point for point in history if point.date < today],
    )
    if days <= 0 or len(usable) <= days + minimum_training_days:
        return None

    latest_start = len(usable) - days
    earliest_start = max(
        minimum_training_days,
        latest_start - BACKTEST_LOOKBACK_DAYS,
    )
    span = latest_start - earliest_start
    fold_count = min(
        MAX_BACKTEST_FOLDS,
        max(2, span // max(30, days) + 1),
    )
    fold_starts = sorted({
        round(earliest_start + span * index / max(1, fold_count - 1))
        for index in range(fold_count)
    })

    absolute_errors: list[float] = []
    baseline_errors: list[float] = []
    percentage_errors: list[float] = []
    actual_total = 0.0
    long_weekend_dates = _long_weekend_dates(request)
    latest_points: list[BacktestPoint] = []
    completed_folds = 0

    for start_index in fold_starts:
        train = usable[:start_index]
        holdout = usable[start_index : start_index + days]
        if len(train) < minimum_training_days or len(holdout) != days:
            continue

        multipliers = _learn_multipliers(train, request)
        values = _normalized_continuous_series(train, request, multipliers)
        predicted = _predict(values, days)
        baseline = _seasonal_naive(values, days)
        last_date = train[-1].date
        fold_points: list[BacktestPoint] = []

        for offset, (base, baseline_base, actual_point) in enumerate(
            zip(predicted, baseline, holdout),
            start=1,
        ):
            target = last_date + timedelta(days=offset)
            multiplier, _, _, _, _ = _demand_multiplier(
                target, request, multipliers, long_weekend_dates
            )
            predicted_bookings = max(0.0, base * multiplier)
            baseline_bookings = max(0.0, baseline_base * multiplier)
            actual_bookings = max(0.0, float(actual_point.bookings))
            error = abs(predicted_bookings - actual_bookings)
            baseline_error = abs(baseline_bookings - actual_bookings)
            absolute_errors.append(error)
            baseline_errors.append(baseline_error)
            actual_total += actual_bookings
            if actual_bookings > 0:
                percentage_errors.append((error / actual_bookings) * 100)

            fold_points.append(
                BacktestPoint(
                    date=target.isoformat(),
                    actual_bookings=round(actual_bookings, 1),
                    predicted_bookings=round(predicted_bookings, 1),
                    baseline_bookings=round(baseline_bookings, 1),
                )
            )

        if fold_points:
            latest_points = fold_points
            completed_folds += 1

    if not absolute_errors:
        return None

    error_total = sum(absolute_errors)
    mae = sum(absolute_errors) / len(absolute_errors)
    baseline_mae = sum(baseline_errors) / len(baseline_errors)
    mape = sum(percentage_errors) / len(percentage_errors) if percentage_errors else None
    wape = (error_total / actual_total) * 100 if actual_total > 0 else None
    baseline_wape = (
        sum(baseline_errors) / actual_total * 100
        if actual_total > 0
        else None
    )

    return BacktestSummary(
        window_days=days,
        model="sarimax",
        folds=completed_folds,
        mae=round(mae, 2),
        mape=round(mape, 1) if mape is not None else None,
        wape=round(wape, 1) if wape is not None else None,
        baseline_model="weekday_seasonal_naive",
        baseline_mae=round(baseline_mae, 2),
        baseline_wape=round(baseline_wape, 1) if baseline_wape is not None else None,
        points=latest_points,
    )


@app.get("/health")
def health() -> dict[str, object]:
    return {"ok": True, "model": "sarimax"}


@app.post("/forecast", response_model=ForecastResponse)
def forecast(request: ForecastRequest) -> ForecastResponse:
    as_of = _as_of(request, request.history)
    history = _complete_history(
        [point for point in request.history if point.date <= as_of],
        as_of,
    )
    multipliers = _learn_multipliers(history, request)
    values = _normalized_continuous_series(
        history,
        request,
        multipliers,
        through_date=as_of,
    )
    predicted = _predict(values, request.horizon)
    backtest = _backtest(history, request)
    model = "sarimax"
    if backtest is not None and backtest.baseline_mae < backtest.mae:
        predicted = _seasonal_naive(values, request.horizon)
        model = "weekday_seasonal_naive"

    last_date = as_of

    points: list[ForecastPoint] = []
    long_weekend_dates = _long_weekend_dates(request)
    for offset, base in enumerate(predicted, start=1):
        target = last_date + timedelta(days=offset)
        multiplier, is_weekend, holiday, is_long_weekend, season = _demand_multiplier(
            target, request, multipliers, long_weekend_dates
        )

        expected_bookings = base * multiplier
        occupancy = min(
            100.0,
            max(0.0, (expected_bookings / request.active_services) * 100.0),
        )

        points.append(
            ForecastPoint(
                date=target.isoformat(),
                expected_bookings=round(expected_bookings, 1),
                expected_occupancy=round(occupancy, 1),
                factor=round(multiplier, 2),
                is_weekend=is_weekend,
                is_long_weekend=is_long_weekend,
                season=season,
                holiday=holiday,
            )
        )

    return ForecastResponse(
        model=model,
        forecast=points,
        backtest=backtest,
        multipliers=multipliers,
    )
