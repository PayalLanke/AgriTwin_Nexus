import React, { useState } from 'react';
import { Bell } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { farmerCopy } from '../utils/farmerContent';

export default function NotificationCenter() {
  const [isOpen, setIsOpen] = useState(false);
  const { language } = useLanguage();
  const text = farmerCopy(language);

  return (
    <div style={styles.wrap}>
      <button type="button" style={styles.button} onClick={() => setIsOpen((open) => !open)} aria-label={text.notifications} aria-expanded={isOpen}>
        <Bell size={18} color="var(--color-primary)" />
      </button>
      {isOpen && <div style={styles.panel} role="status"><strong style={styles.title}>{text.notifications}</strong><p style={styles.message}>{text.noNotifications}</p></div>}
    </div>
  );
}

const styles = {
  wrap: { position: 'relative' },
  button: { width: 40, height: 40, display: 'grid', placeItems: 'center', background: 'rgba(34,229,138,.08)', border: '1px solid rgba(34,229,138,.2)', borderRadius: 10, cursor: 'pointer' },
  panel: { position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 1000, width: 280, padding: '1rem', background: '#0b1712', border: '1px solid rgba(34,229,138,.22)', borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,.45)' },
  title: { color: '#fff', fontSize: '.9rem' },
  message: { color: '#94a3b8', fontSize: '.85rem', lineHeight: 1.5, margin: '.5rem 0 0' }
};
