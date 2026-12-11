import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { farmService, CROP_OPTIONS } from '../services/farmService';
import { cropDetectionEngine } from '../services/cropDetectionEngine';
import FarmMap from '../components/FarmMap';
import { useLanguage } from '../context/LanguageContext';
import { riskEngine } from '../services/riskEngine';
import {
  ArrowLeft,
  Edit2,
  Sprout,
  Calendar,
  Layers,
  Code2,
  Cpu,
  ShieldCheck,
  Satellite,
  Compass,
  Activity,
  ShieldAlert,
  TrendingUp,
  Sparkles,
  CloudSun,
  RefreshCw,
  CheckCircle2,
  ChevronDown
} from 'lucide-react';

export default function ViewFarmPage() {
  const { id } = useParams();
  const { t } = useLanguage();
  const [farm, setFarm] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGeoJson, setShowGeoJson] = useState(false);
  const [isChangingCrop, setIsChangingCrop] = useState(false);
  const [selectedCrop, setSelectedCrop] = useState('');
  const [detectedInfo, setDetectedInfo] = useState(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [riskSummary, setRiskSummary] = useState(null);
  const [isRiskAnalyzing, setIsRiskAnalyzing] = useState(false);

  useEffect(() => {
    loadFarm();
  }, [id]);

  const loadFarm = async () => {
    setIsLoading(true);
    try {
      const data = await farmService.getFarmById(id);
      setFarm(data);
      if (data) {
        setSelectedCrop(data.cropType);
        if (data.boundary && data.latitude && data.longitude) {
          runAiDetection(data.boundary, data.latitude, data.longitude, data.cropType, data.sowingDate, data.areaHectares, data.id);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to load farm details.');
    } finally {
      setIsLoading(false);
    }
  };

  const runAiDetection = async (boundary, lat, lng, cropHint = null, sowingDate = null, areaHectares = null, farmId = null) => {
    setIsDetecting(true);
    try {
      const res = await cropDetectionEngine.detectCropFromSpectralSignature(
        boundary,
        lat,
        lng,
        cropHint,
        { sowingDate, areaHectares, farmId }
      );
      setDetectedInfo(res);
    } catch (err) {
      console.error('AI Detection Error:', err);
    } finally {
      setIsDetecting(false);
    }
  };

  useEffect(() => {
    const rawWeather = farm?.lastWeatherUpdate;
    const current = rawWeather?.current;
    const ndvi = detectedInfo?.vegetationNdvi;
    const cropName = (detectedInfo?.detectedCropName || '').toLowerCase();
    const cropSpeciesAvailable = cropName && cropName !== 'uncertain / unspecified' && !cropName.includes('species unverified');
    if (
      !detectedInfo ||
      !cropSpeciesAvailable ||
      detectedInfo.predictionStatus === 'non_farm_area' ||
      detectedInfo.vegetationStatus !== 'vegetated' ||
      ndvi === null || ndvi === undefined || !Number.isFinite(Number(ndvi)) ||
      rawWeather?.status !== 'available' || !current
    ) {
      setRiskSummary(null);
      setIsRiskAnalyzing(false);
      return undefined;
    }

    let cancelled = false;
    setIsRiskAnalyzing(true);
    const riskFarm = {
      ...farm,
      cropType: detectedInfo.detectedCropName,
      model_detected_crop: detectedInfo.detectedCropName
    };
    const indices = { current: { NDVI: Number(ndvi) } };
    const weather = {
      current: {
        tempCelsius: current.temperature_c,
        humidityPercent: current.humidity_percent,
        rainfallMm: current.rainfall_mm
      }
    };

    riskEngine.evaluateFarmRisks(riskFarm, indices, weather)
      .then((result) => {
        if (!cancelled) setRiskSummary(result);
      })
      .catch((analysisError) => {
        console.warn('Farm risk screening unavailable:', analysisError);
        if (!cancelled) setRiskSummary(null);
      })
      .finally(() => {
        if (!cancelled) setIsRiskAnalyzing(false);
      });

    return () => { cancelled = true; };
  }, [farm, detectedInfo]);

  const handleUpdateCrop = async (newCrop) => {
    if (!farm || !newCrop) return;
    setIsChangingCrop(true);
    try {
      const updated = await farmService.updateFarm(farm.id, {
        ...farm,
        cropType: newCrop
      });
      setFarm(updated || { ...farm, cropType: newCrop });
      setSelectedCrop(newCrop);
      if (farm.boundary && farm.latitude && farm.longitude) {
        runAiDetection(farm.boundary, farm.latitude, farm.longitude, newCrop, farm.sowingDate, farm.areaHectares, farm.id);
      }
    } catch (err) {
      console.error('Failed to update crop:', err);
    } finally {
      setIsChangingCrop(false);
    }
  };

  if (isLoading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={{ color: '#22e58a', fontFamily: 'Space Grotesk, sans-serif', marginTop: '1rem', letterSpacing: '0.05em' }}>
          LOADING DIGITAL TWIN TELEMETRY...
        </p>
      </div>
    );
  }

  if (error || !farm) {
    return (
      <div style={styles.errorCard}>
        <h3 style={{ color: '#f87171', fontFamily: 'Space Grotesk, sans-serif', margin: 0 }}>Farm Record Not Found</h3>
        <p style={{ color: '#94a3b8', margin: 0 }}>{error || 'The requested digital twin record does not exist.'}</p>
        <Link to="/farms" style={styles.backBtnAction}>
          <ArrowLeft size={16} />
          <span>Return to Farms Dock</span>
        </Link>
      </div>
    );
  }

  const rawWeather = farm.lastWeatherUpdate?.status === 'available' ? farm.lastWeatherUpdate : null;
  const currentWeather = rawWeather?.current || null;
  const ndvi = Number.isFinite(Number(detectedInfo?.vegetationNdvi))
    && detectedInfo?.vegetationNdvi !== null
    && detectedInfo?.vegetationNdvi !== undefined
    ? Number(detectedInfo.vegetationNdvi)
    : null;
  const cropSignal = !detectedInfo
    ? 'Waiting for boundary analysis'
    : detectedInfo.vegetationStatus !== 'vegetated'
      ? 'Active vegetation not confirmed'
      : ndvi === null
        ? 'NDVI unavailable'
        : ndvi >= 0.55
        ? 'Strong green canopy signal'
        : ndvi >= 0.3
          ? 'Moderate green canopy signal'
          : 'Weak green canopy signal';
  const topRisk = riskSummary?.diseases?.slice().sort((a, b) => b.probability - a.probability)[0] || null;
  const moduleRecommendations = [];
  if (detectedInfo?.vegetationStatus === 'vegetated') {
    moduleRecommendations.push('Green cover is present. Inspect plants directly before treating; NDVI is not a pest or disease diagnosis.');
  } else if (detectedInfo && detectedInfo.vegetationStatus !== 'vegetated') {
    moduleRecommendations.push('The latest vegetation check did not confirm active green cover, so crop-specific advice is withheld.');
  }
  if (currentWeather) {
    const currentRain = Number(currentWeather.rainfall_mm || 0);
    const wind = Number(currentWeather.wind_speed_kmh || 0);
    const forecastRainRisk = (rawWeather.forecast || []).some((day) => Number(day.rainProbability || 0) >= 70);
    if (currentRain > 1 || forecastRainRisk) {
      moduleRecommendations.push('Rain is occurring or likely in the forecast. Recheck conditions before spraying.');
    } else if (wind > 18) {
      moduleRecommendations.push('Wind is elevated. Recheck spray drift conditions before spraying.');
    } else {
      moduleRecommendations.push('Current rain and wind checks show no immediate spray-weather warning. Follow product labels and field scouting.');
    }
  }
  if (topRisk && topRisk.riskLevel !== 'Low') {
    moduleRecommendations.push(`Scout for ${topRisk.name} symptoms; this is a weather-based screening signal, not a confirmed diagnosis.`);
  }
  if (moduleRecommendations.length === 0) {
    moduleRecommendations.push('Live weather or vegetation data is not available yet; no field action is inferred.');
  }

  return (
    <div style={styles.container} className="animate-fade-in">
      {/* Header Bar */}
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Link to="/farms" style={styles.backBtn} title="Back to farms list">
            <ArrowLeft size={18} color="#22e58a" />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <h1 style={styles.title}>{farm.farmName}</h1>
              <span style={styles.activeBadge}>
                <span style={styles.livePulse}></span>
                {(farm.status || 'Active').toUpperCase()}
              </span>
              <span style={styles.roiTag}>
                <Satellite size={12} color="#00d9ff" />
                SENTINEL-2 ROI ACTIVE
              </span>
            </div>
            <p style={styles.subtitle}>Digital Twin Spatial Polygon & Spectral ROI Specification</p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link to={`/digital-twin`} style={styles.twinActionBtn}>
            <Activity size={16} />
            <span>Launch 3D Twin View</span>
          </Link>
          <Link to={`/farms/edit/${farm.id}`} className="cyber-gradient-btn" style={{ padding: '0.625rem 1.25rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Edit2 size={16} />
            <span>Edit Polygon ROI</span>
          </Link>
        </div>
      </div>

      {/* Primary Grid Layout */}
      <div style={styles.contentGrid}>
        {/* Left Column: Farm Specs & GeoJSON Payload Inspector */}
        <div style={styles.leftCol}>
          <div style={styles.specCard}>
            <div style={styles.cardHeader}>
              <div style={styles.iconCircle}>
                <Sprout size={18} color="#22e58a" />
              </div>
              <div>
                <h3 style={styles.sectionHeading}>Spatial Vector Telemetry</h3>
                <span style={{ fontSize: '0.725rem', color: '#64748b' }}>Plot ID: {farm.id}</span>
              </div>
            </div>

            <div style={styles.specList}>
              <div style={styles.specItem}>
                <div style={styles.specLabelGroup}>
                  <Sprout size={15} color="#22e58a" />
                  <span style={styles.specLabel}>{t('crop_type')}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <select
                    value={farm.cropType}
                    onChange={(e) => handleUpdateCrop(e.target.value)}
                    disabled={isChangingCrop}
                    style={{
                      padding: '0.35rem 0.65rem',
                      fontSize: '0.85rem',
                      fontWeight: '700',
                      borderRadius: '8px',
                      border: '1px solid rgba(34, 229, 138, 0.35)',
                      backgroundColor: 'rgba(15, 27, 21, 0.9)',
                      color: '#22e58a',
                      cursor: 'pointer'
                    }}
                  >
                    {CROP_OPTIONS.map((c) => (
                      <option key={c} value={c} style={{ background: '#0b1612', color: '#ffffff' }}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Active Crop Specifications Box */}
              {(() => {
                const profile = cropDetectionEngine.getCropProfile(farm.cropType);
                return (
                  <div style={{
                    padding: '0.75rem 0.85rem',
                    borderRadius: '12px',
                    background: 'rgba(34, 229, 138, 0.05)',
                    border: '1px solid rgba(34, 229, 138, 0.25)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.4rem',
                    marginTop: '0.4rem',
                    marginBottom: '0.4rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#22e58a', fontFamily: 'Space Grotesk, sans-serif' }}>
                        🌱 ACTIVE CROP AGRONOMIC PROFILE
                      </span>
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        {profile.category}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Optimal Temp Window:</span>
                      <b style={{ color: '#00d9ff' }}>{profile.optimalTempMin}°C – {profile.optimalTempMax}°C</b>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Water Requirement:</span>
                      <b style={{ color: '#ffffff' }}>{profile.waterRequirementMm}</b>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', display: 'flex', justifyContent: 'space-between' }}>
                      <span>Critical Stage:</span>
                      <b style={{ color: '#fbbf24' }}>{profile.criticalStage}</b>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '0.2rem', borderTop: '1px solid rgba(255, 255, 255, 0.08)', paddingTop: '0.35rem' }}>
                      <strong style={{ color: '#f87171' }}>Key Risk Vectors:</strong> {profile.primaryThreats?.join(', ')}
                    </div>
                  </div>
                );
              })()}

              {/* AI Spectral Signature Detection Result Box */}
              {detectedInfo && (
                <div style={{
                  padding: '0.75rem 0.85rem',
                  borderRadius: '12px',
                  background: 'rgba(0, 217, 255, 0.06)',
                  border: '1px solid rgba(0, 217, 255, 0.25)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: '800', color: '#00d9ff', fontFamily: 'Space Grotesk, sans-serif' }}>
                      {detectedInfo.detectionSource?.startsWith('Configured local crop rule')
                        ? 'CONFIGURED LOCATION CROP RULE'
                        : detectedInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                          ? 'ORCHARD & FRUIT SEASON ESTIMATE'
                        : detectedInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                          ? 'REGIONAL & SEASONAL ESTIMATE'
                        : ['not_vegetated', 'vegetation_inconclusive', 'vegetation_unverified'].includes(detectedInfo.vegetationStatus)
                          ? 'SENTINEL-2 VEGETATION CHECK'
                        : detectedInfo.landUseStatus && detectedInfo.landUseStatus !== 'farm_candidate'
                          ? 'LAND-USE SCREENING'
                          : 'SATELLITE SPECTRAL CROP CLASSIFIER'}
                    </span>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      color: detectedInfo.isCalibrated ? '#22e58a' : '#fbbf24',
                      background: detectedInfo.isCalibrated ? 'rgba(34, 229, 138, 0.15)' : 'rgba(251, 191, 36, 0.15)',
                      padding: '0.1rem 0.4rem',
                      borderRadius: '4px'
                    }}>
                      {isDetecting
                        ? 'ANALYZING...'
                        : detectedInfo.detectionSource?.startsWith('Configured local crop rule')
                          ? 'LOCAL CROP RULE'
                        : detectedInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                          ? 'SEASONAL ORCHARD ESTIMATE'
                        : detectedInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                          ? 'UNVERIFIED REGIONAL ESTIMATE'
                        : detectedInfo.landUseStatus === 'non_farm'
                          ? 'NON-FARM AREA'
                        : detectedInfo.landUseStatus === 'unclassified'
                          ? 'LAND USE UNKNOWN'
                        : detectedInfo.vegetationStatus === 'not_vegetated'
                          ? 'NO GREEN VEGETATION'
                        : ['vegetation_inconclusive', 'vegetation_unverified'].includes(detectedInfo.vegetationStatus)
                          ? 'VEGETATION UNKNOWN'
                        : detectedInfo.predictionStatus === 'model_not_trained'
                          ? 'TRAINING DATA NEEDED'
                          : detectedInfo.predictionStatus === 'satellite_unavailable'
                            ? 'SATELLITE OFFLINE'
                            : detectedInfo.predictionStatus === 'low_confidence'
                              ? `LOW CONFIDENCE · ${detectedInfo.confidenceScore}%`
                              : `${detectedInfo.confidenceScore}% MODEL CONFIDENCE`}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.825rem', color: '#ffffff', fontWeight: '700' }}>
                    {detectedInfo.landUseStatus === 'non_farm'
                      ? 'Classifier Status: '
                      : detectedInfo.landUseStatus === 'unclassified'
                        ? 'Unable to classify area: '
                      : detectedInfo.vegetationStatus === 'not_vegetated'
                        ? 'No crop identified: '
                      : ['vegetation_inconclusive', 'vegetation_unverified'].includes(detectedInfo.vegetationStatus)
                        ? 'Unable to verify vegetation: '
                      : detectedInfo.detectionSource?.startsWith('Configured local crop rule')
                      ? 'Location Crop Rule: '
                      : detectedInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                      ? 'Possible orchard crop: '
                      : detectedInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                      ? 'Regional estimate: '
                      : detectedInfo.predictionStatus === 'prediction_available' || detectedInfo.predictionStatus === 'low_confidence'
                        ? 'Spectral Model Prediction: '
                      : 'Classifier Status: '}
                    <span style={{ color: '#22e58a' }}>{detectedInfo.detectedCropName}</span>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#94a3b8', lineHeight: '1.35' }}>
                    {detectedInfo.reasoning}
                  </p>

                  {detectedInfo.fruitSeasonNote && (
                    <p style={{ margin: 0, fontSize: '0.75rem', color: '#fcd34d', lineHeight: '1.35' }}>
                      <strong>Fruit season estimate: </strong>{detectedInfo.fruitSeasonNote}
                    </p>
                  )}

                  {detectedInfo.detectedCropName !== 'Uncertain / Unspecified' && farm.cropType !== detectedInfo.detectedCropName && (
                    <button
                      type="button"
                      onClick={() => handleUpdateCrop(detectedInfo.detectedCropName)}
                      disabled={isChangingCrop}
                      style={{
                        marginTop: '0.2rem',
                        padding: '0.3rem 0.6rem',
                        fontSize: '0.725rem',
                        fontWeight: '700',
                        borderRadius: '6px',
                        backgroundColor: '#16a34a',
                        color: '#ffffff',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <CheckCircle2 size={12} />
                      Sync Farm Crop to AI Detection ({detectedInfo.detectedCropName})
                    </button>
                  )}
                </div>
              )}

              <div style={styles.specItem}>
                <div style={styles.specLabelGroup}>
                  <Calendar size={15} color="#00d9ff" />
                  <span style={styles.specLabel}>{t('sowing_date')}</span>
                </div>
                <span style={styles.specVal}>{farm.sowingDate}</span>
              </div>

              <div style={styles.specItem}>
                <div style={styles.specLabelGroup}>
                  <Layers size={15} color="#fbbf24" />
                  <span style={styles.specLabel}>{t('field_area')}</span>
                </div>
                <span style={styles.specVal}>
                  <b style={{ color: '#22e58a' }}>{farm.areaHectares} {t('hectares')}</b>{' '}
                  <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>({farm.areaAcres} {t('acres')})</span>
                </span>
              </div>

              <div style={styles.specItem}>
                <div style={styles.specLabelGroup}>
                  <Compass size={15} color="#38bdf8" />
                  <span style={styles.specLabel}>{t('location')}</span>
                </div>
                <span style={{ ...styles.specVal, fontFamily: 'Space Grotesk, sans-serif' }}>
                  {farm.latitude.toFixed(6)}°N, {farm.longitude.toFixed(6)}°E
                </span>
              </div>
            </div>
          </div>

          {/* GeoJSON Polygon Raw Payload Inspection */}
          <div style={styles.geoJsonCard}>
            <div style={styles.geoJsonHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Code2 size={16} color="#00d9ff" />
                <h4 style={styles.subHeading}>GeoJSON Polygon Boundary Payload</h4>
              </div>
              <button
                type="button"
                style={styles.inspectBtn}
                onClick={() => setShowGeoJson(!showGeoJson)}
              >
                {showGeoJson ? 'Hide Payload' : 'Inspect GeoJSON'}
              </button>
            </div>

            {showGeoJson && (
              <pre style={styles.jsonCodeBlock}>
                {JSON.stringify(farm.boundary, null, 2)}
              </pre>
            )}
          </div>

          {/* Future Integration Readiness Badge */}
          <div style={styles.integrationCard}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.4rem' }}>
              <ShieldCheck size={18} color="#22e58a" />
              <span style={{ fontWeight: '700', fontSize: '0.85rem', color: '#22e58a', fontFamily: 'Space Grotesk, sans-serif' }}>
                {detectedInfo?.vegetationObservationDate
                  ? 'Public Sentinel-2 Observation Available'
                  : isDetecting ? 'Checking Sentinel-2 Observation' : 'Sentinel-2 Observation Unavailable'}
              </span>
            </div>
            <p style={{ fontSize: '0.775rem', color: '#94a3b8', margin: 0, lineHeight: '1.45' }}>
              The current boundary check reads public Sentinel-2 data for vegetation and NDVI. This view does not claim an Earth Engine ingestion pipeline or use canopy greenness alone to confirm crop species.
            </p>
          </div>
        </div>

        {/* Right Column: Read-Only Leaflet Map displaying Polygon */}
        <div style={styles.rightCol}>
          <div style={styles.mapCard}>
            <div style={styles.cardHeader}>
              <div style={{ ...styles.iconCircle, background: 'rgba(0, 217, 255, 0.1)', borderColor: 'rgba(0, 217, 255, 0.3)' }}>
                <Cpu size={18} color="#00d9ff" />
              </div>
              <div>
                <h3 style={styles.sectionHeading}>Spatial Vector Boundary Map</h3>
                <span style={{ fontSize: '0.725rem', color: '#64748b' }}>Farm boundary preview</span>
              </div>
            </div>

            <div style={{ height: '360px', width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              <FarmMap
                initialLat={farm.latitude}
                initialLng={farm.longitude}
                initialBoundary={farm.boundary}
                readOnly={true}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Farm Digital Twin Foundation Modules Section */}
      <div style={styles.digitalTwinSection}>
        <div style={styles.dtSectionHeader}>
          <div>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Latest Farm Analysis</h2>
            <p style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)', margin: '2px 0 0 0' }}>
              Live observations and screening results for <b>{farm.farmName}</b>
            </p>
          </div>
          <span className="badge badge-primary">{isDetecting ? 'ANALYZING' : 'FIELD SUMMARY'}</span>
        </div>

        <div style={styles.moduleCardsGrid}>
          <AnalysisModuleCard
            Icon={Satellite}
            title="Satellite Monitoring"
            status={isDetecting ? 'ANALYZING' : detectedInfo?.vegetationObservationDate ? 'OBSERVATION' : 'UNAVAILABLE'}
            tone={detectedInfo?.vegetationObservationDate ? 'green' : 'amber'}
          >
            {detectedInfo?.vegetationObservationDate ? (
              <>
                <AnalysisMetric label="Sentinel-2 date" value={detectedInfo.vegetationObservationDate} />
                <AnalysisMetric label="Mean NDVI" value={ndvi === null ? '—' : ndvi.toFixed(2)} />
                <AnalysisMetric label="Green pixel share" value={detectedInfo.greenPixelShare == null ? '—' : `${Math.round(detectedInfo.greenPixelShare * 100)}%`} />
                <p style={styles.moduleNote}>Vegetation screen only; it does not identify species.</p>
              </>
            ) : (
              <p style={styles.moduleNote}>{isDetecting ? 'Reading a recent clear Sentinel-2 observation…' : detectedInfo?.vegetationReason || 'No usable Sentinel-2 observation was returned for this boundary.'}</p>
            )}
          </AnalysisModuleCard>

          <AnalysisModuleCard
            Icon={Activity}
            title="Crop Health"
            status={detectedInfo?.vegetationStatus === 'vegetated' ? 'CANOPY SCREEN' : isDetecting ? 'ANALYZING' : 'NO RESULT'}
            tone={detectedInfo?.vegetationStatus === 'vegetated' ? 'green' : 'amber'}
          >
            <AnalysisMetric label="Crop estimate" value={detectedInfo?.detectedCropName || 'Waiting for prediction'} />
            <AnalysisMetric label="Canopy signal" value={cropSignal} />
            <p style={styles.moduleNote}>Based on one current NDVI screen; not a full crop-health or disease diagnosis.</p>
          </AnalysisModuleCard>

          <AnalysisModuleCard
            Icon={CloudSun}
            title="Weather Telemetry"
            status={currentWeather ? 'OPEN-METEO' : 'UNAVAILABLE'}
            tone={currentWeather ? 'green' : 'amber'}
          >
            {currentWeather ? (
              <>
                <AnalysisMetric label="Temperature" value={`${currentWeather.temperature_c}°C`} />
                <AnalysisMetric label="Humidity" value={`${currentWeather.humidity_percent}%`} />
                <AnalysisMetric label="Rain now" value={`${currentWeather.rainfall_mm} mm`} />
                <p style={styles.moduleNote}>Updated {farm.lastWeatherUpdate.last_updated || 'from the current weather feed'}.</p>
              </>
            ) : (
              <p style={styles.moduleNote}>Current weather could not be fetched for this farm location.</p>
            )}
          </AnalysisModuleCard>

          <AnalysisModuleCard
            Icon={ShieldAlert}
            title="Risk Analysis"
            status={isRiskAnalyzing ? 'ANALYZING' : riskSummary ? 'RULE-BASED SCREEN' : detectedInfo?.detectedCropName?.toLowerCase().includes('species unverified') ? 'NEEDS CROP SPECIES' : 'NEEDS LIVE DATA'}
            tone={riskSummary ? 'amber' : 'neutral'}
          >
            {riskSummary ? (
              <>
                <AnalysisMetric label="Overall screen" value={riskSummary.overallRiskLevel} />
                <AnalysisMetric label="Main item to scout" value={topRisk?.name || 'No specific concern'} />
                <p style={styles.moduleNote}>Weather-and-crop rules only; this is not a confirmed pest diagnosis.</p>
              </>
            ) : (
              <p style={styles.moduleNote}>{isRiskAnalyzing ? 'Combining the latest NDVI and farm weather…' : detectedInfo?.detectedCropName?.toLowerCase().includes('species unverified') ? 'Confirm the fruit/crop species before applying a crop-specific risk screen.' : 'Risk screening requires a crop species, a current vegetation observation, and current weather.'}</p>
            )}
          </AnalysisModuleCard>

          <AnalysisModuleCard
            Icon={TrendingUp}
            title="Yield Estimation"
            status="NEEDS HARVEST DATA"
            tone="neutral"
          >
            <p style={styles.moduleNote}>No tonnage is shown: this project has no calibrated yield model or farm harvest history. Crop variety, planting density, and harvest records are needed for a useful estimate.</p>
          </AnalysisModuleCard>

          <AnalysisModuleCard
            Icon={Sparkles}
            title="Recommendations"
            status={moduleRecommendations.length && (currentWeather || detectedInfo) ? 'FIELD SCREEN' : 'NEEDS LIVE DATA'}
            tone={currentWeather || detectedInfo ? 'green' : 'neutral'}
          >
            <ul style={styles.moduleRecommendationList}>
              {moduleRecommendations.slice(0, 3).map((recommendation, index) => (
                <li key={`${index}-${recommendation}`}>{recommendation}</li>
              ))}
            </ul>
          </AnalysisModuleCard>
        </div>
      </div>
    </div>
  );
}

function AnalysisModuleCard({ Icon, title, status, tone = 'neutral', children }) {
  const tones = {
    green: { color: '#22e58a', background: 'rgba(34, 229, 138, 0.12)', border: '1px solid rgba(34, 229, 138, 0.24)' },
    amber: { color: '#fbbf24', background: 'rgba(251, 191, 36, 0.12)', border: '1px solid rgba(251, 191, 36, 0.24)' },
    neutral: { color: '#cbd5e1', background: 'rgba(148, 163, 184, 0.1)', border: '1px solid rgba(148, 163, 184, 0.2)' }
  };
  return (
    <div className="card" style={styles.moduleCard}>
      <div style={styles.moduleCardHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
          <Icon size={18} color="var(--color-teal)" />
          <h4 style={{ margin: 0, fontSize: '0.95rem' }}>{title}</h4>
        </div>
        <span style={{ ...tones[tone], borderRadius: '999px', fontSize: '0.62rem', fontWeight: 800, padding: '0.22rem 0.48rem', whiteSpace: 'nowrap' }}>
          {status}
        </span>
      </div>
      <div style={styles.emptyStateContainer}>{children}</div>
    </div>
  );
}

function AnalysisMetric({ label, value }) {
  return (
    <div style={styles.moduleMetric}>
      <span>{label}</span>
      <strong style={styles.moduleMetricValue}>{value}</strong>
    </div>
  );
}

const styles = {
  container: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.5rem'
  },
  loadingContainer: {
    padding: '6rem 2rem',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center'
  },
  spinner: {
    width: '40px',
    height: '40px',
    border: '3px solid rgba(34, 229, 138, 0.15)',
    borderTop: '3px solid #22e58a',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  errorCard: {
    padding: '3rem',
    textAlign: 'center',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '1rem',
    background: 'rgba(15, 27, 21, 0.72)',
    borderRadius: '18px',
    border: '1px solid rgba(239, 68, 68, 0.3)'
  },
  backBtnAction: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.625rem 1.25rem',
    borderRadius: '12px',
    background: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid rgba(255, 255, 255, 0.15)',
    color: '#e2e8f0',
    textDecoration: 'none'
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: '1rem'
  },
  backBtn: {
    width: '40px',
    height: '40px',
    borderRadius: '12px',
    backgroundColor: 'rgba(15, 27, 21, 0.8)',
    border: '1px solid rgba(34, 229, 138, 0.25)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textDecoration: 'none'
  },
  title: {
    fontSize: '1.45rem',
    fontWeight: '800',
    color: '#ffffff',
    margin: 0,
    fontFamily: 'Space Grotesk, sans-serif'
  },
  subtitle: {
    fontSize: '0.825rem',
    color: '#94a3b8',
    margin: '4px 0 0 0'
  },
  activeBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    padding: '0.2rem 0.65rem',
    borderRadius: '9999px',
    background: 'rgba(34, 229, 138, 0.12)',
    border: '1px solid rgba(34, 229, 138, 0.35)',
    color: '#22e58a',
    fontSize: '0.7rem',
    fontWeight: '700',
    letterSpacing: '0.05em',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  livePulse: {
    width: '6px',
    height: '6px',
    borderRadius: '50%',
    backgroundColor: '#22e58a',
    boxShadow: '0 0 8px #22e58a'
  },
  roiTag: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.2rem 0.65rem',
    borderRadius: '9999px',
    background: 'rgba(0, 217, 255, 0.1)',
    border: '1px solid rgba(0, 217, 255, 0.25)',
    color: '#00d9ff',
    fontSize: '0.7rem',
    fontWeight: '700',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  twinActionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.625rem 1.25rem',
    borderRadius: '12px',
    background: 'rgba(0, 217, 255, 0.12)',
    border: '1px solid rgba(0, 217, 255, 0.35)',
    color: '#00d9ff',
    textDecoration: 'none',
    fontWeight: '700',
    fontSize: '0.825rem',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  contentGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1.5fr',
    gap: '1.5rem',
    alignItems: 'start'
  },
  leftCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem'
  },
  rightCol: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem'
  },
  specCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
    background: 'rgba(15, 27, 21, 0.72)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(34, 229, 138, 0.18)',
    borderRadius: '18px',
    padding: '1.5rem',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)'
  },
  cardHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    paddingBottom: '0.875rem',
    borderBottom: '1px solid rgba(255, 255, 255, 0.08)'
  },
  iconCircle: {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    background: 'rgba(34, 229, 138, 0.1)',
    border: '1px solid rgba(34, 229, 138, 0.25)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  sectionHeading: {
    margin: 0,
    fontSize: '1.05rem',
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  subHeading: {
    margin: 0,
    fontSize: '0.875rem',
    fontWeight: '700',
    color: '#e2e8f0',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  specList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.875rem'
  },
  specItem: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0.75rem 0.875rem',
    background: 'rgba(8, 17, 13, 0.6)',
    borderRadius: '12px',
    border: '1px solid rgba(255, 255, 255, 0.05)',
    fontSize: '0.85rem'
  },
  specLabelGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem'
  },
  specLabel: {
    color: '#94a3b8',
    fontWeight: '500'
  },
  specVal: {
    fontWeight: '600',
    color: '#f8fafc'
  },
  geoJsonCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
    background: 'rgba(15, 27, 21, 0.72)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(34, 229, 138, 0.18)',
    borderRadius: '18px',
    padding: '1.25rem'
  },
  geoJsonHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  inspectBtn: {
    padding: '0.35rem 0.75rem',
    background: 'rgba(0, 217, 255, 0.1)',
    border: '1px solid rgba(0, 217, 255, 0.3)',
    borderRadius: '8px',
    color: '#00d9ff',
    fontSize: '0.75rem',
    fontWeight: '700',
    cursor: 'pointer',
    fontFamily: 'Space Grotesk, sans-serif'
  },
  jsonCodeBlock: {
    backgroundColor: 'rgba(5, 11, 9, 0.95)',
    color: '#00d9ff',
    padding: '0.875rem',
    borderRadius: '12px',
    border: '1px solid rgba(0, 217, 255, 0.2)',
    fontSize: '0.725rem',
    maxHeight: '220px',
    overflowY: 'auto',
    fontFamily: 'monospace'
  },
  integrationCard: {
    padding: '1.25rem',
    backgroundColor: 'rgba(34, 229, 138, 0.06)',
    border: '1px solid rgba(34, 229, 138, 0.25)',
    borderRadius: '16px'
  },
  mapCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    background: 'rgba(15, 27, 21, 0.72)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(34, 229, 138, 0.18)',
    borderRadius: '18px',
    padding: '1.5rem',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)'
  },
  digitalTwinSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
    paddingTop: '0.5rem'
  },
  dtSectionHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: '0.5rem',
    borderBottom: '1px solid var(--color-border)'
  },
  moduleCardsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '1.25rem'
  },
  moduleCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem'
  },
  moduleCardHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  emptyStateContainer: {
    padding: '0.875rem',
    backgroundColor: 'rgba(8, 17, 13, 0.6)',
    borderRadius: 'var(--radius-md)',
    border: '1px dashed rgba(255, 255, 255, 0.15)'
  },
  emptyStateText: {
    fontSize: '0.8125rem',
    color: 'var(--color-text-secondary)',
    fontStyle: 'italic',
    margin: 0
  },
  moduleMetric: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '0.75rem',
    fontSize: '0.78rem',
    color: '#94a3b8',
    marginBottom: '0.45rem'
  },
  moduleMetricValue: {
    color: '#e2e8f0',
    fontWeight: 700,
    textAlign: 'right',
    minWidth: 0,
    overflowWrap: 'anywhere'
  },
  moduleNote: {
    fontSize: '0.76rem',
    color: '#94a3b8',
    lineHeight: 1.45,
    margin: '0.45rem 0 0'
  },
  moduleRecommendationList: {
    margin: 0,
    paddingLeft: '1.1rem',
    color: '#cbd5e1',
    fontSize: '0.76rem',
    lineHeight: 1.5,
    display: 'grid',
    gap: '0.4rem'
  }
};
