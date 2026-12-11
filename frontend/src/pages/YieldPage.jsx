import React, { useEffect, useState } from 'react';
import { farmService } from '../services/farmService';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy, translateCrop } from '../utils/farmerContent';
import { TrendingUp } from 'lucide-react';

export default function YieldPage() {
  const { t, language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then((items) => { if (active) { setFarms(items); setFarm(items[0] || null); } })
      .catch((error) => console.error('Could not load farms:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div><h1 style={styles.title}>{t('yield_title')}</h1><p style={styles.note}>{text.yieldNote}</p></div>
        {farms.length > 1 && <select value={farm?.id || ''} onChange={(event) => setFarm(farms.find((item) => String(item.id) === String(event.target.value)) || null)} aria-label={text.chooseFarm} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select>}
      </header>
      {loading ? <p style={styles.muted}>{text.checking}</p> : !farm ? <p style={styles.muted}>{text.noFarms}</p> : (
        <section style={styles.card}>
          <TrendingUp size={22} color="#fbbf24" />
          <h2 style={styles.farm}>{farm.farmName}</h2>
          <p style={styles.muted}>{text.crop}: {translateCrop(farm.farmerConfirmedCrop || farm.modelDetectedCrop || farm.cropType, language)}</p>
          <p style={styles.unavailable}>{text.yieldNote}</p>
        </section>
      )}
    </main>
  );
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 900, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
  title: { margin: 0, color: '#fff', fontSize: '1.5rem' },
  note: { color: '#94a3b8', maxWidth: 680, lineHeight: 1.55, margin: '.4rem 0 0' },
  select: { minWidth: 190, padding: '.65rem .8rem', color: '#fff', background: '#0b1612', border: '1px solid rgba(34,229,138,.25)', borderRadius: 9 },
  card: { display: 'grid', justifyItems: 'start', gap: '.5rem', padding: '1.2rem', border: '1px solid rgba(251,191,36,.22)', borderRadius: 14, background: '#0b1712' },
  farm: { color: '#fff', margin: 0, fontSize: '1.05rem' },
  muted: { color: '#94a3b8', lineHeight: 1.5 },
  unavailable: { color: '#fcd34d', lineHeight: 1.55, margin: 0 }
};
