"""Sentinel-2 time-series crop classifier trained from farmer-confirmed farms.

The classifier deliberately returns an unavailable / untrained state when it cannot
read real Earth Engine observations or lacks representative labeled farms. It never
uses the crop selected for the farm being predicted as its own answer.
"""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from app.core.config import settings

_REFLECTANCE_BANDS = ["B2", "B3", "B4", "B5", "B6", "B7", "B8", "B8A", "B11", "B12"]
_INDEX_BANDS = ["NDVI", "NDRE", "NDMI"]
_FEATURES_PER_PERIOD = _REFLECTANCE_BANDS + _INDEX_BANDS
_PERIODS = 12
_SIGNATURE_CACHE: dict[tuple[str, str, str], list[float]] = {}


def _earth_engine():
    """Initialize EE lazily so the rest of the API works without EE credentials."""
    try:
        import ee
        from google.oauth2 import service_account
    except ImportError as exc:
        raise RuntimeError("Earth Engine dependencies are not installed. Install backend requirements.") from exc

    if not settings.GEE_PROJECT_ID:
        raise RuntimeError("Set GEE_PROJECT_ID to a registered Google Earth Engine Cloud project.")

    key_file = settings.GEE_SERVICE_ACCOUNT_KEY_FILE
    if key_file:
        key_path = Path(key_file).expanduser()
        if not key_path.is_file():
            raise RuntimeError("GEE_SERVICE_ACCOUNT_KEY_FILE does not point to a readable key file.")
        credentials = service_account.Credentials.from_service_account_file(
            str(key_path), scopes=["https://www.googleapis.com/auth/cloud-platform"]
        )
    elif (
        settings.GEE_SERVICE_ACCOUNT
        and settings.GEE_PRIVATE_KEY
        and "..." not in settings.GEE_PRIVATE_KEY
        and "PRIVATE KEY" in settings.GEE_PRIVATE_KEY
    ):
        key_data = settings.GEE_PRIVATE_KEY.replace("\\n", "\n")
        credentials = service_account.Credentials.from_service_account_info(
            {
                "type": "service_account",
                "client_email": settings.GEE_SERVICE_ACCOUNT,
                "private_key": key_data,
                "token_uri": "https://oauth2.googleapis.com/token",
            },
            scopes=["https://www.googleapis.com/auth/cloud-platform"],
        )
    else:
        # Supports earthengine authenticate on a developer machine without
        # storing a service-account private key in the project.
        credentials = None

    ee.Initialize(credentials=credentials, project=settings.GEE_PROJECT_ID)
    return ee


def _geometry(ee, geojson: dict[str, Any]):
    if geojson.get("type") == "Feature":
        geojson = geojson.get("geometry") or {}
    if geojson.get("type") not in ("Polygon", "MultiPolygon"):
        raise RuntimeError("Farm boundary must be a GeoJSON Polygon or MultiPolygon.")
    return ee.Geometry(geojson)


def extract_signature(boundary_geojson: dict[str, Any], sowing_date: date) -> list[float]:
    """Return 12 relative 30-day Sentinel-2 composites of bands and vegetation indices."""
    ee = _earth_engine()
    geometry = _geometry(ee, boundary_geojson)
    start = sowing_date
    end = start + timedelta(days=365)
    collection = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geometry)
        .filterDate(start.isoformat(), end.isoformat())
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 70))
    )

    def prepare(image):
        scl = image.select("SCL")
        clear = scl.neq(3).And(scl.neq(8)).And(scl.neq(9)).And(scl.neq(10)).And(scl.neq(11))
        reflectance = image.select(_REFLECTANCE_BANDS).multiply(0.0001).updateMask(clear)
        ndvi = reflectance.normalizedDifference(["B8", "B4"]).rename("NDVI")
        ndre = reflectance.normalizedDifference(["B8", "B5"]).rename("NDRE")
        ndmi = reflectance.normalizedDifference(["B8", "B11"]).rename("NDMI")
        return reflectance.addBands([ndvi, ndre, ndmi]).copyProperties(image, ["system:time_start"])

    prepared = collection.map(prepare)
    composites = []
    for period in range(_PERIODS):
        period_start = start + timedelta(days=period * 30)
        period_end = min(start + timedelta(days=(period + 1) * 30), end)
        composite = prepared.filterDate(period_start.isoformat(), period_end.isoformat()).median()
        composites.append(composite.rename([f"p{period}_{band}" for band in _FEATURES_PER_PERIOD]))

    combined = ee.Image.cat(composites)
    values = combined.reduceRegion(
        reducer=ee.Reducer.mean(), geometry=geometry, scale=20, maxPixels=10_000_000, tileScale=4
    ).getInfo()
    if not values or all(value is None for value in values.values()):
        raise RuntimeError("No usable cloud-masked Sentinel-2 pixels were found for this farm and sowing year.")

    # Keep a fixed feature vector. Missing composites are NaN for sklearn's
    # imputer, rather than fabricated reflectance values.
    return [float("nan") if values.get(f"p{p}_{band}") is None else float(values[f"p{p}_{band}"])
            for p in range(_PERIODS) for band in _FEATURES_PER_PERIOD]


def _farm_signature(farm) -> list[float]:
    geometry_key = json.dumps(farm.boundary_geojson, sort_keys=True, separators=(",", ":"))
    cache_key = (farm.id, farm.sowing_date.isoformat(), geometry_key)
    if cache_key not in _SIGNATURE_CACHE:
        _SIGNATURE_CACHE[cache_key] = extract_signature(farm.boundary_geojson, farm.sowing_date)
    return _SIGNATURE_CACHE[cache_key]


def _labelled_farms(db, excluded_farm_id: str | None):
    from app.models.farm import Farm

    query = db.query(Farm).filter(Farm.farmer_confirmed_crop.isnot(None))
    if excluded_farm_id:
        query = query.filter(Farm.id != excluded_farm_id)
    return query.all()


def predict_crop(db, farm, *, minimum_samples_per_crop: int = 3) -> dict[str, Any]:
    """Train a random forest from confirmed farms, then predict the target farm."""
    try:
        from collections import Counter
        import numpy as np
        from sklearn.ensemble import RandomForestClassifier
        from sklearn.impute import SimpleImputer
        from sklearn.pipeline import make_pipeline
    except ImportError:
        return _regional_estimate(
            farm,
            "The spectral model dependencies are not installed.",
            training_samples=0,
            class_counts={},
        )

    labels = _labelled_farms(db, farm.id)
    counts = Counter((row.farmer_confirmed_crop or "").strip() for row in labels)
    counts.pop("", None)
    eligible = {crop for crop, count in counts.items() if count >= minimum_samples_per_crop}
    if len(eligible) < 2:
        label_counts = ", ".join(f"{crop}: {count}" for crop, count in sorted(counts.items())) or "none"
        return _regional_estimate(
            farm,
            f"The spectral model needs at least {minimum_samples_per_crop} farmer-confirmed farms "
            f"in each of two crop classes. Found {len(labels)} confirmed farms and "
            f"{len(eligible)} eligible classes; confirmed labels by crop: {label_counts}. "
            "Earth Engine is a separate prerequisite: set GEE_PROJECT_ID to a registered "
            "project and configure backend authentication with earthengine authenticate "
            "or a service-account key.",
            training_samples=sum(counts.values()),
            class_counts=dict(counts),
        )

    try:
        train_x, train_y = [], []
        for sample in labels:
            crop = (sample.farmer_confirmed_crop or "").strip()
            if crop in eligible:
                train_x.append(_farm_signature(sample))
                train_y.append(crop)
        target = _farm_signature(farm)
    except Exception as exc:
        return _regional_estimate(
            farm,
            f"The Sentinel spectral classifier could not run: {exc}",
            training_samples=sum(counts.values()),
            class_counts=dict(counts),
        )

    model = make_pipeline(
        SimpleImputer(strategy="median"),
        RandomForestClassifier(n_estimators=300, class_weight="balanced_subsample", random_state=42,
                               min_samples_leaf=2, n_jobs=-1),
    )
    model.fit(np.asarray(train_x, dtype=float), np.asarray(train_y, dtype=str))
    probabilities = model.predict_proba(np.asarray(target, dtype=float).reshape(1, -1))[0]
    classes = model[-1].classes_
    ranked = sorted(zip(classes, probabilities), key=lambda item: item[1], reverse=True)
    best_crop, confidence = ranked[0]
    status = "prediction_available" if confidence >= 0.55 else "low_confidence"
    return {
        "predicted_crop": str(best_crop),
        "confidence": round(float(confidence), 4),
        "prediction_status": status,
        "number_of_observations": 12,
        "training_samples": len(train_y),
        "class_counts": dict(Counter(train_y)),
        "supported_classes": [str(crop) for crop in classes],
        "top_candidates": [
            {"crop": str(crop), "confidence": round(float(prob), 4)}
            for crop, prob in ranked[:5]
        ],
        "detection_source": "Sentinel-2 L2A temporal spectral Random Forest",
        "reasoning": (
            f"Compared 12 cloud-masked 30-day Sentinel-2 composites (B2–B12, NDVI, NDRE, NDMI) "
            f"with {len(train_y)} farmer-confirmed field signatures. Top candidates: "
            + ", ".join(f"{crop} ({prob:.0%})" for crop, prob in ranked[:3]) + "."
        ),
    }


def _regional_estimate(
    farm,
    reason: str,
    *,
    training_samples: int,
    class_counts: dict[str, int],
) -> dict[str, Any]:
    """Provide a visibly unverified regional estimate when spectral ML cannot run."""
    from app.services.crop_model_service import CropModelService

    estimate = CropModelService.classify_crop(
        farm.boundary_geojson,
        farm.latitude,
        farm.longitude,
        farmer_crop_hint=None,
    )
    crop = estimate["predicted_crop"]
    return {
        **estimate,
        "confidence": 0.0,
        "prediction_status": "low_confidence",
        "number_of_observations": 0,
        "training_samples": training_samples,
        "class_counts": class_counts,
        "supported_classes": [crop] if crop != "Uncertain / Unspecified" else [],
        "top_candidates": [],
        "detection_source": "Regional & Seasonal Crop Estimate (Unverified)",
        "reasoning": (
            f"{reason} The boundary passed the farm and current-vegetation checks, so the app is "
            f"showing {crop} as an unverified regional/seasonal estimate. This is not a Sentinel-2 "
            "crop-species classification. Confirm the actual crop to add a training label."
        ),
    }


def _unavailable(reason: str, status: str) -> dict[str, Any]:
    return {
        "predicted_crop": "Uncertain / Unspecified",
        "confidence": 0.0,
        "prediction_status": status,
        "number_of_observations": 0,
        "training_samples": 0,
        "class_counts": {},
        "supported_classes": [],
        "top_candidates": [],
        "detection_source": "Sentinel-2 crop classifier unavailable",
        "reasoning": reason,
    }
