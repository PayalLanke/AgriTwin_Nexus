import React, { useEffect, useState } from 'react';
import { farmService } from '../services/farmService';
import { useLanguage } from '../context/LanguageContext';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import { farmerCopy, translateCrop } from '../utils/farmerContent';
import { Printer } from 'lucide-react';

export default function ReportsPage() {
  const { t, language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then((items) => {
        if (!active) return;
        setFarms(items);
        setFarm(items[0] || null);
      })
      .catch((error) => console.error('Could not load farms:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <p style={styles.message}>{text.checking}</p>;
  if (!farm) return <p style={styles.message}>{text.noFarms}</p>;
  const confirmed = farm.farmerConfirmedCrop || farm.farmer_confirmed_crop;
  const estimated = farm.modelDetectedCrop || farm.model_detected_crop;
  const predictionStatus = farm.cropPredictionStatus || farm.crop_prediction_status;
  const selected = farm.farmerSelectedCrop || farm.cropType;
  const crop = confirmed || estimated || selected;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div><h1 style={styles.title}>{t('rep_title')}</h1><p style={styles.subtitle}>{text.reportNote}</p></div>
        <div style={styles.actions}>
          {farms.length > 1 && <select aria-label={text.chooseFarm} value={farm.id} onChange={(event) => setFarm(farms.find((item) => String(item.id) === String(event.target.value)) || null)} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select>}
          <button type="button" onClick={() => window.print()} style={styles.button}><Printer size={16} />{text.printSummary}</button>
        </div>
      </header>
      <section style={styles.farmCard}>
        <h2 style={styles.farmName}>{farm.farmName}</h2>
        <div style={styles.grid}>
          <Info label={text.crop} value={translateCrop(crop, language)} />
          <Info label={text.source} value={confirmed ? text.confirmed : estimated ? (predictionStatus === 'prediction_available' ? text.satellite : text.localEstimate) : text.selected} />
          <Info label={text.area} value={`${Number(farm.areaHectares || 0).toFixed(2)} ha / ${Number(farm.areaAcres || 0).toFixed(2)} acres`} />
          <Info label={text.location} value={`${Number(farm.latitude).toFixed(5)}° N, ${Number(farm.longitude).toFixed(5)}° E`} />
          <Info label={text.sowingDate} value={farm.sowingDate || '—'} />
        </div>
      </section>
      <FarmerGuidanceCard farm={farm} language={language} />
    </main>
  );
}

function Info({ label, value }) {
  return <div style={styles.info}><span>{label}</span><strong style={styles.infoStrong}>{value}</strong></div>;
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1000, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' },
  title: { margin: 0, color: '#fff', fontSize: '1.55rem' },
  subtitle: { color: '#94a3b8', margin: '.35rem 0 0', lineHeight: 1.5, maxWidth: 650 },
  actions: { display: 'flex', flexWrap: 'wrap', gap: '.6rem' },
  select: { minWidth: 190, padding: '.65rem .8rem', border: '1px solid rgba(34,229,138,.25)', borderRadius: 9, background: '#0b1612', color: '#fff' },
  button: { display: 'inline-flex', alignItems: 'center', gap: '.45rem', padding: '.65rem .85rem', border: 0, borderRadius: 9, background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  farmCard: { padding: '1rem', borderRadius: 14, background: '#0b1712', border: '1px solid rgba(34,229,138,.18)' },
  farmName: { color: '#fff', fontSize: '1.1rem', margin: '0 0 .75rem' },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '.65rem' },
  info: { display: 'grid', gap: '.35rem', padding: '.75rem', border: '1px solid rgba(148,163,184,.13)', borderRadius: 10, color: '#94a3b8', fontSize: '.83rem' },
  infoStrong: { color: '#fff' },
  message: { textAlign: 'center', padding: '3rem', color: '#94a3b8' }
};
