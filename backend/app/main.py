import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text
from app.core.config import settings
from app.database.session import engine, Base
import app.models.user
import app.models.farm
from app.api.v1.auth import router as auth_router
from app.api.v1.farms import router as farms_router
from app.api.v1.weather import router as weather_router

# Auto-create all Database Tables & Migrate New Columns
try:
    Base.metadata.create_all(bind=engine)
    with engine.connect() as conn:
        try:
            # 1. Farms Table Migration
            columns_farms = {column["name"] for column in inspect(conn).get_columns("farms")}
            new_cols_farms = [
                ("farmer_selected_crop", "VARCHAR"),
                ("model_detected_crop", "VARCHAR"),
                ("model_confidence", "FLOAT"),
                ("farmer_confirmed_crop", "VARCHAR"),
                ("crop_prediction_status", "VARCHAR DEFAULT 'pending_analysis'"),
                ("last_satellite_observation", "JSON"),
                ("last_weather_update", "JSON")
            ]
            for col_name, col_type in new_cols_farms:
                if col_name not in columns_farms:
                    conn.execute(text(f"ALTER TABLE farms ADD COLUMN {col_name} {col_type}"))
                    print(f"Migrated column '{col_name}' into farms table.")

            # 2. Users Table Migration
            columns_users = {column["name"] for column in inspect(conn).get_columns("users")}
            new_cols_users = [
                ("mobile_number", "VARCHAR"),
                ("state", "VARCHAR"),
                ("district", "VARCHAR"),
                ("village", "VARCHAR"),
                ("preferred_language", "VARCHAR DEFAULT 'en'")
            ]
            for col_name, col_type in new_cols_users:
                if col_name not in columns_users:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}"))
                    print(f"Migrated column '{col_name}' into users table.")

            conn.commit()
        except Exception as mig_err:
            print("Migration notice:", mig_err)

    print("Database tables initialized & migrated successfully.")
except Exception as e:
    print("Database initialization notice:", e)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    alert_task = None
    if settings.ALERT_INTERVAL_SECONDS > 0 and settings.SMTP_HOST and settings.SMTP_FROM_EMAIL:
        from app.services.farm_notification_service import periodic_alert_loop

        alert_task = asyncio.create_task(periodic_alert_loop())
    try:
        yield
    finally:
        if alert_task:
            alert_task.cancel()
            try:
                await alert_task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="AgriTwin Nexus Platform — Farm Module REST API Service",
    lifespan=lifespan,
)

# Configure CORS Middleware for React Frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production specify frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(farms_router, prefix=settings.API_V1_STR)
app.include_router(weather_router, prefix=settings.API_V1_STR)

@app.get("/", tags=["Health Check"])
def root_health_check():
    return {
        "status": "online",
        "platform": "AgriTwin Nexus API Engine",
        "current_module": "Module 6: Farm Module",
        "docs": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
