import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { farmService } from '../services/farmService';
import { cropDetectionEngine } from '../services/cropDetectionEngine';
import { weatherService } from '../services/weatherService';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy } from '../utils/farmerContent';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import DigitalTwinCanvas from '../components/DigitalTwinCanvas';
import { RefreshCw, Sprout } from 'lucide-react';

export default function DigitalTwinPage() {
  const { id } = useParams();
  const { t, language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [detection, setDetection] = useState(null);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then((items) => {
        if (!active) return;
        setFarms(items);
        setFarm(items.find((item) => String(item.id) === String(id)) || items[0] || null);
      })
      .catch((error) => console.error('Could not load farms:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    let active = true;
    setWeather(null);
    if (!farm) return undefined;
    weatherService.getFarmWeather(farm.latitude, farm.longitude)
      .then((result) => { if (active && result?._raw?.status === 'available') setWeather(result); })
      .catch((error) => console.warn('Farm weather is unavailable:', error));
    return () => { active = false; };
  }, [farm?.id]);

  const checkCrop = useCallback(async () => {
    if (!farm?.boundaryGeoJSON && !farm?.boundary) return;
    setChecking(true);
    try {
      const result = await cropDetectionEngine.detectCropFromSpectralSignature(
        farm.boundaryGeoJSON || farm.boundary,
        farm.latitude,
        farm.longitude,
        null,
        { sowingDate: farm.sowingDate, farmId: farm.id }
      );
      setDetection(result);
      const crop = result.detectedCropName === 'Uncertain / Unspecified' ? null : result.detectedCropName;
      setFarm((current) => current && String(current.id) === String(farm.id) ? {
        ...current,
        modelDetectedCrop: crop,
        model_detected_crop: crop,
        modelConfidence: result.confidenceScore / 100,
        model_confidence: result.confidenceScore / 100,
        cropPredictionStatus: result.predictionStatus,
        crop_prediction_status: result.predictionStatus
      } : current);
    } catch (error) {
      console.error('Crop check failed:', error);
    } finally {
      setChecking(false);
    }
  }, [farm]);

  useEffect(() => {
    if (!farm || farm.modelDetectedCrop || farm.model_detected_crop || (!farm.boundaryGeoJSON && !farm.boundary)) return;
    checkCrop();
  }, [farm?.id]);

  const selectFarm = (farmId) => {
    setDetection(null);
    setFarm(farms.find((item) => String(item.id) === String(farmId)) || null);
  };

  if (loading) return <p style={styles.message}>{text.checking}</p>;
  if (!farm) return <section style={styles.empty}><Sprout size={34} color="#22e58a" /><p>{text.noFarms}</p><Link to="/farms/add">{t('dash_add_farm_btn')}</Link></section>;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>{t('twin_title')}</h1>
          <p style={styles.subtitle}>{text.vegetationOnly}</p>
        </div>
        {farms.length > 1 && <label style={styles.selectLabel}>{text.chooseFarm}<select value={farm.id} onChange={(event) => selectFarm(event.target.value)} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select></label>}
      </header>

      <DigitalTwinCanvas
        key={farm.id}
        farm={{ ...farm, boundaryGeoJSON: farm.boundaryGeoJSON || farm.boundary }}
        onRefresh={checkCrop}
        isCropPredictionLoading={checking}
      />

      <div style={styles.guidanceLayout}>
        <div style={styles.side}>
          <FarmerGuidanceCard farm={farm} detection={detection} weather={weather} language={language} />
          <section style={styles.actions}>
            <button type="button" onClick={checkCrop} disabled={checking || !(farm.boundaryGeoJSON || farm.boundary)} style={styles.button}>
              <RefreshCw size={16} />{checking ? text.checking : text.refresh}
            </button>
            <Link to={`/farms/${farm.id}`} style={styles.link}>{t('nav_my_farms')}</Link>
            <Link to="/recommendations" style={styles.link}>{t('nav_recommendations')}</Link>
          </section>
          <p style={styles.note}>{text.confirm}</p>
        </div>
      </div>
    </main>
  );
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1280, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
  title: { margin: 0, color: '#fff', fontSize: '1.55rem' },
  subtitle: { color: '#94a3b8', margin: '.35rem 0 0', maxWidth: 760 },
  selectLabel: { display: 'grid', gap: '.35rem', color: '#94a3b8', fontSize: '.85rem' },
  select: { minWidth: 220, padding: '.65rem .8rem', border: '1px solid rgba(34,229,138,.28)', borderRadius: 9, color: '#fff', background: '#0b1612' },
  guidanceLayout: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', gap: '1rem', alignItems: 'start' },
  side: { display: 'grid', gap: '.75rem' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: '.6rem', alignItems: 'center' },
  button: { display: 'inline-flex', alignItems: 'center', gap: '.45rem', border: 0, borderRadius: 9, padding: '.65rem .85rem', background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  link: { color: '#22e58a', fontWeight: 700, padding: '.45rem' },
  note: { margin: 0, color: '#64748b', fontSize: '.82rem', lineHeight: 1.5 },
  message: { textAlign: 'center', color: '#94a3b8', padding: '3rem' },
  empty: { display: 'grid', justifyItems: 'center', gap: '.75rem', padding: '3rem', color: '#cbd5e1' }
};
