import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import FarmMap from '../components/FarmMap';
import { farmService, CROP_OPTIONS } from '../services/farmService';
import { cropDetectionEngine } from '../services/cropDetectionEngine';
import { calculatePolygonArea, getPolygonCenter } from '../utils/geoUtils';
import { useLanguage } from '../context/LanguageContext';
import { translateCrop } from '../utils/farmerContent';
import { farmerCopy } from '../utils/farmerContent';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import { ArrowLeft, Save, AlertCircle, Sprout, Layers, Calendar, FileText, Crosshair, CheckCircle2, Sparkles, RefreshCw } from 'lucide-react';

export default function EditFarmPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, language } = useLanguage();
  const farmerText = farmerCopy(language);

  const [farmName, setFarmName] = useState('');
  const [cropType, setCropType] = useState('');
  const [sowingDate, setSowingDate] = useState('');
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [boundaryGeoJSON, setBoundaryGeoJSON] = useState(null);
  const [detectedCropInfo, setDetectedCropInfo] = useState(null);
  const [landUseStatus, setLandUseStatus] = useState(null);
  const [isDetecting, setIsDetecting] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadFarmForEditing();
  }, [id]);

  const loadFarmForEditing = async () => {
    setIsLoading(true);
    try {
      const farm = await farmService.getFarmById(id);
      setFarmName(farm.farmName);
      setCropType(farm.cropType);
      setSowingDate(farm.sowingDate);
      setLatitude(farm.latitude);
      setLongitude(farm.longitude);
      setBoundaryGeoJSON(farm.boundary);

      if (farm.boundary && farm.latitude && farm.longitude) {
        runCropDetection(farm.boundary, farm.latitude, farm.longitude, farm.cropType, farm.sowingDate);
      }
    } catch (err) {
      setError(err.message || 'Failed to load farm for editing.');
    } finally {
      setIsLoading(false);
    }
  };

  const runCropDetection = async (boundary, lat, lng, currentCrop = cropType, currentSowingDate = sowingDate) => {
    setIsDetecting(true);
    try {
      const areaStats = calculatePolygonArea(boundary);
      const centroid = getPolygonCenter(boundary);
      const centerLat = centroid?.[0] ?? lat;
      const centerLng = centroid?.[1] ?? lng;
      const result = await cropDetectionEngine.detectCropFromSpectralSignature(
        boundary,
        centerLat,
        centerLng,
        currentCrop || null,
        { sowingDate: currentSowingDate, areaHectares: areaStats.hectares }
      );
      setDetectedCropInfo(result);
      setLandUseStatus(result.landUseStatus);
      return result;
    } catch (err) {
      console.error('Crop detection error in EditFarmPage:', err);
      setLandUseStatus('unclassified');
      return null;
    } finally {
      setIsDetecting(false);
    }
  };

  useEffect(() => {
    if (!isLoading && boundaryGeoJSON && latitude && longitude) {
      runCropDetection(boundaryGeoJSON, latitude, longitude, cropType, sowingDate);
    }
  }, [cropType, sowingDate]);

  const handleLocationChange = (newLat, newLng) => {
    setLatitude(newLat);
    setLongitude(newLng);
    if (boundaryGeoJSON) {
      runCropDetection(boundaryGeoJSON, newLat, newLng, cropType, sowingDate);
    }
  };

  const handleBoundaryChange = async (geojson) => {
    setBoundaryGeoJSON(geojson);
    if (error) setError('');
    if (geojson) {
      const centroid = getPolygonCenter(geojson);
      const centerLat = centroid?.[0] ?? latitude;
      const centerLng = centroid?.[1] ?? longitude;
      if (centroid) {
        setLatitude(Number(centroid[0].toFixed(6)));
        setLongitude(Number(centroid[1].toFixed(6)));
      }
      if (centerLat && centerLng) {
        const result = await runCropDetection(geojson, centerLat, centerLng, cropType, sowingDate);
        if (result?.landUseStatus === 'non_farm') {
          window.alert(result.landUseReason || 'This boundary is mapped as non-farm land. Crop prediction is unavailable here.');
        } else if (result?.landUseStatus === 'unclassified') {
          window.alert(result.landUseReason || 'This boundary could not be verified as farmland from public map data.');
        } else if (
          ['not_vegetated', 'vegetation_inconclusive', 'vegetation_unverified'].includes(result?.vegetationStatus) &&
          !(result?.vegetationSourceUnavailable && result?.predictionStatus === 'low_confidence' && result?.landUseStatus === 'farm_candidate')
        ) {
          window.alert(result.vegetationReason || result.reasoning || 'Current green vegetation could not be confirmed, so crop identification is unavailable.');
        }
      }
    } else {
      setDetectedCropInfo(null);
      setLandUseStatus(null);
    }
  };

  const computedAreaStats = boundaryGeoJSON ? calculatePolygonArea(boundaryGeoJSON) : { hectares: 0, acres: 0 };
  const calculatedAreaHa = computedAreaStats.hectares;
  const calculatedAreaAcres = computedAreaStats.acres;

  const handleUpdateFarm = async (e) => {
    e.preventDefault();
    setError('');

    if (isDetecting) {
      setError('Wait for the boundary land-use check to finish before saving.');
      return;
    }

    if (!farmName.trim()) {
      setError('Farm Name is required.');
      return;
    }
    if (!cropType) {
      setError('Please select a Crop Type.');
      return;
    }
    if (!sowingDate) {
      setError('Sowing Date is required.');
      return;
    }
    if (!boundaryGeoJSON) {
      setError('Please draw or retain a valid farm boundary polygon on the map.');
      return;
    }
    if (landUseStatus === 'non_farm') {
      setError('This boundary is mapped as water or built-up land and cannot be saved as a farm.');
      return;
    }

    setIsSaving(true);
    try {
      await farmService.updateFarm(id, {
        farmName,
        cropType,
        sowingDate,
        latitude,
        longitude,
        boundary: boundaryGeoJSON
      });

      navigate(`/farms/view/${id}`);
    } catch (err) {
      setError(err.message || 'Failed to update farm record.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div style={styles.loadingContainer}>
        <div style={styles.spinner}></div>
        <p style={{ color: '#22e58a', fontFamily: 'Space Grotesk, sans-serif', marginTop: '1rem', letterSpacing: '0.05em' }}>
          INITIALIZING SPATIAL FARM EDITOR...
        </p>
      </div>
    );
  }

  return (
    <div style={styles.container} className="animate-fade-in">
      {/* Header Bar */}
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Link to={`/farms/view/${id}`} style={styles.backBtn} title="Cancel and go back">
            <ArrowLeft size={18} color="#22e58a" />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <h1 style={styles.title}>{t('edit')} {farmName || t('farm_name')}</h1>
              <span style={styles.statusBadge}>
                <Crosshair size={12} color="#00d9ff" />
                GEOJSON CALIBRATION
              </span>
            </div>
            <p style={styles.subtitle}>
              Adjust polygon vertices on the spatial map to calibrate Sentinel-2 ROI & 3D Twin Prism mesh.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div style={styles.errorBanner}>
          <AlertCircle size={20} color="var(--color-error)" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleUpdateFarm} style={styles.formLayout}>
        {/* Left Column: Form Details */}
        <div style={styles.leftCol}>
          <div style={styles.cardSection}>
            <div style={styles.cardSectionHeader}>
              <div style={styles.iconCircle}>
                <Sprout size={18} color="#22e58a" />
              </div>
              <h3 style={styles.sectionHeading}>{t('farm_name')} Specs</h3>
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label} htmlFor="farmName">{t('farm_name')}</label>
              <div style={styles.inputIconWrapper}>
                <FileText size={16} color="#64748b" style={styles.inputIcon} />
                <input
                  id="farmName"
                  type="text"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  style={styles.input}
                  required
                />
              </div>
            </div>

            <div style={styles.formGroup}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <label style={styles.label} htmlFor="cropType">{t('crop_type')}</label>
                {boundaryGeoJSON && (
                  <button
                    type="button"
                    onClick={() => runCropDetection(boundaryGeoJSON, latitude, longitude, null, sowingDate)}
                    disabled={isDetecting}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#00d9ff',
                      fontSize: '0.725rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem'
                    }}
                  >
                    <RefreshCw size={12} className={isDetecting ? 'animate-spin' : ''} />
                    {isDetecting ? 'Analyzing Satellite Radar...' : 'Re-Scan Satellite AI'}
                  </button>
                )}
              </div>
              <div style={styles.inputIconWrapper}>
                <Sprout size={16} color="#64748b" style={styles.inputIcon} />
                <select
                  id="cropType"
                  value={cropType}
                  onChange={(e) => setCropType(e.target.value)}
                  style={styles.select}
                  required
                >
                  {CROP_OPTIONS.map((c) => (
                    <option key={c} value={c} style={{ background: '#0b1612', color: '#f1f5f9' }}>
                      {translateCrop(c, language)}
                    </option>
                  ))}
                </select>
              </div>

              {/* AI Satellite Crop Detection Result Banner */}
              {detectedCropInfo && (
                <>
                <FarmerGuidanceCard
                  farm={{ farmName: farmName || farmerText.selectedFarm, cropType }}
                  detection={detectedCropInfo}
                  language={language}
                />
                {detectedCropInfo.detectedCropName !== 'Uncertain / Unspecified' && detectedCropInfo.landUseStatus !== 'non_farm' && (
                  <button type="button" onClick={() => setCropType(detectedCropInfo.detectedCropName)} style={styles.detectedCropButton}>
                    {farmerText.applyCrop}: {translateCrop(detectedCropInfo.detectedCropName, language)}
                  </button>
                )}
                <div style={{
                  display: 'none',
                  marginTop: '0.75rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '14px',
                  background: 'rgba(0, 217, 255, 0.08)',
                  border: '1px solid rgba(0, 217, 255, 0.35)',
                  flexDirection: 'column',
                  gap: '0.45rem',
                  boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#00d9ff', fontFamily: 'Space Grotesk, sans-serif' }}>
                      {detectedCropInfo.detectionSource?.startsWith('Configured local crop rule')
                        ? 'CONFIGURED LOCATION CROP RULE'
                        : detectedCropInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                          ? 'ORCHARD & FRUIT SEASON ESTIMATE'
                        : detectedCropInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                          ? 'REGIONAL & SEASONAL ESTIMATE'
                        : ['not_vegetated', 'vegetation_inconclusive', 'vegetation_unverified'].includes(detectedCropInfo.vegetationStatus)
                          ? 'SENTINEL-2 VEGETATION CHECK'
                        : detectedCropInfo.landUseStatus && detectedCropInfo.landUseStatus !== 'farm_candidate'
                          ? 'LAND-USE SCREENING'
                          : 'SATELLITE SPECTRAL CROP CLASSIFIER'}
                    </span>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: '700',
                      color: detectedCropInfo.isCalibrated ? '#22e58a' : '#fbbf24',
                      background: detectedCropInfo.isCalibrated ? 'rgba(34, 229, 138, 0.15)' : 'rgba(251, 191, 36, 0.15)',
                      border: detectedCropInfo.isCalibrated ? '1px solid rgba(34, 229, 138, 0.3)' : '1px solid rgba(251, 191, 36, 0.3)',
                      padding: '0.15rem 0.55rem',
                      borderRadius: '9999px'
                    }}>
                      {isDetecting
                        ? 'CHECKING BOUNDARY...'
                        : detectedCropInfo.detectionSource?.startsWith('Configured local crop rule')
                          ? 'LOCAL CROP RULE'
                        : detectedCropInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                          ? 'SEASONAL ORCHARD ESTIMATE'
                        : detectedCropInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                          ? 'UNVERIFIED REGIONAL ESTIMATE'
                        : detectedCropInfo.landUseStatus === 'non_farm'
                          ? 'NON-FARM AREA'
                          : detectedCropInfo.landUseStatus === 'unclassified'
                            ? 'LAND USE UNKNOWN'
                            : detectedCropInfo.vegetationStatus === 'not_vegetated'
                              ? 'NO GREEN VEGETATION'
                              : ['vegetation_inconclusive', 'vegetation_unverified'].includes(detectedCropInfo.vegetationStatus)
                                ? 'VEGETATION UNKNOWN'
                            : detectedCropInfo.predictionStatus === 'model_not_trained'
                                ? 'TRAINING DATA NEEDED'
                                : detectedCropInfo.predictionStatus === 'satellite_unavailable'
                                  ? 'SATELLITE OFFLINE'
                                  : `${detectedCropInfo.confidenceScore}% MODEL CONFIDENCE`}
                    </span>
                  </div>

                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#ffffff', fontWeight: '700' }}>
                    {detectedCropInfo.landUseStatus === 'non_farm'
                      ? 'Classifier Status: '
                      : detectedCropInfo.landUseStatus === 'unclassified'
                        ? 'Unable to classify area: '
                      : detectedCropInfo.vegetationStatus === 'not_vegetated'
                        ? 'No crop identified: '
                      : ['vegetation_inconclusive', 'vegetation_unverified'].includes(detectedCropInfo.vegetationStatus)
                        ? 'Unable to verify vegetation: '
                      : detectedCropInfo.detectionSource?.startsWith('Configured local crop rule')
                        ? 'Location Crop Rule: '
                      : detectedCropInfo.detectionSource?.startsWith('Orchard & Fruit Season Estimate')
                        ? 'Possible orchard crop: '
                      : detectedCropInfo.detectionSource?.startsWith('Regional & Seasonal Crop Estimate')
                        ? 'Regional estimate: '
                        : 'Crop Prediction: '}
                    <span style={{ color: '#22e58a' }}>{detectedCropInfo.detectedCropName}</span>
                  </p>

                  <p style={{ margin: 0, fontSize: '0.775rem', color: '#cbd5e1', lineHeight: '1.4' }}>
                    {detectedCropInfo.reasoning}
                  </p>

                  {detectedCropInfo.fruitSeasonNote && (
                    <p style={{ margin: 0, fontSize: '0.775rem', color: '#fcd34d', lineHeight: '1.4' }}>
                      <strong>Fruit season estimate: </strong>{detectedCropInfo.fruitSeasonNote}
                    </p>
                  )}

                  {detectedCropInfo.predictionStatus !== 'non_farm_area' && detectedCropInfo.topCandidates?.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.2rem' }}>
                      {detectedCropInfo.topCandidates.map((cand) => (
                        <button
                          key={cand.cropKey}
                          type="button"
                          onClick={() => setCropType(cand.cropKey)}
                          style={{
                            padding: '0.28rem 0.55rem',
                            fontSize: '0.7rem',
                            fontWeight: '600',
                            borderRadius: '9999px',
                            background: 'rgba(34, 229, 138, 0.12)',
                            border: '1px solid rgba(34, 229, 138, 0.35)',
                            color: '#e2e8f0',
                            cursor: 'pointer'
                          }}
                        >
                          {cand.cropKey.split(' (')[0]} ({cand.score}%)
                        </button>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.25rem', paddingTop: '0.45rem', borderTop: '1px solid rgba(255, 255, 255, 0.1)' }}>
                    <span style={{ fontSize: '0.725rem', color: '#94a3b8' }}>
                      {detectedCropInfo.landUseReason || detectedCropInfo.reasoning}
                    </span>

                    {detectedCropInfo.detectedCropName !== 'Uncertain / Unspecified'
                      && detectedCropInfo.landUseStatus !== 'non_farm'
                      && (
                      <button
                        type="button"
                        onClick={() => setCropType(detectedCropInfo.detectedCropName)}
                        style={{
                          padding: '0.35rem 0.75rem',
                          fontSize: '0.75rem',
                          fontWeight: '700',
                          borderRadius: '8px',
                          backgroundColor: '#16a34a',
                          color: '#ffffff',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem'
                        }}
                      >
                        <CheckCircle2 size={13} />
                        Apply AI Detection
                      </button>
                    )}
                  </div>
                </div>
                </>
              )}
            </div>

            <div style={styles.formGroup}>
              <label style={styles.label} htmlFor="sowingDate">{t('sowing_date')}</label>
              <div style={styles.inputIconWrapper}>
                <Calendar size={16} color="#64748b" style={styles.inputIcon} />
                <input
                  id="sowingDate"
                  type="date"
                  value={sowingDate}
                  onChange={(e) => setSowingDate(e.target.value)}
                  style={styles.input}
                  required
                />
              </div>
            </div>

            {/* Calculated Area Display */}
            <div style={styles.areaInfoBox}>
              <span style={styles.areaInfoLabel}>{t('field_area')}:</span>
              <div style={styles.areaValRow}>
                <span style={styles.areaValPrimary}>
                  {calculatedAreaHa > 0 ? `${calculatedAreaHa} ${t('hectares')}` : '—'}
                </span>
                <span style={styles.areaValSecondary}>
                  {calculatedAreaAcres > 0 ? `(${calculatedAreaAcres} ${t('acres')})` : ''}
                </span>
              </div>
            </div>
          </div>

          <div style={styles.actionCard}>
            <button
              type="submit"
              className="cyber-gradient-btn"
              disabled={isSaving}
              style={{ width: '100%', padding: '0.875rem 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.625rem' }}
            >
              <Save size={18} />
              <span>{isSaving ? 'Recalibrating Digital Twin...' : t('save_changes')}</span>
            </button>
            <p style={{ margin: 0, fontSize: '0.725rem', color: '#64748b', textAlign: 'center' }}>
              Saving automatically synchronizes the 3D twin prism voxel elevation model.
            </p>
          </div>
        </div>

        {/* Right Column: Editable Leaflet Map with Existing Polygon Loaded */}
        <div style={styles.rightCol}>
          <div style={styles.mapCard}>
            <div style={styles.cardSectionHeader}>
              <div style={{ ...styles.iconCircle, background: 'rgba(0, 217, 255, 0.1)', borderColor: 'rgba(0, 217, 255, 0.3)' }}>
                <Layers size={18} color="#00d9ff" />
              </div>
              <div>
                <h3 style={styles.sectionHeading}>Spatial Vector Boundary Editor</h3>
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#94a3b8' }}>
                  Drag polygon vertices to adjust perimeter, or delete to draw anew.
                </p>
              </div>
            </div>

            <div style={{ height: '380px', width: '100%', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              {latitude && longitude && (
                <FarmMap
                  initialLat={latitude}
                  initialLng={longitude}
                  initialBoundary={boundaryGeoJSON}
                  onLocationChange={handleLocationChange}
                  onBoundaryChange={handleBoundaryChange}
                />
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}

const styles = {
  detectedCropButton: { display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 0.8rem', border: 0, borderRadius: 9, background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer', marginTop: '0.6rem' },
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
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between'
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
    textDecoration: 'none',
    transition: 'all 0.2s ease'
  },
  title: {
    fontSize: '1.45rem',
    fontWeight: '800',
    color: '#ffffff',
    margin: 0,
    fontFamily: 'Space Grotesk, sans-serif',
    letterSpacing: '-0.02em'
  },
  statusBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.2rem 0.6rem',
    borderRadius: '9999px',
    background: 'rgba(0, 217, 255, 0.12)',
    border: '1px solid rgba(0, 217, 255, 0.3)',
    color: '#00d9ff',
    fontSize: '0.7rem',
    fontWeight: '700',
    fontFamily: 'Space Grotesk, sans-serif',
    letterSpacing: '0.04em'
  },
  subtitle: {
    fontSize: '0.825rem',
    color: '#94a3b8',
    margin: '4px 0 0 0'
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    color: '#fca5a5',
    padding: '0.875rem 1.25rem',
    borderRadius: '14px',
    fontSize: '0.875rem',
    fontWeight: '600'
  },
  formLayout: {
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
  cardSection: {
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
  cardSectionHeader: {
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
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.4rem'
  },
  label: {
    fontSize: '0.7rem',
    fontWeight: '700',
    color: '#94a3b8',
    fontFamily: 'Space Grotesk, sans-serif',
    letterSpacing: '0.05em'
  },
  inputIconWrapper: {
    position: 'relative'
  },
  inputIcon: {
    position: 'absolute',
    left: '14px',
    top: '50%',
    transform: 'translateY(-50%)',
    pointerEvents: 'none'
  },
  input: {
    width: '100%',
    padding: '0.75rem 1rem 0.75rem 2.6rem',
    background: 'rgba(8, 17, 13, 0.85)',
    border: '1px solid rgba(34, 229, 138, 0.25)',
    borderRadius: '12px',
    color: '#f8fafc',
    fontSize: '0.875rem',
    outline: 'none',
    boxSizing: 'border-box'
  },
  select: {
    width: '100%',
    padding: '0.75rem 1rem 0.75rem 2.6rem',
    background: 'rgba(8, 17, 13, 0.85)',
    border: '1px solid rgba(34, 229, 138, 0.25)',
    borderRadius: '12px',
    color: '#f8fafc',
    fontSize: '0.875rem',
    outline: 'none',
    boxSizing: 'border-box',
    cursor: 'pointer'
  },
  areaInfoBox: {
    backgroundColor: 'rgba(0, 217, 255, 0.08)',
    padding: '0.875rem',
    borderRadius: '10px',
    border: '1px solid rgba(0, 217, 255, 0.2)',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.25rem'
  },
  areaInfoLabel: {
    fontSize: '0.75rem',
    fontWeight: '700',
    color: '#94a3b8',
    textTransform: 'uppercase'
  },
  areaValRow: {
    display: 'flex',
    alignItems: 'baseline',
    gap: '0.5rem'
  },
  areaValPrimary: {
    fontSize: '1.2rem',
    fontWeight: '800',
    color: '#22e58a'
  },
  areaValSecondary: {
    fontSize: '0.775rem',
    color: '#64748b'
  },
  actionCard: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
    background: 'rgba(15, 27, 21, 0.72)',
    backdropFilter: 'blur(20px)',
    border: '1px solid rgba(34, 229, 138, 0.18)',
    borderRadius: '18px',
    padding: '1.25rem'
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
  }
};
