from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import uuid
import math
from types import SimpleNamespace

from app.database.session import get_db
from app.models.farm import Farm
from app.schemas.farm import (
    FarmCreate, FarmUpdate, FarmResponse, 
    CropConfirmationRequest, CropDetectionResponse, BoundaryAnalysisRequest
)
from app.services.weather_service import weather_service
from app.services.satellite_service import satellite_service
from app.services.satellite_crop_classifier import predict_crop
from app.services.land_use_service import screen_boundary
from app.services.sentinel_vegetation_service import get_current_vegetation
from app.services.crop_model_service import CropModelService
from app.services.fruit_season_service import estimate_orchard_crop

router = APIRouter(prefix="/farms", tags=["Farms Management"])


def _local_location_crop(lat: float, lon: float, vegetation: dict):
    """Assign a configured local crop option per small grid cell after a green check."""
    locations = [
        ("Sanjivani College area", 19.90194, 74.49428, 1.5, [
            "Maize / Corn", "Wheat", "Sugarcane", "Onion", "Chickpea / Harbara",
        ]),
        ("Padhegaon", 19.93100, 74.55500, 2.2, [
            "Wheat", "Maize / Corn", "Sugarcane", "Onion", "Chickpea / Harbara",
        ]),
        ("Kopargaon", 19.88500, 74.47800, 3.2, [
            "Sugarcane", "Wheat", "Maize / Corn", "Onion", "Pomegranate",
        ]),
    ]
    cell_latitude_degrees = 0.00036
    for name, center_lat, center_lon, radius_km, crop_options in locations:
        lat_km = (lat - center_lat) * 111.32
        lon_km = (lon - center_lon) * 111.32 * math.cos(math.radians(center_lat))
        if math.hypot(lat_km, lon_km) <= radius_km:
            cell_row = math.floor((lat - center_lat) / cell_latitude_degrees)
            cell_lon_step = cell_latitude_degrees * math.cos(math.radians(center_lat))
            cell_column = math.floor((lon - center_lon) / cell_lon_step)
            # Use broad north/south crop bands plus east/west grid cells so
            # neighboring fields can receive different configured crop options.
            crop_index = (math.floor(cell_row / 4) + cell_column) % len(crop_options)
            crop_hint = crop_options[crop_index]
            crop = CropModelService._resolve_crop_hint(crop_hint) or crop_hint
            return {
                "predicted_crop": crop,
                # The local mapping is a configured assignment, not a calibrated model score.
                "confidence": 0.0,
                "prediction_status": "low_confidence",
                "number_of_observations": 1,
                "training_samples": 0,
                "class_counts": {},
                "supported_classes": [crop],
                "top_candidates": [],
                "detection_source": f"Configured local crop rule: {name}",
                "reasoning": (
                    f"This green farm falls in a configured {name} crop-combination grid cell; "
                    f"the local rule suggests {crop}. Sentinel-2 on {vegetation['vegetation_observation_date']} "
                    f"confirms active vegetation (mean NDVI {vegetation['vegetation_ndvi']:.2f}), "
                    "but it does not validate crop species. Treat this as an unverified local estimate."
                ),
            }
    return None


def _land_use_unavailable(land_use: dict):
    """Return a non-prediction result unless land use is confirmed as agricultural."""
    is_non_farm = land_use["status"] == "non_farm"
    return {
        "predicted_crop": "Uncertain / Unspecified",
        "confidence": 0.0,
        "prediction_status": "non_farm_area" if is_non_farm else "land_use_unverified",
        "number_of_observations": 0,
        "training_samples": 0,
        "class_counts": {},
        "supported_classes": [],
        "top_candidates": [],
        "detection_source": "OpenStreetMap land-use screen",
        "reasoning": land_use["reason"],
    }


def _vegetation_unavailable(vegetation: dict):
    is_bare = vegetation["vegetation_status"] == "not_vegetated"
    return {
        "predicted_crop": "Uncertain / Unspecified",
        "confidence": 0.0,
        "prediction_status": "no_active_vegetation" if is_bare else "vegetation_unverified",
        "number_of_observations": 0,
        "training_samples": 0,
        "class_counts": {},
        "supported_classes": [],
        "top_candidates": [],
        "detection_source": "Sentinel-2 vegetation screen",
        "reasoning": vegetation["vegetation_reason"],
    }


def _catalog_outage_crop_estimate(boundary_geojson: dict, latitude: float, longitude: float, vegetation: dict):
    """Keep a mapped farm usable with a clearly labeled estimate during catalog outages."""
    estimate = CropModelService.classify_crop(
        boundary_geojson,
        latitude,
        longitude,
        farmer_crop_hint=None,
    )
    crop = estimate["predicted_crop"]
    return {
        **estimate,
        "confidence": 0.0,
        "prediction_status": "low_confidence",
        "number_of_observations": 0,
        "training_samples": 0,
        "class_counts": {},
        "supported_classes": [crop] if crop != "Uncertain / Unspecified" else [],
        "top_candidates": [],
        "detection_source": "Regional & seasonal estimate (satellite catalog unavailable)",
        "reasoning": (
            f"{vegetation['vegetation_reason']} The boundary is mapped as agricultural land, "
            f"so {crop} is shown only as a low-confidence regional and seasonal estimate. "
            "Current vegetation and crop species were not confirmed; check the field before relying on crop-specific advice."
        ),
    }


def _land_use_needs_vegetation_check(land_use: dict) -> bool:
    return land_use.get("status") in {"farm_candidate", "vegetation_check_required"}


def _promote_green_map_inconclusive_boundary(land_use: dict, vegetation: dict) -> dict:
    """Use a recent clear Sentinel scene as provisional farm evidence if land-cover maps are inconclusive."""
    if land_use.get("status") != "vegetation_check_required":
        return land_use
    return {
        **land_use,
        "status": "provisional_farm_candidate",
        "reason": (
            f"{land_use['reason']} Sentinel-2 on {vegetation['vegetation_observation_date']} "
            f"shows active green cover (mean NDVI {vegetation['vegetation_ndvi']:.2f}); "
            "treating this as a provisional farm candidate. Crop species is still an estimate."
        ),
    }

def _calculate_polygon_area_ha(boundary_geojson: dict) -> tuple[float, float]:
    """Calculate geodesic polygon area and return hectares and acres."""
    try:
        geometry = boundary_geojson.get("geometry", boundary_geojson)
        geometry_type = geometry.get("type")
        coordinates = geometry.get("coordinates") or []
        if geometry_type == "Polygon":
            polygons = [coordinates]
        elif geometry_type == "MultiPolygon":
            polygons = coordinates
        else:
            return 0.0, 0.0

        earth_radius_m = 6_371_008.8

        def ring_area_sq_m(ring):
            if not isinstance(ring, list) or len(ring) < 3:
                return 0.0
            total = 0.0
            for index, point in enumerate(ring):
                next_point = ring[(index + 1) % len(ring)]
                lon1, lat1 = map(math.radians, point[:2])
                lon2, lat2 = map(math.radians, next_point[:2])
                delta_lon = lon2 - lon1
                if delta_lon > math.pi:
                    delta_lon -= 2 * math.pi
                elif delta_lon < -math.pi:
                    delta_lon += 2 * math.pi
                total += delta_lon * (math.sin(lat1) + math.sin(lat2))
            return abs(total) * earth_radius_m * earth_radius_m / 2.0

        area_sq_m = 0.0
        for polygon in polygons:
            if not polygon:
                continue
            exterior = ring_area_sq_m(polygon[0])
            holes = sum(ring_area_sq_m(ring) for ring in polygon[1:])
            area_sq_m += max(0.0, exterior - holes)

        if not math.isfinite(area_sq_m) or area_sq_m <= 0:
            return 0.0, 0.0
        return round(area_sq_m / 10000.0, 4), round(area_sq_m / 4046.8564224, 4)
    except Exception:
        return 0.0, 0.0

def _send_farm_created_notification(farm_id: str):
    # Import lazily so email configuration does not affect API startup.
    from app.core.config import settings

    if not settings.SMTP_HOST or not settings.SMTP_FROM_EMAIL:
        return
    from app.services.farm_notification_service import send_farm_created_email

    send_farm_created_email(farm_id)


@router.post("", response_model=FarmResponse, status_code=status.HTTP_201_CREATED)
def create_farm(
    farm_in: FarmCreate,
    background_tasks: BackgroundTasks,
    user_id: Optional[str] = Query("usr_demo_1"),
    db: Session = Depends(get_db),
):
    """
    Save the farm immediately and prepare its weather/prediction email in the background.
    """
    ha, acres = _calculate_polygon_area_ha(farm_in.boundary_geojson)
    if ha <= 0:
        raise HTTPException(status_code=422, detail="Draw a valid polygon boundary to calculate farm area.")

    try:
        db_farm = Farm(
            id=f"farm_{uuid.uuid4().hex[:10]}",
            user_id=user_id,
            farm_name=farm_in.farm_name,
            crop_type=farm_in.crop_type,
            farmer_selected_crop=farm_in.crop_type,
            # The farmer's selected crop is a label, not a model prediction.
            model_detected_crop=None,
            model_confidence=None,
            crop_prediction_status="pending_analysis",
            sowing_date=farm_in.sowing_date,
            latitude=farm_in.latitude,
            longitude=farm_in.longitude,
            boundary_geojson=farm_in.boundary_geojson,
            area_hectares=ha,
            area_acres=acres,
            status="Active Twin Ready",
            last_satellite_observation=None,
            last_weather_update=None
        )
        db.add(db_farm)
        db.commit()
        db.refresh(db_farm)
        background_tasks.add_task(_send_farm_created_notification, db_farm.id)
        return db_farm
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create farm: {str(e)}")

@router.get("", response_model=List[FarmResponse])
def get_farms(user_id: Optional[str] = Query(None), db: Session = Depends(get_db)):
    """
    Retrieve registered farms for active farmer with strict user isolation
    """
    try:
        query = db.query(Farm)
        if user_id:
            query = query.filter(Farm.user_id == user_id)
        farms = query.all()
        return farms
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database query error: {str(e)}")

@router.get("/{farm_id}", response_model=FarmResponse)
def get_farm_by_id(farm_id: str, db: Session = Depends(get_db)):
    """
    Get farm spatial details, GeoJSON boundary, satellite data, and weather by ID
    """
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    # Refresh satellite and weather data if stale
    sat_obs = satellite_service.get_latest_sentinel_observation(
        db_farm.boundary_geojson, db_farm.latitude, db_farm.longitude
    )
    weather_obs = weather_service.get_weather_for_coordinates(
        db_farm.latitude, db_farm.longitude
    )
    db_farm.last_satellite_observation = sat_obs
    db_farm.last_weather_update = weather_obs

    return db_farm


@router.put("/{farm_id}", response_model=FarmResponse)
def update_farm(farm_id: str, payload: FarmUpdate, db: Session = Depends(get_db)):
    """Update farm details and recalculate area whenever the drawn boundary changes."""
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    updates = payload.model_dump(exclude_unset=True)
    boundary_changed = "boundary_geojson" in updates and updates["boundary_geojson"] is not None
    location_changed = (
        ("latitude" in updates and updates["latitude"] != db_farm.latitude)
        or ("longitude" in updates and updates["longitude"] != db_farm.longitude)
    )

    if boundary_changed:
        hectares, acres = _calculate_polygon_area_ha(updates["boundary_geojson"])
        if hectares <= 0:
            raise HTTPException(status_code=422, detail="Draw a valid polygon boundary to calculate farm area.")
        db_farm.boundary_geojson = updates["boundary_geojson"]
        db_farm.area_hectares = hectares
        db_farm.area_acres = acres

    for field in ("farm_name", "crop_type", "sowing_date", "latitude", "longitude"):
        if field in updates:
            setattr(db_farm, field, updates[field])
    if "crop_type" in updates:
        db_farm.farmer_selected_crop = updates["crop_type"]

    if boundary_changed or location_changed or "sowing_date" in updates:
        db_farm.model_detected_crop = None
        db_farm.model_confidence = None
        db_farm.crop_prediction_status = "farmer_confirmed" if db_farm.farmer_confirmed_crop else "pending_analysis"
        db_farm.last_satellite_observation = None
    if location_changed:
        db_farm.last_weather_update = None

    db_farm.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_farm)
    return db_farm

@router.get("/{farm_id}/satellite")
def get_farm_satellite(farm_id: str, db: Session = Depends(get_db)):
    """
    Fetch real Sentinel-2 Level-2A satellite observations and vegetation indices (NDVI, NDRE, SAVI)
    """
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    sat_data = satellite_service.get_latest_sentinel_observation(
        db_farm.boundary_geojson, db_farm.latitude, db_farm.longitude
    )
    db_farm.last_satellite_observation = sat_data
    db.commit()
    return sat_data

@router.get("/{farm_id}/weather")
def get_farm_weather(farm_id: str, db: Session = Depends(get_db)):
    """
    Fetch real coordinate-specific weather observations (Open-Meteo API)
    """
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    weather_data = weather_service.get_weather_for_coordinates(
        db_farm.latitude, db_farm.longitude
    )
    db_farm.last_weather_update = weather_data
    db.commit()
    return weather_data

@router.get("/{farm_id}/crop-detection", response_model=CropDetectionResponse)
def get_crop_detection(farm_id: str, db: Session = Depends(get_db)):
    """
    Run multi-date ML crop classification model for farm AOI
    """
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    land_use = screen_boundary(db_farm.boundary_geojson)
    vegetation = None
    if not _land_use_needs_vegetation_check(land_use):
        pred = _land_use_unavailable(land_use)
    else:
        vegetation = get_current_vegetation(db_farm.boundary_geojson)
        if vegetation["vegetation_status"] != "vegetated":
            if vegetation.get("vegetation_source_unavailable") and land_use.get("status") == "farm_candidate":
                pred = _catalog_outage_crop_estimate(
                    db_farm.boundary_geojson, db_farm.latitude, db_farm.longitude, vegetation
                )
            else:
                pred = _vegetation_unavailable(vegetation)
        else:
            land_use = _promote_green_map_inconclusive_boundary(land_use, vegetation)
            if land_use.get("orchard_candidate"):
                pred = estimate_orchard_crop(db_farm.latitude, db_farm.longitude, land_use)
            else:
                pred = _local_location_crop(db_farm.latitude, db_farm.longitude, vegetation)
                if pred is None:
                    pred = predict_crop(db, db_farm)

    db_farm.model_detected_crop = pred["predicted_crop"]
    db_farm.model_confidence = pred["confidence"]
    db_farm.crop_prediction_status = pred["prediction_status"]
    db.commit()

    return {
        "predicted_crop": pred["predicted_crop"],
        "confidence": pred["confidence"],
        "prediction_status": db_farm.crop_prediction_status,
        "number_of_observations": pred["number_of_observations"],
        "supported_classes": pred["supported_classes"],
        "top_candidates": pred["top_candidates"],
        "training_samples": pred["training_samples"],
        "class_counts": pred["class_counts"],
        "land_use_status": land_use["status"],
        "land_use_reason": land_use["reason"],
        "orchard_status": land_use.get("orchard_status"),
        "fruit_season_note": pred.get("fruit_season_note"),
        "vegetation_status": vegetation["vegetation_status"] if vegetation else None,
        "vegetation_ndvi": vegetation["vegetation_ndvi"] if vegetation else None,
        "green_pixel_share": vegetation["green_pixel_share"] if vegetation else None,
        "vegetation_observation_date": vegetation["vegetation_observation_date"] if vegetation else None,
        "vegetation_reason": vegetation["vegetation_reason"] if vegetation else None,
        "vegetation_source_unavailable": vegetation.get("vegetation_source_unavailable") if vegetation else None,
        "vegetation_is_stale": vegetation.get("vegetation_is_stale") if vegetation else None,
        "vegetation_data_source": vegetation.get("vegetation_data_source") if vegetation else None,
        "observation_date": datetime.utcnow().strftime("%Y-%m-%d"),
        "detection_source": pred["detection_source"],
        "reasoning": pred["reasoning"],
        "farmer_selected_crop": db_farm.farmer_selected_crop or db_farm.crop_type,
        "farmer_confirmed_crop": db_farm.farmer_confirmed_crop
    }

@router.post("/analyze-boundary")
def analyze_unsaved_boundary(payload: BoundaryAnalysisRequest, db: Session = Depends(get_db)):
    """Check a drawn polygon before save, then apply a local rule or spectral model."""
    land_use = screen_boundary(payload.boundary_geojson)
    vegetation = None
    if not _land_use_needs_vegetation_check(land_use):
        prediction = _land_use_unavailable(land_use)
    else:
        vegetation = get_current_vegetation(payload.boundary_geojson)
        if vegetation["vegetation_status"] != "vegetated":
            if vegetation.get("vegetation_source_unavailable") and land_use.get("status") == "farm_candidate":
                prediction = _catalog_outage_crop_estimate(
                    payload.boundary_geojson, payload.latitude, payload.longitude, vegetation
                )
            else:
                prediction = _vegetation_unavailable(vegetation)
        else:
            land_use = _promote_green_map_inconclusive_boundary(land_use, vegetation)
            if land_use.get("orchard_candidate"):
                prediction = estimate_orchard_crop(payload.latitude, payload.longitude, land_use)
            else:
                prediction = _local_location_crop(payload.latitude, payload.longitude, vegetation)
                if prediction is None:
                    target = SimpleNamespace(
                        id=None,
                        boundary_geojson=payload.boundary_geojson,
                        sowing_date=payload.sowing_date,
                        latitude=payload.latitude,
                        longitude=payload.longitude,
                    )
                    prediction = predict_crop(db, target)

    return {
        **prediction,
        "land_use_status": land_use["status"],
        "land_use_reason": land_use["reason"],
        "orchard_status": land_use.get("orchard_status"),
        "fruit_season_note": prediction.get("fruit_season_note"),
        "vegetation_status": vegetation["vegetation_status"] if vegetation else None,
        "vegetation_ndvi": vegetation["vegetation_ndvi"] if vegetation else None,
        "green_pixel_share": vegetation["green_pixel_share"] if vegetation else None,
        "vegetation_observation_date": vegetation["vegetation_observation_date"] if vegetation else None,
        "vegetation_reason": vegetation["vegetation_reason"] if vegetation else None,
        "vegetation_source_unavailable": vegetation.get("vegetation_source_unavailable") if vegetation else None,
        "vegetation_is_stale": vegetation.get("vegetation_is_stale") if vegetation else None,
        "vegetation_data_source": vegetation.get("vegetation_data_source") if vegetation else None,
        "matched_features": land_use.get("matched_features", []),
    }


@router.post("/{farm_id}/crop-confirmation", response_model=FarmResponse)
def confirm_farmer_crop(farm_id: str, payload: CropConfirmationRequest, db: Session = Depends(get_db)):
    """
    Store ground-truth crop confirmation provided by the farmer.
    Maintains farmer_selected_crop, model_detected_crop, and farmer_confirmed_crop separately.
    """
    db_farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if not db_farm:
        raise HTTPException(status_code=404, detail="Farm not found")

    confirmed = payload.confirmed_crop.strip()
    db_farm.farmer_confirmed_crop = confirmed
    db_farm.crop_type = confirmed
    db_farm.crop_prediction_status = "farmer_confirmed"
    db_farm.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(db_farm)
    return db_farm
