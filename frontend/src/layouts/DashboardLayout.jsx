import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';
import { useLanguage } from '../context/LanguageContext';

export default function DashboardLayout() {
  const location = useLocation();
  const { t } = useLanguage();

  const getPageTitle = (path) => {
    if (path.startsWith('/farms/add')) return t('add_farm_title');
    if (path.startsWith('/farms/edit')) return t('edit_farm_title');
    if (path.startsWith('/farms/view')) return t('farms_title');
    if (path.startsWith('/farms')) return t('farms_title');
    if (path.startsWith('/digital-twin')) return t('twin_title');
    if (path.startsWith('/satellite')) return t('sat_title');
    if (path.startsWith('/weather')) return t('wx_title');
    if (path.startsWith('/pest-risk')) return t('risk_title');
    if (path.startsWith('/yield')) return t('yield_title');
    if (path.startsWith('/recommendations')) return t('rec_title');
    if (path.startsWith('/reports')) return t('rep_title');
    if (path.startsWith('/settings')) return t('settings_title');
    return t('dash_title');
  };

  return (
    <div style={styles.appContainer}>
      <Topbar pageTitle={getPageTitle(location.pathname)} />
      <div style={styles.bodyLayout}>
        <Sidebar />
        <main style={styles.contentArea}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

const styles = {
  appContainer: {
    display: 'flex',
    flexDirection: 'column',
    minHeight: '100vh',
    backgroundColor: '#070e0b',
    color: '#f8fafc'
  },
  bodyLayout: {
    display: 'flex',
    flex: 1,
    minWidth: 0,
    overflow: 'hidden'
  },
  contentArea: {
    flex: 1,
    padding: '1.75rem 2rem 3rem 2rem',
    overflowY: 'auto',
    minWidth: 0
  }
};
