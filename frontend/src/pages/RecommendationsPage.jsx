import React, { useEffect, useState } from 'react';
import { farmService } from '../services/farmService';
import { cropDetectionEngine } from '../services/cropDetectionEngine';
import { weatherService } from '../services/weatherService';
import { useLanguage } from '../context/LanguageContext';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import { farmerCopy } from '../utils/farmerContent';
import { RefreshCw, Sprout } from 'lucide-react';

export default function RecommendationsPage() {
  const { language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [selectedFarm, setSelectedFarm] = useState(null);
  const [detection, setDetection] = useState(null);
  const [weather, setWeather] = useState(null);
  const [weatherUnavailable, setWeatherUnavailable] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then((data) => {
        if (!active) return;
        setFarms(data);
        setSelectedFarm(data[0] || null);
      })
      .catch((error) => console.error('Could not load farms:', error))
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setDetection(null);
    setWeather(null);
    setWeatherUnavailable(false);
    if (!selectedFarm) return undefined;
    weatherService.getFarmWeather(selectedFarm.latitude, selectedFarm.longitude)
      .then((data) => { if (active) setWeather(data); })
      .catch(() => { if (active) setWeatherUnavailable(true); });
    return () => { active = false; };
  }, [selectedFarm?.id]);

  const checkField = async () => {
    if (!selectedFarm?.boundary) {
      setNotice(text.refreshUnavailable);
      return;
    }
    setNotice('');
    setIsChecking(true);
    try {
      const result = await cropDetectionEngine.detectCropFromSpectralSignature(
        selectedFarm.boundary,
        selectedFarm.latitude,
        selectedFarm.longitude,
        null,
        { sowingDate: selectedFarm.sowingDate, farmId: selectedFarm.id }
      );
      setDetection(result);
    } finally {
      setIsChecking(false);
    }
  };

  if (isLoading) {
    return <div style={styles.message}>{text.checking}</div>;
  }

  return (
    <main style={styles.container}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>{text.pageTitle}</h1>
          <p style={styles.subtitle}>{text.pageSubtitle}</p>
        </div>
        {farms.length > 0 && (
          <label style={styles.selectWrap}>
            <span>{text.chooseFarm}</span>
            <select
              value={selectedFarm?.id || ''}
              onChange={(event) => setSelectedFarm(farms.find((farm) => String(farm.id) === event.target.value) || null)}
              style={styles.select}
            >
              {farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.farmName}</option>)}
            </select>
          </label>
        )}
      </header>

      {!selectedFarm ? (
        <section style={styles.empty}>
          <Sprout size={34} color="#22e58a" />
          <p>{text.noFarms}</p>
        </section>
      ) : (
        <>
          <FarmerGuidanceCard
            farm={selectedFarm}
            detection={detection}
            weather={weather?._raw?.status === 'available' ? weather : null}
            language={language}
          />
          {weatherUnavailable && <p style={styles.weatherNote}>{text.weatherUnavailable}</p>}
          <div style={styles.footer}>
            <button type="button" style={styles.refresh} onClick={checkField} disabled={isChecking}>
              <RefreshCw size={16} />
              {isChecking ? text.checking : text.refresh}
            </button>
            {notice && <span style={styles.notice} role="status">{notice}</span>}
            <span style={styles.note}>{text.vegetationOnly}</span>
          </div>
        </>
      )}
    </main>
  );
}

const styles = {
  container: { display: 'grid', gap: '1.25rem', maxWidth: 1000, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
  title: { color: '#fff', fontSize: '1.55rem', margin: 0, fontWeight: 800 },
  subtitle: { color: '#94a3b8', margin: '0.35rem 0 0', lineHeight: 1.5 },
  selectWrap: { display: 'grid', gap: '0.35rem', color: '#94a3b8', fontSize: '0.85rem' },
  select: { minWidth: 230, padding: '0.7rem 0.85rem', borderRadius: 10, color: '#f8fafc', background: '#0b1612', border: '1px solid rgba(34,229,138,.28)' },
  message: { padding: '3rem 1rem', textAlign: 'center', color: '#94a3b8' },
  empty: { display: 'grid', justifyItems: 'center', gap: '0.75rem', padding: '3rem', borderRadius: 16, background: '#0b1612', color: '#cbd5e1' },
  footer: { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.6rem 1rem', alignItems: 'center' },
  refresh: { display: 'inline-flex', gap: '0.5rem', alignItems: 'center', padding: '0.7rem 1rem', border: 0, borderRadius: 10, background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  notice: { color: '#fbbf24', fontSize: '0.85rem' },
  note: { gridColumn: '1 / -1', color: '#64748b', fontSize: '0.8rem', margin: 0 },
  weatherNote: { color: '#94a3b8', fontSize: '0.85rem', margin: 0 }
};
