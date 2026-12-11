import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { farmService } from '../services/farmService';
import { useLanguage } from '../context/LanguageContext';
import FarmerGuidanceCard from '../components/FarmerGuidanceCard';
import FarmMap from '../components/FarmMap';
import { farmerCopy, translateCrop } from '../utils/farmerContent';
import { MapPin, Plus, Sprout } from 'lucide-react';

export default function DashboardPage() {
  const { t, language } = useLanguage();
  const farmerText = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [selectedFarm, setSelectedFarm] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const areaHa = useMemo(() => farms.reduce((total, farm) => total + (Number(farm.areaHectares) || 0), 0), [farms]);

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

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <p style={styles.eyebrow}>{t('farmer_portal')}</p>
          <h1 style={styles.title}>{t('dash_title')}</h1>
          <p style={styles.subtitle}>{t('dash_subtitle')}</p>
        </div>
        <Link to="/farms/add" style={styles.addButton}><Plus size={17} />{t('dash_add_farm_btn')}</Link>
      </header>

      <section style={styles.stats}>
        <article style={styles.statCard}><span>{t('dash_total_farms')}</span><strong>{isLoading ? '…' : farms.length}</strong></article>
        <article style={styles.statCard}><span>{t('dash_total_area_ha')}</span><strong>{areaHa.toFixed(2)} ha</strong></article>
            <article style={styles.statCard}><span>{t('common_crop')}</span><strong style={{ color: '#fff', fontSize: '1rem' }}>{selectedFarm ? translateCrop(selectedFarm.farmerConfirmedCrop || selectedFarm.modelDetectedCrop || selectedFarm.cropType, language) : '—'}</strong></article>
      </section>

      {isLoading ? <p style={styles.empty}>{farmerText.checking}</p> : !selectedFarm ? (
        <section style={styles.empty}>
          <Sprout size={36} color="#22e58a" />
          <p>{farmerText.noFarms}</p>
          <Link to="/farms/add" style={styles.addButton}><Plus size={16} />{t('dash_add_farm_btn')}</Link>
        </section>
      ) : (
        <>
          <div style={styles.farmBar}>
            <label htmlFor="dashboard-farm" style={styles.fieldLabel}>{farmerText.chooseFarm}</label>
            <select id="dashboard-farm" value={selectedFarm.id} onChange={(event) => setSelectedFarm(farms.find((farm) => String(farm.id) === event.target.value) || null)} style={styles.select}>
              {farms.map((farm) => <option key={farm.id} value={farm.id}>{farm.farmName}</option>)}
            </select>
            <Link to={`/farms/${selectedFarm.id}`} style={styles.textLink}>{t('dash_view_farms_btn')}</Link>
          </div>
          <div style={styles.grid}>
            <div style={styles.mapCard}>
              <div style={styles.cardHeading}><MapPin size={18} color="#22e58a" /><h2 style={styles.cardHeadingH2}>{selectedFarm.farmName}</h2></div>
              <p style={styles.coordinates}>{Number(selectedFarm.latitude).toFixed(5)}° N, {Number(selectedFarm.longitude).toFixed(5)}° E</p>
              <div style={styles.mapWrap}>
                <FarmMap key={selectedFarm.id} initialLat={Number(selectedFarm.latitude)} initialLng={Number(selectedFarm.longitude)} initialBoundary={selectedFarm.boundaryGeoJSON || selectedFarm.boundary} readOnly />
              </div>
            </div>
            <div style={styles.guidance}><FarmerGuidanceCard farm={selectedFarm} weather={selectedFarm.lastWeatherUpdate} language={language} /></div>
          </div>
          <nav style={styles.links} aria-label="Farm actions">
            <Link to="/farms">{t('nav_my_farms')}</Link>
            <Link to="/recommendations">{t('nav_recommendations')}</Link>
            <Link to="/digital-twin">{t('nav_digital_twin')}</Link>
            <Link to="/satellite">{t('nav_satellite')}</Link>
          </nav>
        </>
      )}
    </main>
  );
}

const styles = {
  page: { display: 'grid', gap: '1.1rem', maxWidth: 1280, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' },
  eyebrow: { textTransform: 'uppercase', letterSpacing: '.08em', color: '#22e58a', fontWeight: 800, fontSize: '.72rem', margin: '0 0 .25rem' },
  title: { color: '#fff', fontSize: '1.7rem', margin: 0 },
  subtitle: { color: '#94a3b8', margin: '.35rem 0 0' },
  addButton: { display: 'inline-flex', alignItems: 'center', gap: '.4rem', background: '#22e58a', color: '#062014', borderRadius: 10, padding: '.7rem .9rem', fontWeight: 800, textDecoration: 'none' },
  stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '.75rem' },
  statCard: { display: 'grid', gap: '.4rem', background: '#0b1712', border: '1px solid rgba(34,229,138,.17)', borderRadius: 12, padding: '.9rem 1rem', color: '#94a3b8', fontSize: '.84rem' },
  statCardStrong: { color: '#fff' },
  farmBar: { display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' },
  fieldLabel: { color: '#94a3b8', fontSize: '.85rem' },
  select: { minWidth: 210, padding: '.6rem .8rem', borderRadius: 9, color: '#fff', background: '#0b1612', border: '1px solid rgba(34,229,138,.28)' },
  textLink: { color: '#22e58a', fontWeight: 700 },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,380px),1fr))', gap: '1rem', alignItems: 'start' },
  mapCard: { minWidth: 0, background: '#0b1712', border: '1px solid rgba(34,229,138,.17)', borderRadius: 14, padding: '1rem' },
  cardHeading: { display: 'flex', alignItems: 'center', gap: '.5rem' },
  cardHeadingH2: { margin: 0, color: '#fff', fontSize: '1rem' },
  coordinates: { color: '#94a3b8', fontSize: '.82rem', margin: '.35rem 0 .75rem' },
  mapWrap: { height: 340, overflow: 'hidden', borderRadius: 10 },
  guidance: { display: 'grid', gap: '.75rem' },
  empty: { minHeight: 180, display: 'grid', alignContent: 'center', justifyItems: 'center', gap: '.65rem', borderRadius: 14, background: '#0b1712', color: '#cbd5e1' },
  links: { display: 'flex', flexWrap: 'wrap', gap: '.75rem 1.2rem', padding: '.75rem 0' }
};
