import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { farmService } from '../services/farmService';
import { useLanguage } from '../context/LanguageContext';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import { farmerCopy } from '../utils/farmerContent';
import { ShieldAlert } from 'lucide-react';

export default function PestRiskPage() {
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

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div><h1 style={styles.title}>{t('risk_title')}</h1></div>
        {farms.length > 1 && <select value={farm.id} onChange={(event) => setFarm(farms.find((item) => String(item.id) === String(event.target.value)) || null)} aria-label={text.chooseFarm} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select>}
      </header>
      <section style={styles.notice}><ShieldAlert size={20} color="#fbbf24" /><p style={{ margin: 0 }}>{text.riskNote}</p></section>
      <FarmerGuidanceCard farm={farm} weather={farm.lastWeatherUpdate} language={language} />
      <Link to="/recommendations" style={styles.link}>{t('nav_recommendations')}</Link>
    </main>
  );
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1000, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' },
  title: { margin: 0, color: '#fff', fontSize: '1.5rem' },
  subtitle: { margin: '.35rem 0 0', color: '#94a3b8', maxWidth: 680, lineHeight: 1.5 },
  select: { minWidth: 190, padding: '.65rem .8rem', border: '1px solid rgba(34,229,138,.25)', borderRadius: 9, background: '#0b1612', color: '#fff' },
  notice: { display: 'flex', alignItems: 'flex-start', gap: '.65rem', padding: '1rem', border: '1px solid rgba(251,191,36,.25)', borderRadius: 12, background: 'rgba(251,191,36,.06)', color: '#cbd5e1', lineHeight: 1.55 },
  noticeP: { margin: 0 },
  link: { color: '#22e58a', fontWeight: 700 },
  message: { textAlign: 'center', padding: '3rem', color: '#94a3b8' }
};
