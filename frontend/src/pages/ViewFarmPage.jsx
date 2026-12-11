import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { farmService, CROP_OPTIONS } from '../services/farmService';
import { cropDetectionEngine } from '../services/cropDetectionEngine';
import { weatherService } from '../services/weatherService';
import FarmMap from '../components/FarmMap';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy, translateCrop } from '../utils/farmerContent';
import { ArrowLeft, CalendarDays, MapPin, RefreshCw, Satellite, Sprout } from 'lucide-react';

export default function ViewFarmPage() {
  const { id } = useParams();
  const { t, language } = useLanguage();
  const text = farmerCopy(language);
  const [farm, setFarm] = useState(null);
  const [detection, setDetection] = useState(null);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [savingCrop, setSavingCrop] = useState(false);
  const [error, setError] = useState('');

  const checkField = useCallback(async (record) => {
    if (!record?.boundary) return;
    setChecking(true);
    try {
      const result = await cropDetectionEngine.detectCropFromSpectralSignature(
        record.boundary,
        record.latitude,
        record.longitude,
        null,
        { sowingDate: record.sowingDate, farmId: record.id }
      );
      setDetection(result);
      const crop = result.detectedCropName === 'Uncertain / Unspecified' ? null : result.detectedCropName;
      setFarm((current) => current && String(current.id) === String(record.id) ? {
        ...current,
        modelDetectedCrop: crop,
        model_detected_crop: crop,
        modelConfidence: result.confidenceScore / 100,
        model_confidence: result.confidenceScore / 100,
        cropPredictionStatus: result.predictionStatus,
        crop_prediction_status: result.predictionStatus
      } : current);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    farmService.getFarmById(id)
      .then((record) => {
        if (!active) return;
        if (!record) setError(text.noFarms);
        setFarm(record || null);
        if (record?.boundary) checkField(record);
      })
      .catch((loadError) => { if (active) setError(loadError.message || text.noFarms); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, checkField]);

  useEffect(() => {
    let active = true;
    if (!farm) return undefined;
    weatherService.getFarmWeather(farm.latitude, farm.longitude)
      .then((result) => { if (active && result?._raw?.status === 'available') setWeather(result); })
      .catch((weatherError) => console.warn('Farm weather is unavailable:', weatherError));
    return () => { active = false; };
  }, [farm?.id]);

  const saveCrop = async (cropType) => {
    if (!farm || !cropType) return;
    setSavingCrop(true);
    try {
      const updated = await farmService.updateFarm(farm.id, { ...farm, cropType });
      const record = updated || { ...farm, cropType };
      setFarm(record);
      setDetection(null);
      if (record.boundary) await checkField(record);
    } catch (saveError) {
      setError(saveError.message || 'Could not save crop selection.');
    } finally {
      setSavingCrop(false);
    }
  };

  if (loading) return <p style={styles.message}>{text.checking}</p>;
  if (!farm) return <section style={styles.empty}><p>{error || text.noFarms}</p><Link to="/farms">{t('nav_my_farms')}</Link></section>;

  const areaHa = Number(farm.areaHectares) || 0;
  const areaAc = Number(farm.areaAcres) || 0;
  const boundary = farm.boundaryGeoJSON || farm.boundary;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <Link to="/farms" style={styles.back}><ArrowLeft size={15} />{t('nav_my_farms')}</Link>
          <h1 style={styles.title}>{farm.farmName}</h1>
          <p style={styles.subtitle}>{text.farmDetails}</p>
        </div>
        <div style={styles.headerActions}>
          <button type="button" onClick={() => checkField(farm)} disabled={checking || !boundary} style={styles.button}><RefreshCw size={15} />{checking ? text.checking : text.refresh}</button>
          <Link to={`/farms/edit/${farm.id}`} style={styles.link}>{t('edit_farm_title')}</Link>
          <Link to={`/farms/${farm.id}/digital-twin`} style={styles.link}>{t('twin_title')}</Link>
        </div>
      </header>

      {error && <p role="alert" style={styles.error}>{error}</p>}

      <div style={styles.grid}>
        <section style={styles.card}>
          <h2 style={styles.sectionTitle}><Sprout size={18} color="#22e58a" />{text.selectedCrop}</h2>
          <label style={styles.label} htmlFor="farm-crop">{text.changeCrop}</label>
          <select id="farm-crop" value={farm.cropType || ''} onChange={(event) => saveCrop(event.target.value)} disabled={savingCrop} style={styles.select}>
            {CROP_OPTIONS.map((crop) => <option key={crop} value={crop}>{translateCrop(crop, language)}</option>)}
          </select>
          <div style={styles.infoList}>
            <Info icon={<CalendarDays size={16} />} label={text.sowingDate} value={farm.sowingDate || '—'} />
            <Info icon={<Sprout size={16} />} label={text.area} value={`${areaHa.toFixed(2)} ha / ${areaAc.toFixed(2)} acres`} />
            <Info icon={<MapPin size={16} />} label={text.location} value={`${Number(farm.latitude).toFixed(5)}° N, ${Number(farm.longitude).toFixed(5)}° E`} />
          </div>
          <details style={styles.details}>
            <summary>{text.technical}</summary>
            <pre style={styles.pre}>{JSON.stringify(boundary || null, null, 2)}</pre>
          </details>
        </section>

        <section style={styles.mapCard}>
          <h2 style={styles.sectionTitle}><MapPin size={18} color="#22e58a" />{text.boundary}</h2>
          {boundary ? <div style={styles.map}><FarmMap key={farm.id} initialLat={Number(farm.latitude)} initialLng={Number(farm.longitude)} initialBoundary={boundary} readOnly /></div> : <p style={styles.muted}>{text.noBoundary}</p>}
        </section>
      </div>

      <FarmerGuidanceCard farm={farm} detection={detection} weather={weather} language={language} />
      <section style={styles.card}>
        <h2 style={styles.sectionTitle}><Satellite size={18} color="#22e58a" />{text.observation}</h2>
        {detection?.vegetationObservationDate ? (
          <div style={styles.observation}>
            <span>{detection.vegetationObservationDate}</span>
            <strong>{text.ndvi}: {detection.vegetationNdvi == null ? '—' : Number(detection.vegetationNdvi).toFixed(2)}</strong>
            <p>{text.vegetationOnly}</p>
          </div>
        ) : <p style={styles.muted}>{checking ? text.checking : text.noObservation}</p>}
      </section>
    </main>
  );
}

function Info({ icon, label, value }) {
  return <div style={styles.info}><span style={styles.infoIcon}>{icon}</span><span style={styles.infoLabel}>{label}</span><strong style={styles.infoValue}>{value}</strong></div>;
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1200, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' },
  back: { display: 'inline-flex', alignItems: 'center', gap: '.35rem', color: '#94a3b8', fontSize: '.82rem' },
  title: { margin: '.5rem 0 0', color: '#fff', fontSize: '1.6rem' },
  subtitle: { margin: '.25rem 0 0', color: '#94a3b8' },
  headerActions: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '.6rem' },
  button: { display: 'inline-flex', alignItems: 'center', gap: '.4rem', padding: '.65rem .8rem', border: 0, borderRadius: 9, background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  link: { color: '#22e58a', fontWeight: 700, padding: '.45rem' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,360px),1fr))', gap: '1rem', alignItems: 'start' },
  card: { minWidth: 0, padding: '1rem', borderRadius: 14, background: '#0b1712', border: '1px solid rgba(34,229,138,.18)' },
  mapCard: { minWidth: 0, padding: '1rem', borderRadius: 14, background: '#0b1712', border: '1px solid rgba(34,229,138,.18)' },
  sectionTitle: { display: 'flex', alignItems: 'center', gap: '.5rem', margin: '0 0 .75rem', color: '#fff', fontSize: '1rem' },
  label: { display: 'block', marginBottom: '.35rem', color: '#94a3b8', fontSize: '.85rem' },
  select: { width: '100%', padding: '.7rem .8rem', borderRadius: 9, color: '#fff', background: '#07110d', border: '1px solid rgba(34,229,138,.28)' },
  infoList: { display: 'grid', gap: '.65rem', marginTop: '1rem' },
  info: { display: 'grid', gridTemplateColumns: '22px minmax(90px, .65fr) 1fr', gap: '.45rem', alignItems: 'center', color: '#cbd5e1', fontSize: '.87rem' },
  infoIcon: { color: '#22e58a' },
  infoLabel: { color: '#94a3b8' },
  infoValue: { color: '#fff', fontWeight: 650 },
  details: { marginTop: '1rem', color: '#94a3b8', fontSize: '.82rem' },
  pre: { maxHeight: 230, overflow: 'auto', color: '#cbd5e1', fontSize: '.72rem' },
  map: { height: 350, overflow: 'hidden', borderRadius: 10 },
  observation: { display: 'flex', gap: '.8rem', flexWrap: 'wrap', color: '#cbd5e1', fontSize: '.88rem', alignItems: 'center' },
  muted: { color: '#94a3b8', margin: '.5rem 0' },
  error: { margin: 0, color: '#fbbf24' },
  message: { padding: '3rem', textAlign: 'center', color: '#94a3b8' },
  empty: { display: 'grid', justifyItems: 'center', gap: '.7rem', padding: '3rem', color: '#cbd5e1' }
};
