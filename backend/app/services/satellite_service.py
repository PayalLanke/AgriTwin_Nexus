"""Expose only measured public Sentinel-2 vegetation data to farm records."""

from datetime import datetime, timezone

from app.services.sentinel_vegetation_service import get_current_vegetation


class SatelliteService:
    @staticmethod
    def get_latest_sentinel_observation(boundary_geojson: dict, lat: float | None, lon: float | None):
        if not boundary_geojson or lat is None or lon is None:
            return {
                "status": "no_data",
                "message": "Draw a valid farm boundary to check satellite vegetation.",
                "data_source": "Sentinel-2 public STAC",
                "indices": {"ndvi": None, "ndre": None, "savi": None},
                "spectral_bands": {},
            }

        vegetation = get_current_vegetation(boundary_geojson)
        ndvi = vegetation.get("vegetation_ndvi")
        observation_date = vegetation.get("vegetation_observation_date")
        has_observation = ndvi is not None and observation_date is not None
        return {
            "status": "available" if has_observation else "unavailable",
            "processing_status": vegetation.get("vegetation_status", "vegetation_unverified"),
            "observation_date": observation_date,
            "satellite": "Sentinel-2",
            "product_level": "Level-2A surface reflectance",
            "product_id": None,
            "cloud_percentage": None,
            "indices": {"ndvi": ndvi, "ndre": None, "savi": None},
            "spectral_bands": {},
            "vegetation_status": vegetation.get("vegetation_status"),
            "vegetation_reason": vegetation.get("vegetation_reason"),
            "green_pixel_share": vegetation.get("green_pixel_share"),
            "data_source": (
                f"Sentinel-2 public STAC ({vegetation.get('vegetation_data_source')})"
                if vegetation.get("vegetation_data_source")
                else "Sentinel-2 public STAC (Earth Search + Planetary Computer failover)"
            ),
            "source_unavailable": vegetation.get("vegetation_source_unavailable", False),
            "is_stale": vegetation.get("vegetation_is_stale", False),
            "last_updated": datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC"),
        }


satellite_service = SatelliteService()
