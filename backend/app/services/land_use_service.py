"""Land-use screening from OSM features and ESA WorldCover's public 10m map."""

from __future__ import annotations

import hashlib
import math
import time
from typing import Any

import numpy as np
import requests
import rasterio
from rasterio.features import geometry_mask
from rasterio.windows import Window, from_bounds

OVERPASS_URLS = (
    "https://ovp.dresel.systems/api-as/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
WORLDCOVER_URL = (
    "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
    "ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
)
_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_TTL_SECONDS = 600


def _point(point: Any) -> list[float]:
    if isinstance(point, str):
        parts = point.replace(",", " ").split()
        return [float(parts[0]), float(parts[1])]
    return [float(point[0]), float(point[1])]


def _normalize_geometry(boundary: dict[str, Any]) -> dict[str, Any] | None:
    if boundary.get("type") == "Feature":
        boundary = boundary.get("geometry") or {}
    kind = boundary.get("type")
    if kind not in {"Polygon", "MultiPolygon"}:
        return []

    # Older farm rows in this project stored each point as "longitude latitude"
    # instead of GeoJSON's [longitude, latitude] number pair. Accept both formats.
    def normalize_ring(ring):
        points = []
        for raw_point in ring:
            try:
                lon, lat = _point(raw_point)
                if math.isfinite(lon) and math.isfinite(lat):
                    points.append([lon, lat])
            except (TypeError, ValueError, IndexError):
                continue
        return points

    try:
        if kind == "Polygon":
            coordinates = [normalize_ring(ring) for ring in boundary.get("coordinates", [])]
        else:
            coordinates = [
                [normalize_ring(ring) for ring in polygon]
                for polygon in boundary.get("coordinates", [])
            ]
        return {"type": kind, "coordinates": coordinates}
    except TypeError:
        return None


def _rings(geometry: dict[str, Any]) -> list[list[list[float]]]:
    if geometry["type"] == "Polygon":
        return geometry.get("coordinates", [])
    return [ring for polygon in geometry.get("coordinates", []) for ring in polygon]


def _outer_ring(boundary: dict[str, Any]) -> list[list[float]]:
    geometry = _normalize_geometry(boundary)
    if not geometry:
        return []
    if geometry["type"] == "Polygon":
        return geometry.get("coordinates", [[]])[0]
    polygons = geometry.get("coordinates", [])
    return polygons[0][0] if polygons and polygons[0] else []


def _tile_name(lon: float, lat: float) -> str:
    lower_lat = math.floor(lat / 3) * 3
    lower_lon = math.floor(lon / 3) * 3
    lat_name = f"{'N' if lower_lat >= 0 else 'S'}{abs(lower_lat):02d}"
    lon_name = f"{'E' if lower_lon >= 0 else 'W'}{abs(lower_lon):03d}"
    return f"{lat_name}{lon_name}"


def _worldcover_land_use(geometry: dict[str, Any]) -> dict[str, Any]:
    """Classify land use from the public ESA WorldCover 2021 10m raster."""
    points = [point for ring in _rings(geometry) for point in ring]
    if not points:
        return {"status": "unclassified", "reason": "The boundary has no valid coordinates."}

    west = min(point[0] for point in points)
    east = max(point[0] for point in points)
    south = min(point[1] for point in points)
    north = max(point[1] for point in points)
    tiles = {
        _tile_name(lon, lat)
        for lon in (west, east)
        for lat in (south, north)
    }
    if len(tiles) > 4:
        return {
            "status": "unclassified",
            "reason": "The boundary is too large to verify with the land-cover map.",
            "matched_features": [],
        }

    classes: dict[int, int] = {}
    try:
        with rasterio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            GDAL_HTTP_MAX_RETRY="1",
            GDAL_HTTP_TIMEOUT="15",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
        ):
            for tile in tiles:
                url = "/vsicurl/" + WORLDCOVER_URL.format(tile=tile)
                with rasterio.open(url) as dataset:
                    window = from_bounds(west, south, east, north, dataset.transform)
                    window = window.round_offsets().round_lengths().intersection(
                        Window(0, 0, dataset.width, dataset.height)
                    )
                    if window.width <= 0 or window.height <= 0:
                        continue
                    values = dataset.read(1, window=window)
                    inside = geometry_mask(
                        [geometry],
                        out_shape=values.shape,
                        transform=dataset.window_transform(window),
                        all_touched=True,
                        invert=True,
                    )
                    for value, count in zip(*np.unique(values[inside], return_counts=True)):
                        if int(value) != 0:
                            classes[int(value)] = classes.get(int(value), 0) + int(count)
    except (rasterio.errors.RasterioError, requests.RequestException, OSError, ValueError) as exc:
        return {
            "status": "vegetation_check_required",
            "reason": (
                f"ESA WorldCover land-use lookup is unavailable ({type(exc).__name__}); "
                "a recent Sentinel-2 vegetation check is required before deciding whether this is a farm."
            ),
            "matched_features": [],
        }

    total = sum(classes.values())
    if total == 0:
        return {
            "status": "vegetation_check_required",
            "reason": "ESA WorldCover has no usable land-cover pixels; a recent Sentinel-2 vegetation check is required before deciding whether this is a farm.",
            "matched_features": [],
        }

    crop_share = classes.get(40, 0) / total
    tree_cover_share = classes.get(10, 0) / total
    built_water_share = (classes.get(50, 0) + classes.get(80, 0) + classes.get(90, 0)) / total
    details = [{"worldcover_class": code, "pixels": count} for code, count in sorted(classes.items())]
    if built_water_share >= 0.15:
        return {
            "status": "non_farm",
            "reason": "ESA WorldCover identifies mapped built-up, water, or wetland cover in this boundary. A crop cannot be predicted here; draw a field boundary instead.",
            "matched_features": details,
        }
    if crop_share >= 0.65:
        return {
            "status": "farm_candidate",
            "reason": f"ESA WorldCover 2021 identifies {crop_share:.0%} of this boundary as cropland. This verifies land use, not the crop species.",
            "matched_features": details,
            "orchard_candidate": tree_cover_share >= 0.20,
            "orchard_status": "tree_cover_candidate" if tree_cover_share >= 0.20 else "not_detected",
            "orchard_crop_hint": None,
            "orchard_evidence": (
                f"WorldCover also shows {tree_cover_share:.0%} tree cover mixed with cropland."
                if tree_cover_share >= 0.20 else None
            ),
        }
    if crop_share >= 0.20:
        return {
            "status": "farm_candidate",
            "reason": f"ESA WorldCover identifies {crop_share:.0%} of this boundary as cropland. A recent Sentinel-2 vegetation check will confirm active cover before crop analysis.",
            "matched_features": details,
            "orchard_candidate": tree_cover_share >= 0.25,
            "orchard_status": "tree_cover_candidate" if tree_cover_share >= 0.25 else "not_detected",
            "orchard_crop_hint": None,
            "orchard_evidence": (
                f"WorldCover shows cropland mixed with {tree_cover_share:.0%} tree cover; fruit species is not identified."
                if tree_cover_share >= 0.25 else None
            ),
        }
    return {
        "status": "vegetation_check_required",
        "reason": (
            f"ESA WorldCover shows only {crop_share:.0%} cropland and cannot confirm this boundary by itself. "
            "A recent Sentinel-2 vegetation check will be used as a second source; mapped water and built-up areas remain rejected."
        ),
        "matched_features": details,
        "orchard_candidate": crop_share >= 0.05 and tree_cover_share >= 0.25,
        "orchard_status": "tree_cover_candidate" if crop_share >= 0.05 and tree_cover_share >= 0.25 else "not_detected",
        "orchard_crop_hint": None,
        "orchard_evidence": (
            "WorldCover shows some cropland mixed with tree cover; fruit species is not identified."
            if crop_share >= 0.05 and tree_cover_share >= 0.25 else None
        ),
    }


def screen_boundary(boundary: dict[str, Any]) -> dict[str, Any]:
    """Reject mapped non-farm areas; require land-cover evidence before crop prediction."""
    geometry = _normalize_geometry(boundary)
    ring = _outer_ring(geometry) if geometry else []
    if len(ring) < 4:
        return {"status": "unclassified", "reason": "Draw a valid polygon boundary to check this area."}
    if len(ring) > 250:
        stride = max(1, len(ring) // 200)
        ring = ring[::stride]
        if ring[-1] != ring[0]:
            ring.append(ring[0])

    cache_key = hashlib.sha256(repr(ring).encode("utf-8")).hexdigest()
    cached = _CACHE.get(cache_key)
    if cached and time.time() - cached[0] < _CACHE_TTL_SECONDS:
        return cached[1]

    poly = " ".join(f"{lat:.6f} {lon:.6f}" for lon, lat in ring)
    query = f"""
    [out:json][timeout:18];
    (
      nwr(poly:"{poly}")[natural~"^(water|wetland)$"];
      nwr(poly:"{poly}")[waterway~"^(river|stream|canal|ditch|drain)$"];
      nwr(poly:"{poly}")[landuse~"^(residential|commercial|industrial|retail|construction)$"];
      nwr(poly:"{poly}")[building];
      nwr(poly:"{poly}")[amenity~"^(school|college|university|hospital)$"];
      nwr(poly:"{poly}")[landuse~"^(farmland|orchard|vineyard|plant_nursery|allotments)$"];
    );
    out tags center;
    """
    elements = []
    osm_error = None
    for endpoint in OVERPASS_URLS:
        try:
            response = requests.post(
                endpoint,
                data={"data": query},
                headers={"User-Agent": "AgriTwinNexus/1.0 (farm-boundary land-use screening)"},
                timeout=(4, 8),
            )
            response.raise_for_status()
            elements = response.json().get("elements", [])
            osm_error = None
            break
        except (requests.RequestException, ValueError) as exc:
            osm_error = exc

    tags = [element.get("tags", {}) for element in elements]
    farm_values = {"farmland", "orchard", "vineyard", "plant_nursery", "allotments"}
    built_values = {"residential", "commercial", "industrial", "retail", "construction"}
    has_farm = any(item.get("landuse") in farm_values for item in tags)
    orchard_tags = [item for item in tags if item.get("landuse") in {"orchard", "vineyard"}]
    fruit_aliases = {
        "mango": "Mango", "aam": "Mango", "mangifera": "Mango",
        "grape": "Grapes", "vineyard": "Grapes", "vitis": "Grapes",
        "pomegranate": "Pomegranate", "anar": "Pomegranate", "dalim": "Pomegranate",
        "citrus": "Citrus / Sweet Lime", "mosambi": "Citrus / Sweet Lime",
        "sweet lime": "Citrus / Sweet Lime", "orange": "Citrus / Sweet Lime",
        "banana": "Banana", "papaya": "Papaya", "guava": "Guava",
        "custard apple": "Custard Apple / Seetaphal", "sitaphal": "Custard Apple / Seetaphal",
    }
    orchard_crop_hint = "Grapes" if any(item.get("landuse") == "vineyard" for item in orchard_tags) else None
    if not orchard_crop_hint:
        for item in tags:
            for key in ("crop", "produce", "trees", "fruit", "genus"):
                value = str(item.get(key, "")).lower().replace("_", " ")
                orchard_crop_hint = next(
                    (crop for keyword, crop in fruit_aliases.items() if keyword in value),
                    None,
                )
                if orchard_crop_hint:
                    break
            if orchard_crop_hint:
                break
    fruit_tree_tag = any(
        any(token in str(item.get("trees", "")).lower() for token in ("fruit", "orchard"))
        for item in tags
    )
    orchard_candidate = bool(orchard_tags) or orchard_crop_hint is not None or fruit_tree_tag
    water = [item for item in tags if item.get("natural") in {"water", "wetland"}
             or item.get("waterway") in {"river", "stream", "canal", "ditch", "drain"}]
    built = [item for item in tags if item.get("building") or item.get("amenity") in {"school", "college", "university", "hospital"}
             or item.get("landuse") in built_values]

    if water:
        result = {
            "status": "non_farm",
            "reason": "Mapped water or a river intersects this boundary. A crop cannot be predicted here; draw a field boundary instead.",
            "matched_features": [item for item in water[:8]],
        }
    elif built:
        result = {
            "status": "non_farm",
            "reason": "Mapped buildings or built-up land intersect this boundary. A crop cannot be predicted here; draw a field boundary instead.",
            "matched_features": [item for item in built[:8]],
        }
    elif has_farm:
        result = {
            "status": "farm_candidate",
            "reason": "OpenStreetMap marks this boundary as farmland or an agricultural planting area.",
            "matched_features": [item for item in tags if item.get("landuse") in farm_values][:8],
            "orchard_candidate": orchard_candidate,
            "orchard_status": "mapped_orchard" if orchard_tags else "mapped_fruit_crop" if orchard_crop_hint or fruit_tree_tag else "not_detected",
            "orchard_crop_hint": orchard_crop_hint,
            "orchard_evidence": (
                "OpenStreetMap maps this boundary as an orchard or vineyard."
                if orchard_tags or orchard_crop_hint else "OpenStreetMap marks fruit trees, but does not identify their species."
                if fruit_tree_tag else None
            ),
        }
    else:
        result = _worldcover_land_use(geometry)
        if result["status"] in {"unclassified", "vegetation_check_required"} and osm_error:
            result["reason"] += f" OpenStreetMap lookup also failed ({type(osm_error).__name__})."

    _CACHE[cache_key] = (time.time(), result)
    return result
