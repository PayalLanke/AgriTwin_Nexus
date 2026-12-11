import React, { useEffect, useState } from 'react';
import { farmService } from '../services/farmService';
import { weatherService } from '../services/weatherService';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy } from '../utils/farmerContent';
import { CloudSun, Droplets, RefreshCw, Thermometer, Wind } from 'lucide-react';

const localeFor = { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' };
const show = (value, suffix = '') => value === null || value === undefined || value === '' ? '—' : `${value}${suffix}`;

export default function WeatherPage() {
  const { t, language } = useLanguage();
  const text = farmerCopy(language);
  const [farms, setFarms] = useState([]);
  const [farm, setFarm] = useState(null);
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    farmService.getFarms()
      .then(async (items) => {
        if (!active) return;
        setFarms(items);
        const first = items[0] || null;
        setFarm(first);
        if (first) {
          try {
            const result = await weatherService.getFarmWeather(first.latitude, first.longitude);
            if (active) setWeather(result);
          } catch (error) {
            console.warn('Weather is unavailable:', error);
          }
        }
      })
      .catch((error) => console.error('Could not load farms:', error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const loadWeather = async (selected) => {
    if (!selected) return;
    setRefreshing(true);
    try {
      setWeather(await weatherService.getFarmWeather(selected.latitude, selected.longitude));
    } catch (error) {
      console.warn('Weather is unavailable:', error);
      setWeather(null);
    } finally {
      setRefreshing(false);
    }
  };

  const selectFarm = (id) => {
    const selected = farms.find((item) => String(item.id) === String(id)) || null;
    setFarm(selected);
    setWeather(null);
    loadWeather(selected);
  };

  if (loading) return <p style={styles.message}>{text.checking}</p>;
  if (!farm) return <p style={styles.message}>{text.noFarms}</p>;
  const current = weather?._raw?.status === 'available' ? weather.current : null;
  const forecast = weather?._raw?.status === 'available' ? weather.forecast : [];
  const locale = localeFor[language] || localeFor.en;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <div>
          <h1 style={styles.title}>{text.weatherTitle}</h1>
          <p style={styles.subtitle}>{text.weatherSubtitle}</p>
          {weather?.dataSource && <small style={styles.source}>{weather.dataSource}{weather.lastUpdated ? ` · ${weather.lastUpdated}` : ''}</small>}
        </div>
        <div style={styles.controls}>
          {farms.length > 1 && <select aria-label={text.chooseFarm} value={farm.id} onChange={(event) => selectFarm(event.target.value)} style={styles.select}>{farms.map((item) => <option key={item.id} value={item.id}>{item.farmName}</option>)}</select>}
          <button type="button" onClick={() => loadWeather(farm)} disabled={refreshing} style={styles.refresh}><RefreshCw size={16} />{refreshing ? text.checking : text.refresh}</button>
        </div>
      </header>

      {!current ? <section style={styles.unavailable}><CloudSun size={28} color="#22e58a" /><p>{text.weatherUnavailable}</p></section> : (
        <>
          <section style={styles.metrics}>
            <Metric icon={<Thermometer size={19} />} label={text.temperature} value={show(current.tempCelsius, ' °C')} />
            <Metric icon={<Droplets size={19} />} label={text.humidity} value={show(current.humidityPercent, '%')} />
            <Metric icon={<CloudSun size={19} />} label={text.rainfall} value={show(current.rainfallMm, ' mm')} />
            <Metric icon={<Wind size={19} />} label={text.wind} value={show(current.windSpeedKmh, ' km/h')} />
            <Metric icon={<CloudSun size={19} />} label={text.pressure} value={show(current.pressureHpa, ' hPa')} />
          </section>
          <section style={styles.forecastSection}>
            <h2 style={styles.sectionTitle}>{text.forecast}</h2>
            {forecast.length ? <div style={styles.forecastGrid}>{forecast.map((day, index) => {
              const date = day.date ? new Date(`${day.date}T12:00:00`) : null;
              const dayName = date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(date) : day.day;
              return <article key={`${day.date}-${index}`} style={styles.dayCard}>
                <strong style={styles.dayName}>{dayName}</strong>
                <span>{text.maxTemperature}: {show(day.tempMax, '°')}</span>
                <span>{text.minTemperature}: {show(day.tempMin, '°')}</span>
                <span>{text.rainChance}: {show(day.rainProbability, '%')}</span>
              </article>;
            })}</div> : <p style={styles.muted}>{text.noForecast}</p>}
          </section>
        </>
      )}
    </main>
  );
}

function Metric({ icon, label, value }) {
  return <article style={styles.metric}>
    <div style={styles.metricLabel}>{icon}<span>{label}</span></div>
    <strong style={styles.metricValue}>{value}</strong>
  </article>;
}

const styles = {
  page: { display: 'grid', gap: '1rem', maxWidth: 1100, margin: '0 auto' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' },
  title: { margin: 0, color: '#fff', fontSize: '1.55rem' },
  subtitle: { color: '#94a3b8', margin: '.35rem 0' },
  source: { color: '#64748b' },
  controls: { display: 'flex', gap: '.6rem', flexWrap: 'wrap' },
  select: { minWidth: 190, padding: '.65rem .8rem', color: '#fff', background: '#0b1612', border: '1px solid rgba(34,229,138,.25)', borderRadius: 9 },
  refresh: { display: 'inline-flex', alignItems: 'center', gap: '.45rem', border: 0, borderRadius: 9, padding: '.65rem .9rem', background: '#22e58a', color: '#062014', fontWeight: 800, cursor: 'pointer' },
  metrics: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '.75rem' },
  metric: { display: 'grid', gap: '.65rem', padding: '1rem', background: '#0b1712', border: '1px solid rgba(34,229,138,.17)', borderRadius: 12 },
  metricLabel: { display: 'flex', alignItems: 'center', gap: '.5rem', color: '#94a3b8', fontSize: '.85rem' },
  metricValue: { color: '#22e58a', fontSize: '1.35rem' },
  forecastSection: { padding: '1rem', background: '#0b1712', border: '1px solid rgba(34,229,138,.17)', borderRadius: 12 },
  sectionTitle: { margin: '0 0 .75rem', color: '#fff', fontSize: '1rem' },
  forecastGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(135px,1fr))', gap: '.65rem' },
  dayCard: { display: 'grid', gap: '.35rem', padding: '.8rem', border: '1px solid rgba(148,163,184,.14)', borderRadius: 10, color: '#cbd5e1', fontSize: '.82rem' },
  dayName: { color: '#22e58a' },
  unavailable: { display: 'grid', justifyItems: 'center', gap: '.5rem', padding: '2rem', background: '#0b1712', borderRadius: 12, color: '#cbd5e1' },
  message: { textAlign: 'center', padding: '3rem', color: '#94a3b8' },
  muted: { color: '#94a3b8' }
};
