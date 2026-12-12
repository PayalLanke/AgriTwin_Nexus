"""Read public Sentinel-2 scenes from redundant STAC catalogs.

The catalog is used only to confirm active green vegetation. NDVI does not
identify the crop species.
"""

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


# Earth Search is the primary catalog. Planetary Computer provides a separate
# public catalog and free-to-read Sentinel-2 assets as a failover.
_CATALOGS = (
    {
        "name": "Element 84 Earth Search",
        "search_url": "https://earth-search.aws.element84.com/v1/search",
        "assets": {
            "red": ("red", "B04", "B04_10m"),
            "nir": ("nir", "B08", "B08_10m"),
            "scl": ("scl", "SCL", "SCL_20m"),
        },
        "sign_assets": False,
    },
    {
        "name": "Microsoft Planetary Computer",
        "search_url": "https://planetarycomputer.microsoft.com/api/stac/v1/search",
        "assets": {
            "red": ("B04", "B04_10m", "red"),
            "nir": ("B08", "B08_10m", "nir"),
            "scl": ("SCL", "SCL_20m", "scl"),
        },
        "sign_assets": True,
    },
)
_SCL_CLEAR_CLASSES = {2, 4, 5, 6, 7}
_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_LAST_GOOD: dict[str, dict[str, Any]] = {}
_CACHE_TTL_SECONDS = 1800
_FAILURE_CACHE_TTL_SECONDS = 45
_NO_SCENE_CACHE_TTL_SECONDS = 180
_USER_AGENT = {"User-Agent": "AgriTwinNexus/1.0 (field vegetation screening)"}


def _unavailable(
    reason: str,
    status: str = "vegetation_unverified",
    *,
    source_unavailable: bool = False,
) -> dict[str, Any]:
    return {
        "vegetation_status": status,
        "vegetation_ndvi": None,
        "green_pixel_share": None,
        "vegetation_observation_date": None,
        "vegetation_reason": reason,
        "vegetation_source_unavailable": source_unavailable,
        "vegetation_data_source": None,
        "vegetation_is_stale": False,
    }


def _cache_result(cache_key: str, result: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc).timestamp()
    if result.get("vegetation_observation_date") and result.get("vegetation_ndvi") is not None:
        ttl = _CACHE_TTL_SECONDS
        if not result.get("vegetation_is_stale"):
            _LAST_GOOD[cache_key] = dict(result)
    elif result.get("vegetation_source_unavailable"):
        ttl = _FAILURE_CACHE_TTL_SECONDS
    else:
        ttl = _NO_SCENE_CACHE_TTL_SECONDS
    _CACHE[cache_key] = (now + ttl, dict(result))
    return dict(result)


def _recent_cached_observation(cache_key: str, max_age_days: int) -> dict[str, Any] | None:
    previous = _LAST_GOOD.get(cache_key)
    if not previous:
        return None
    try:
        observation_date = datetime.strptime(
            previous["vegetation_observation_date"], "%Y-%m-%d"
        ).replace(tzinfo=timezone.utc)
    except (KeyError, TypeError, ValueError):
        return None
    if datetime.now(timezone.utc) - observation_date > timedelta(days=max_age_days):
        return None

    result = dict(previous)
    result["vegetation_is_stale"] = True
    result["vegetation_source_unavailable"] = True
    result["vegetation_reason"] = (
        f"Using the recent Sentinel-2 observation from {previous['vegetation_observation_date']} "
        "because the live satellite catalogs are temporarily unavailable. "
        f"{previous['vegetation_reason']}"
    )
    return result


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


def _request_session() -> requests.Session:
    """Use small automatic retries for transient catalog throttling/outages."""
    from requests.adapters import HTTPAdapter
    from urllib3.util.retry import Retry

    session = requests.Session()
    retries = Retry(
        total=1,
        connect=1,
        read=0,
        status=1,
        backoff_factor=0.25,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=frozenset({"POST", "GET"}),
        raise_on_status=False,
    )
    session.mount("https://", HTTPAdapter(max_retries=retries))
    return session


def _search_catalog(
    session: requests.Session,
    catalog: dict[str, Any],
    geometry: dict[str, Any],
    start: datetime,
    now: datetime,
) -> list[dict[str, Any]]:
    response = session.post(
        catalog["search_url"],
        json={
            "collections": ["sentinel-2-l2a"],
            "intersects": geometry,
            "datetime": f"{start.isoformat()}/{now.isoformat()}",
            "limit": 30,
            "query": {"eo:cloud_cover": {"lte": 35}},
        },
        headers=_USER_AGENT,
        timeout=(3, 8),
    )
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict):
        raise ValueError("The STAC catalog returned an invalid search response.")
    features = payload.get("features", [])
    return [feature for feature in features if isinstance(feature, dict)]


def _canonical_assets(item: dict[str, Any], catalog: dict[str, Any]) -> dict[str, dict[str, Any]] | None:
    assets = item.get("assets") or {}
    normalized = {}
    for canonical_name, aliases in catalog["assets"].items():
        selected = next(
            (assets[name] for name in aliases if isinstance(assets.get(name), dict) and assets[name].get("href")),
            None,
        )
        if selected is None:
            return None
        normalized[canonical_name] = selected
    return normalized


def _signed_href(session: requests.Session, href: str, catalog: dict[str, Any]) -> str:
    if not catalog["sign_assets"]:
        return href
    response = session.get(
        "https://planetarycomputer.microsoft.com/api/sas/v1/sign",
        params={"href": href},
        headers=_USER_AGENT,
        timeout=(3, 8),
    )
    response.raise_for_status()
    signed_href = response.json().get("href")
    if not signed_href:
        raise ValueError("The satellite asset signing service returned no URL.")
    return signed_href


def _vegetation_from_item(
    session: requests.Session,
    catalog: dict[str, Any],
    item: dict[str, Any],
    geometry: dict[str, Any],
) -> dict[str, Any]:
    assets = _canonical_assets(item, catalog)
    if not assets:
        raise ValueError("This Sentinel-2 item does not contain the required red, NIR, and SCL assets.")

    hrefs = {
        name: _signed_href(session, asset["href"], catalog)
        for name, asset in assets.items()
    }
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
        GDAL_HTTP_MAX_RETRY="1",
        GDAL_HTTP_TIMEOUT="12",
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
    ):
        with ThreadPoolExecutor(max_workers=3) as pool:
            futures = {
                name: pool.submit(_read_aoi_asset, hrefs[name], geometry)
                for name in ("red", "nir", "scl")
            }
            red, nir, scl = (futures[name].result() for name in ("red", "nir", "scl"))

    red_values, red_inside, red_transform, red_crs = red
    nir_values, nir_inside, nir_transform, nir_crs = nir
    scl_values, _, scl_transform, scl_crs = scl
    if red_values.shape != nir_values.shape:
        raise ValueError("Sentinel-2 red and near-infrared pixels do not align for this boundary.")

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
    red_band = red_values.astype(np.float32)
    nir_band = nir_values.astype(np.float32)
    denominator = nir_band + red_band
    valid = (
        red_inside
        & nir_inside
        & np.isin(scl_on_red_grid, list(_SCL_CLEAR_CLASSES))
        & (denominator > 0)
    )
    if int(valid.sum()) < 5:
        raise ValueError("The latest Sentinel-2 scene has too few clear pixels inside this boundary.")

    ndvi = (nir_band[valid] - red_band[valid]) / denominator[valid]
    median_ndvi = float(np.median(ndvi))
    mean_ndvi = float(np.mean(ndvi))
    green_share = float(np.mean(ndvi >= 0.25))
    properties = item.get("properties") or {}
    observation_date = (properties.get("datetime") or "")[:10] or None
    common = {
        "vegetation_ndvi": round(mean_ndvi, 3),
        "green_pixel_share": round(green_share, 3),
        "vegetation_observation_date": observation_date,
        "vegetation_source_unavailable": False,
        "vegetation_data_source": catalog["name"],
        "vegetation_is_stale": False,
    }
    if median_ndvi >= 0.25 and green_share >= 0.50:
        return {
            **common,
            "vegetation_status": "vegetated",
            "vegetation_reason": (
                f"Sentinel-2 on {observation_date} shows active green vegetation "
                f"(mean NDVI {mean_ndvi:.2f}; {green_share:.0%} of clear pixels above the green threshold). "
                "This confirms vegetation, not crop species."
            ),
        }
    if median_ndvi < 0.15 and green_share < 0.15:
        return {
            **common,
            "vegetation_status": "not_vegetated",
            "vegetation_reason": (
                f"Sentinel-2 on {observation_date} shows a non-green or bare surface "
                f"(mean NDVI {mean_ndvi:.2f}). Crop identification was withheld."
            ),
        }
    return {
        **common,
        "vegetation_status": "vegetation_inconclusive",
        "vegetation_reason": (
            f"Sentinel-2 on {observation_date} has a mixed or weak vegetation signal "
            f"(mean NDVI {mean_ndvi:.2f}). Crop identification was withheld."
        ),
    }


def get_current_vegetation(boundary_geojson: dict[str, Any], *, max_age_days: int = 45) -> dict[str, Any]:
    """Use the latest clear public Sentinel-2 L2A observation for a farm AOI."""
    geometry = _normalize_geometry(boundary_geojson)
    if not geometry:
        return _unavailable("The farm boundary is not a valid GeoJSON polygon.")
    cache_key = hashlib.sha256(json.dumps(geometry, sort_keys=True).encode("utf-8")).hexdigest()
    cached = _CACHE.get(cache_key)
    now_epoch = datetime.now(timezone.utc).timestamp()
    if cached and now_epoch < cached[0]:
        return dict(cached[1])

    now = datetime.now(timezone.utc)
    start = now - timedelta(days=max_age_days)
    session = _request_session()
    searched_catalogs = []
    failures = []
    items = []
    for catalog in _CATALOGS:
        try:
            features = _search_catalog(session, catalog, geometry, start, now)
            searched_catalogs.append(catalog)
            for feature in features:
                if _canonical_assets(feature, catalog):
                    items.append((catalog, feature))
        except (requests.RequestException, ValueError, TypeError) as exc:
            failures.append(f"{catalog['name']}: {type(exc).__name__}")

    items.sort(
        key=lambda pair: (pair[1].get("properties") or {}).get("datetime") or "",
        reverse=True,
    )
    asset_failures = []
    for catalog, item in items:
        try:
            result = _vegetation_from_item(session, catalog, item, geometry)
            return _cache_result(cache_key, result)
        except (requests.RequestException, rasterio.errors.RasterioError, OSError, ValueError, KeyError, TypeError) as exc:
            asset_failures.append(f"{catalog['name']}: {type(exc).__name__}")

    if not searched_catalogs:
        result = _recent_cached_observation(cache_key, max_age_days)
        if result:
            return _cache_result(cache_key, result)
        details = ", ".join(failures) or "all public catalogs"
        return _cache_result(
            cache_key,
            _unavailable(
                f"Sentinel-2 scene search is temporarily unavailable from every configured public catalog ({details}). "
                "Current vegetation could not be checked; try again shortly.",
                source_unavailable=True,
            ),
        )

    if items and asset_failures:
        result = _recent_cached_observation(cache_key, max_age_days)
        if result:
            return _cache_result(cache_key, result)
        details = ", ".join(asset_failures)
        return _cache_result(
            cache_key,
            _unavailable(
                f"Sentinel-2 scenes were found, but their image assets could not be read from any configured public catalog ({details}). "
                "Current vegetation could not be checked; try again shortly.",
                source_unavailable=True,
            ),
        )

    result = _unavailable(
        f"No compatible clear Sentinel-2 observation was found in the last {max_age_days} days; crop identification was withheld."
    )
    result["vegetation_data_source"] = ", ".join(catalog["name"] for catalog in searched_catalogs)
    return _cache_result(cache_key, result)
