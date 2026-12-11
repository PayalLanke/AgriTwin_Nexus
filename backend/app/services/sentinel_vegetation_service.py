"""Read a recent public Sentinel-2 scene to confirm active green vegetation."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import hashlib
import json
from typing import Any

import numpy as np
import rasterio
import requests
from rasterio.features import bounds as geometry_bounds
from rasterio.features import geometry_mask
from rasterio.warp import Resampling, reproject, transform_geom
from rasterio.windows import Window, from_bounds

from app.services.land_use_service import _normalize_geometry

STAC_SEARCH_URL = "https://earth-search.aws.element84.com/v1/search"
_SCL_CLEAR_CLASSES = {2, 4, 5, 6, 7}
_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 1800


def _unavailable(reason: str, status: str = "vegetation_unverified") -> dict[str, Any]:
    return {
        "vegetation_status": status,
        "vegetation_ndvi": None,
        "green_pixel_share": None,
        "vegetation_observation_date": None,
        "vegetation_reason": reason,
    }


def _read_aoi_asset(href: str, geometry: dict[str, Any]):
    url = href if href.startswith("/vsi") else "/vsicurl/" + href
    with rasterio.open(url) as dataset:
        projected = transform_geom("EPSG:4326", dataset.crs, geometry, precision=3)
        west, south, east, north = geometry_bounds(projected)
        window = from_bounds(west, south, east, north, dataset.transform)
        window = window.round_offsets().round_lengths().intersection(
            Window(0, 0, dataset.width, dataset.height)
        )
        if window.width <= 0 or window.height <= 0:
            raise ValueError("The Sentinel-2 image does not overlap the farm boundary.")
        values = dataset.read(1, window=window)
        inside = geometry_mask(
            [projected],
            out_shape=values.shape,
            transform=dataset.window_transform(window),
            all_touched=True,
            invert=True,
        )
        return values, inside, dataset.window_transform(window), dataset.crs


def get_current_vegetation(boundary_geojson: dict[str, Any], *, max_age_days: int = 45) -> dict[str, Any]:
    """Use the latest clear public Sentinel-2 L2A observation to gate crop IDs.

    This checks active vegetation only. NDVI does not identify the crop species.
    """
    geometry = _normalize_geometry(boundary_geojson)
    if not geometry:
        return _unavailable("The farm boundary is not a valid GeoJSON polygon.")
    cache_key = hashlib.sha256(json.dumps(geometry, sort_keys=True).encode("utf-8")).hexdigest()
    cached = _CACHE.get(cache_key)
    if cached and datetime.now(timezone.utc).timestamp() - cached[0] < _CACHE_TTL_SECONDS:
        return dict(cached[1])

    now = datetime.now(timezone.utc)
    start = now - timedelta(days=max_age_days)
    try:
        response = requests.post(
            STAC_SEARCH_URL,
            json={
                "collections": ["sentinel-2-l2a"],
                "intersects": geometry,
                "datetime": f"{start.isoformat()}/{now.isoformat()}",
                "limit": 30,
                "query": {"eo:cloud_cover": {"lte": 35}},
                "sortby": [{"field": "properties.datetime", "direction": "desc"}],
            },
            headers={"User-Agent": "AgriTwinNexus/1.0 (field vegetation screening)"},
            timeout=(5, 20),
        )
        response.raise_for_status()
        features = response.json().get("features", [])
    except (requests.RequestException, ValueError) as exc:
        result = _unavailable(
            f"The public Sentinel-2 scene search is unavailable ({type(exc).__name__}); current vegetation could not be checked."
        )
        _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
        return result

    features = sorted(
        features,
        key=lambda feature: feature.get("properties", {}).get("datetime", ""),
        reverse=True,
    )
    item = next(
        (
            feature for feature in features
            if all(name in feature.get("assets", {}) for name in ("red", "nir", "scl"))
        ),
        None,
    )
    if not item:
        result = _unavailable(
            f"No clear Sentinel-2 observation was found in the last {max_age_days} days; crop identification was withheld."
        )
        _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
        return result

    assets = item["assets"]
    try:
        with rasterio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            GDAL_HTTP_MAX_RETRY="1",
            GDAL_HTTP_TIMEOUT="20",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
        ):
            with ThreadPoolExecutor(max_workers=3) as pool:
                futures = {
                    name: pool.submit(_read_aoi_asset, assets[name]["href"], geometry)
                    for name in ("red", "nir", "scl")
                }
                red, nir, scl = (futures[name].result() for name in ("red", "nir", "scl"))

        red_values, red_inside, red_transform, red_crs = red
        nir_values, nir_inside, nir_transform, nir_crs = nir
        scl_values, _, scl_transform, scl_crs = scl
        if red_values.shape != nir_values.shape:
            result = _unavailable("Sentinel-2 red and near-infrared pixels do not align for this boundary.")
            _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
            return result

        scl_on_red_grid = np.zeros(red_values.shape, dtype=np.uint8)
        reproject(
            source=scl_values,
            destination=scl_on_red_grid,
            src_transform=scl_transform,
            src_crs=scl_crs,
            dst_transform=red_transform,
            dst_crs=red_crs,
            resampling=Resampling.nearest,
            src_nodata=0,
            dst_nodata=0,
        )
        red = red_values.astype(np.float32)
        nir = nir_values.astype(np.float32)
        denominator = nir + red
        valid = red_inside & nir_inside & np.isin(scl_on_red_grid, list(_SCL_CLEAR_CLASSES)) & (denominator > 0)
        if int(valid.sum()) < 5:
            result = _unavailable("The latest Sentinel-2 scene has too few clear pixels inside this boundary.")
            _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
            return result

        ndvi = (nir[valid] - red[valid]) / denominator[valid]
        median_ndvi = float(np.median(ndvi))
        mean_ndvi = float(np.mean(ndvi))
        green_share = float(np.mean(ndvi >= 0.25))
        observation_date = item.get("properties", {}).get("datetime", "")[:10] or None
        common = {
            "vegetation_ndvi": round(mean_ndvi, 3),
            "green_pixel_share": round(green_share, 3),
            "vegetation_observation_date": observation_date,
        }
        if median_ndvi >= 0.25 and green_share >= 0.50:
            result = {
                **common,
                "vegetation_status": "vegetated",
                "vegetation_reason": (
                    f"Sentinel-2 on {observation_date} shows active green vegetation "
                    f"(mean NDVI {mean_ndvi:.2f}; {green_share:.0%} of clear pixels above the green threshold). "
                    "This confirms vegetation, not crop species."
                ),
            }
            _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
            return result
        if median_ndvi < 0.15 and green_share < 0.15:
            result = {
                **common,
                "vegetation_status": "not_vegetated",
                "vegetation_reason": (
                    f"Sentinel-2 on {observation_date} shows a non-green or bare surface "
                    f"(mean NDVI {mean_ndvi:.2f}). Crop identification was withheld."
                ),
            }
            _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
            return result
        result = {
            **common,
            "vegetation_status": "vegetation_inconclusive",
            "vegetation_reason": (
                f"Sentinel-2 on {observation_date} has a mixed or weak vegetation signal "
                f"(mean NDVI {mean_ndvi:.2f}). Crop identification was withheld."
            ),
        }
        _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
        return result
    except (KeyError, rasterio.errors.RasterioError, OSError, ValueError) as exc:
        result = _unavailable(
            f"Sentinel-2 pixels could not be read for this boundary ({type(exc).__name__}); crop identification was withheld."
        )
        _CACHE[cache_key] = (datetime.now(timezone.utc).timestamp(), result)
        return result
