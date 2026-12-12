import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { farmService } from '../services/farmService';
import { satelliteService } from '../services/satelliteService';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy } from '../utils/farmerContent';
import { RefreshCw, Satellite } from 'lucide-react';

const show = (value, suffix = '') => value === null || value === undefined ? '—' : `${value}${suffix}`;

export default function SatellitePage() {
  const { language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [observation, setObservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then(async (items) => {
        if (!active) return;
        setFarms(items);
        const first = items[0] || null;
        setFarm(first);
        if (first) await loadObservation(first, () => active);
      })
      .catch((loadError) => { if (active) setError(loadError.message || text.weatherUnavailable); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const loadObservation = async (selected, isActive = () => true) => {
    if (!selected) return;
    setChecking(true);
    setError('');
    setObservation(null);
    try {
      const data = await satelliteService.getFarmObservation(selected.id);
      if (isActive()) setObservation(data);
    } catch (loadError) {
      if (isActive()) setError(loadError.response?.data?.detail || text.noObservation);
    } finally {
      if (isActive()) setChecking(false);
    }
  };

  const selectFarm = (farmId) => {
    const selected = farms.find((item) => String(item.id) === String(farmId)) || null;
    setFarm(selected);
    loadObservation(selected);
  };

  if (loading) return <p style={styles.message}>{text.checking}</p>;
  if (!farm) return <p style={styles.message}>{text.noFarms}</p>;
  const ndvi = observation?.indices?.ndvi;
  const hasObservation = observation?.status === 'available' && ndvi !== null && ndvi !== undefined;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>{text.satelliteTitle}</h1>
          <p style={styles.subtitle}>{text.vegetationOnly}</p>
        </div>
        <div style={styles.controls}>
          {farms.length > 1 && <select aria-label={text.chooseFarm} value={farm.id} onChange={(event) => selectFarm(event.target.value)} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select>}
          <button type="button" style={styles.button} disabled={checking} onClick={() => loadObservation(farm)}><RefreshCw size={16} />{checking ? text.checking : text.refresh}</button>
        </div>
      </header>
      <section style={styles.card}>
        <div style={styles.cardHead}><Satellite size={19} color="#22e58a" /><div><h2 style={styles.cardHeadH2}>{farm.farmName}</h2><p style={styles.cardHeadP}>{Number(farm.latitude).toFixed(5)}° N, {Number(farm.longitude).toFixed(5)}° E</p></div></div>
        {checking && <p style={styles.muted}>{text.checking}</p>}
        {error && <p role="status" style={styles.error}>{error}</p>}
        {!checking && !error && !hasObservation && <>
          <p style={styles.muted}>{observation?.vegetation_status === 'not_vegetated' ? text.noGreenCover : text.noObservation}</p>
          {observation?.vegetation_reason && <p role="status" style={styles.note}>{observation.vegetation_reason}</p>}
        </>}
        {hasObservation && <>
          <div style={styles.metrics}>
            <Metric label={text.observation} value={observation.observation_date || '—'} />
            <Metric label={text.ndvi} value={Number(ndvi).toFixed(2)} />
            <Metric label={text.greenShare} value={show(observation.green_pixel_share == null ? null : `${Math.round(observation.green_pixel_share * 100)}%`)} />
          </div>
          <p style={styles.source}>{observation.data_source}</p>
          {(observation.is_stale || observation.source_unavailable) && observation.vegetation_reason && <p role="status" style={styles.note}>{observation.vegetation_reason}</p>}
          <p style={styles.note}>{observation.vegetation_status === 'vegetated' ? text.vegetationOnly : text.noGreenCover}</p>
        </>}
        <Link to={`/farms/${farm.id}`} style={styles.link}>{text.farmDetails}</Link>
      </section>
    </main>
  );
}

function Metric({ label, value }) {
  return <div style={styles.metric}><span>{label}</span><strong style={styles.metricStrong}>{value}</strong></div>;
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1000, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
  title: { margin: 0, color: '#fff', fontSize: '1.55rem' },
  subtitle: { margin: '.35rem 0 0', color: '#94a3b8', lineHeight: 1.5, maxWidth: 700 },
  controls: { display: 'flex', gap: '.6rem', flexWrap: 'wrap' },
  select: { minWidth: 190, padding: '.65rem .8rem', border: '1px solid rgba(34,229,138,.25)', borderRadius: 9, background: '#0b1612', color: '#fff' },
  button: { display: 'inline-flex', alignItems: 'center', gap: '.45rem', padding: '.65rem .85rem', border: 0, borderRadius: 9, background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  card: { padding: '1.1rem', borderRadius: 14, border: '1px solid rgba(34,229,138,.18)', background: '#0b1712' },
  cardHead: { display: 'flex', alignItems: 'center', gap: '.55rem' },
  cardHeadH2: { margin: 0, color: '#fff', fontSize: '1rem' },
  cardHeadP: { margin: '.2rem 0 0', color: '#94a3b8', fontSize: '.8rem' },
  metrics: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '.7rem', marginTop: '1rem' },
  metric: { display: 'grid', gap: '.45rem', padding: '.85rem', border: '1px solid rgba(148,163,184,.13)', borderRadius: 10, color: '#94a3b8', fontSize: '.82rem' },
  metricStrong: { color: '#22e58a', fontSize: '1.1rem' },
  source: { color: '#64748b', fontSize: '.78rem', margin: '.75rem 0 .25rem' },
  note: { color: '#cbd5e1', lineHeight: 1.5, fontSize: '.88rem' },
  muted: { color: '#94a3b8', lineHeight: 1.5 },
  error: { color: '#fbbf24', lineHeight: 1.5 },
  link: { display: 'inline-block', color: '#22e58a', fontWeight: 700, marginTop: '.4rem' },
  message: { textAlign: 'center', padding: '3rem', color: '#94a3b8' }
};
