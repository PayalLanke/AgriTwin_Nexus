import React from 'react';
import { farmerCopy, getFarmerActions, translateCrop } from '../utils/farmerContent';

function readCropResult(farm, detection) {
  const confirmed = farm?.farmerConfirmedCrop || farm?.farmer_confirmed_crop;
  const predicted = detection?.detectedCropName || detection?.predicted_crop ||
    farm?.modelDetectedCrop || farm?.model_detected_crop;
  const selected = farm?.farmerSelectedCrop || farm?.farmer_selected_crop || farm?.cropType || farm?.crop_type;
  const status = detection?.predictionStatus || detection?.prediction_status ||
    farm?.cropPredictionStatus || farm?.crop_prediction_status || '';
  const source = detection?.detectionSource || detection?.detection_source || '';
  const vegetationStatus = detection?.vegetationStatus || detection?.vegetation_status;
  const landUseStatus = detection?.landUseStatus || detection?.land_use_status;
  const catalogOutageEstimate = Boolean(
    (detection?.vegetationSourceUnavailable || detection?.vegetation_source_unavailable) &&
    status === 'low_confidence' &&
    landUseStatus === 'farm_candidate'
  );
  if (!catalogOutageEstimate && (detection || ['non_farm_area', 'land_use_unverified', 'vegetation_unverified', 'no_active_vegetation', 'satellite_unavailable'].includes(status)) && (
    ['non_farm_area', 'land_use_unverified', 'vegetation_unverified', 'no_active_vegetation', 'satellite_unavailable'].includes(status) ||
    ['non_farm', 'unclassified'].includes(landUseStatus) ||
    ['not_vegetated', 'vegetation_inconclusive', 'vegetation_unverified'].includes(vegetationStatus)
  )) {
    return { crop: null, label: 'unavailable', note: vegetationStatus === 'not_vegetated' ? 'noGreenCover' : 'noObservation' };
  }
  if (confirmed) return { crop: confirmed, label: 'confirmed' };
  if (predicted && predicted.toLowerCase() !== 'uncertain / unspecified') {
    if (source.includes('Sentinel-2 L2A temporal spectral Random Forest') && status === 'prediction_available') {
      return { crop: predicted, label: 'satellite' };
    }
    return { crop: predicted, label: 'localEstimate' };
  }
  if (selected) return { crop: selected, label: 'selected' };
  return { crop: null, label: 'unavailable', note: 'noObservation' };
}

export default function FarmerGuidanceCard({ farm, detection = null, weather = null, language = 'en' }) {
  const text = farmerCopy(language);
  const result = readCropResult(farm, detection);
  const current = weather?._raw?.current || weather?.current || {};
  const vegetationSourceUnavailable = detection?.vegetationSourceUnavailable || detection?.vegetation_source_unavailable;
  const vegetationReason = detection?.vegetationReason || detection?.vegetation_reason;
  const weatherIsReal = weather?._raw?.status === 'available' || weather?.status === 'available';
  const rain = Number(current.rainfall_mm ?? current.rainfallMm);
  const wind = Number(current.wind_speed_kmh ?? current.windSpeedKmh);
  let weatherTip = text.noWeather;
  if (weatherIsReal && Number.isFinite(rain) && rain >= 1) weatherTip = text.weatherRain;
  else if (weatherIsReal && Number.isFinite(wind) && wind >= 18) weatherTip = text.weatherWind;
  else if (weatherIsReal) weatherTip = text.weatherOkay;

  const crop = result.crop;
  const actions = crop ? getFarmerActions(crop, language) : [text.fieldCheck];
  const sourceText = text[result.label] || text.unavailable;

  return (
    <section style={styles.card} aria-label={text.title}>
      <div style={styles.topline}>
        <h2 style={styles.title}>{text.title}</h2>
        {farm?.farmName && <span style={styles.farm}>{farm.farmName}</span>}
      </div>
      <div style={styles.cropRow}>
        <span style={styles.cropLabel}>{text.crop}</span>
        <strong style={styles.cropName}>{crop ? translateCrop(crop, language) : text.unavailable}</strong>
      </div>
      <p style={styles.source}>{text.source}: {sourceText}</p>
      {vegetationSourceUnavailable && vegetationReason && <p role="status" style={styles.note}>{vegetationReason}</p>}
      {result.label !== 'confirmed' && result.label !== 'satellite' && (
        <p style={styles.note}>{text[result.note || 'vegetationOnly']}</p>
      )}
      <h3 style={styles.stepsTitle}>{text.steps}</h3>
      <ol style={styles.list}>
        {actions.map((action, index) => <li key={`${index}-${action}`}>{action}</li>)}
        <li>{weatherTip}</li>
      </ol>
    </section>
  );
}

const styles = {
  card: {
    padding: '1.25rem',
    borderRadius: '16px',
    border: '1px solid rgba(34, 229, 138, 0.28)',
    background: 'rgba(12, 27, 20, 0.9)',
    color: '#e2e8f0',
    lineHeight: 1.55
  },
  topline: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' },
  title: { margin: 0, color: '#22e58a', fontSize: '1.05rem', fontWeight: 800 },
  farm: { color: '#94a3b8', fontSize: '0.85rem' },
  cropRow: { display: 'flex', gap: '0.65rem', alignItems: 'baseline', flexWrap: 'wrap', marginTop: '0.9rem' },
  cropLabel: { color: '#94a3b8' },
  cropName: { color: '#fff', fontSize: '1.05rem' },
  source: { margin: '0.35rem 0 0', color: '#fbbf24', fontSize: '0.875rem' },
  note: { margin: '0.6rem 0 0', color: '#cbd5e1', fontSize: '0.875rem' },
  stepsTitle: { margin: '1rem 0 0.35rem', color: '#fff', fontSize: '0.95rem' },
  list: { margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.4rem', color: '#cbd5e1', fontSize: '0.9rem' }
};
