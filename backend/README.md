# AgriTwin Nexus — Backend REST API Engine

FastAPI backend providing REST endpoints for user authentication and spatial farm digital twin management.

---

## ⚡ Quick Start

### 1. Setup Virtual Environment
```bash
cd backend
python -m venv venv
# On Windows PowerShell:
.\venv\Scripts\Activate.ps1
```

### 2. Install Dependencies
```bash
pip install -r requirements.txt
```

### 3. Run FastAPI Development Server
```bash
uvicorn app.main:app --reload --port 8000
```
Swagger API documentation available at `http://localhost:8000/docs`.

## Farm email reports and alerts

After a farm is saved, the backend runs crop analysis and fetches the local weather forecast in the background. It emails the account address a farm summary with a PDF attachment. A background job also sends a weather update email to every registered farmer every five minutes by default.

Configure SMTP in `backend/.env` (keep this file private):

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-sender@gmail.com
SMTP_PASSWORD=your-mail-provider-app-password
SMTP_FROM_EMAIL=your-sender@gmail.com
SMTP_FROM_NAME=AgriTwin Nexus
SMTP_USE_SSL=false
SMTP_USE_TLS=true
ALERT_INTERVAL_SECONDS=300
```

Use an app password or provider credential, not your normal mailbox password. The SMTP provider's free quota and sending rules still apply. A five-minute interval sends up to 288 alert emails per account per day; set `ALERT_INTERVAL_SECONDS` higher to reduce volume, or set it to `0` to disable scheduled alerts.

The built-in scheduler runs inside the API process, so use one backend worker while it is enabled. Each additional worker would send its own copy of every scheduled alert.

Farm coordinates inside the app's approximate Maharashtra bounds, or a saved profile state of Maharashtra, select Marathi. Other locations use the farmer's saved app language. Marathi/Hindi PDF text uses a Devanagari TrueType font; Windows Nirmala is detected automatically when available, or set `REPORT_PDF_FONT_PATH` to a Devanagari font path on the server. Without one, the PDF uses English labels while the email remains localized.

The weather forecast includes estimated surface soil temperature/moisture and daily temperature/humidity ranges. It does not provide lab soil NPK/pH measurements, so the email does not prescribe fertilizer or dosage without a soil test and verified crop stage.

## Satellite spectral crop classifier

The classifier uses cloud-masked Sentinel-2 L2A time-series (B2–B12, NDVI,
NDRE, and NDMI) and a Random Forest trained from farmer-confirmed farm records.
It does not treat the crop selected during farm registration as a model result.

To enable Earth Engine on a developer machine:

1. Set `GEE_PROJECT_ID` in `backend/.env` to a Google Cloud project registered
   for Earth Engine.
2. Authenticate with the account that has access to that project:
   `.\venv\Scripts\python.exe -c "import ee; ee.Authenticate()"`
3. Confirm at least 3 farms for each of at least 2 crop types using the
   **Confirm Ground Truth** action in the dashboard.
4. Open a farm and run crop detection. The target farm is excluded from the
   training set for its own prediction.

When there are too few confirmed examples or Earth Engine cannot run, the app
shows a low-confidence regional/seasonal estimate after the boundary passes the
farm and current-vegetation checks. The result is labeled **Unverified Regional
Estimate**, has no model confidence score, and is explicitly not presented as a
Sentinel-2 crop-species classification. Once the label and Earth Engine
requirements above are met, the app switches to the trained spectral model.
Earth Engine requires a registered Cloud project and authentication; a
service-account JSON key can be configured with `GEE_SERVICE_ACCOUNT_KEY_FILE`
instead of interactive auth.

Land use is screened with public OpenStreetMap features and the ESA WorldCover
2021 10 m map. The latter is used only to confirm cropland or reject built-up,
water, and wetland cover; it does not identify a crop species. If WorldCover is
inconclusive, a recent clear Sentinel-2 vegetation check can promote a boundary
to a provisional farm candidate. Mapped water and built-up areas remain
rejected; when recent vegetation cannot be confirmed, crop identification is
withheld.

The three local zones have multiple configured crop options: Kopargaon
(sugarcane, wheat, maize, onion, pomegranate), Padhegaon (wheat, maize,
sugarcane, onion, chickpea), and the Sanjivani College area (maize, wheat,
sugarcane, onion, chickpea). A stable coordinate grid combines roughly 40 m
east/west cells with broader north/south bands to select one configured option
per field. Nearby fields may receive different values. These are not species
classifications or calibrated confidence scores.

Before applying a local option, the boundary must be a mapped farm candidate or
have current green vegetation when land-cover maps are inconclusive, and a
recent public Sentinel-2 L2A scene must show active green vegetation. The
vegetation check uses a clear-pixel NDVI threshold; NDVI confirms green cover,
not the crop species. Bare or inconclusive boundaries show a popup and withhold
crop identification. Mapped water or built-up boundaries are also rejected.
Other verified green cropland uses the labeled Sentinel-2 model described
above.

Mapped orchards and vineyards are handled before the local crop grid. A mapped
fruit/vine crop tag is used when present; otherwise the result is a regional
seasonal leading estimate. The result includes a separate Maharashtra fruit
calendar note. It never claims Sentinel-2 has detected fruit or ripeness: the
calendar is an estimate and the farmer must confirm what is on the trees.

---

## 📡 REST API Endpoints Reference

### Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` — Register a new farmer account
- `POST /api/v1/auth/login` — Authenticate session and receive JWT token

### Farm Management (`/api/v1/farms`)
- `POST /api/v1/farms` — Save new farm details & GeoJSON boundary polygon
- `GET /api/v1/farms` — Fetch all registered farms for active user
- `GET /api/v1/farms/{farm_id}` — Get single farm metadata & boundary
- `PUT /api/v1/farms/{farm_id}` — Update farm metadata & GeoJSON polygon vertices
- `DELETE /api/v1/farms/{farm_id}` — Remove farm record
