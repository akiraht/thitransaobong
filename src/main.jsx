import React, { Suspense, lazy, useState, useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import RotateDeviceOverlay from './components/RotateDeviceOverlay.jsx';
import { SPA_NAVIGATE_EVENT } from './utils/spaNav.js';
import './index.css';

// Tách hoàn toàn bundle của Admin & Mini-Game khỏi trang Thị Trấn chính
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const MiniGameRouterPage = lazy(() => import('./pages/MiniGameRouterPage.jsx'));

const isAdminRoute = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  // Truy cập trang quản trị qua subdomain manunit.<domain> (ví dụ: manunit.domain0 hoặc manunit.localhost)
  return host === 'manunit' || host.startsWith('manunit.');
};

const isMiniGamePath = (pathname) => {
  const path = (pathname || '').toLowerCase();
  return path === '/minigame' || path.startsWith('/minigame/');
};

function RouteLoading() {
  return (
    <div className="min-h-screen bg-[#FFFDF9] flex items-center justify-center text-[#593A47] font-extrabold text-sm">
      ✨ Đang tải...
    </div>
  );
}

function RootRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname || '/');
    window.addEventListener('popstate', syncPath);
    window.addEventListener(SPA_NAVIGATE_EVENT, syncPath);
    return () => {
      window.removeEventListener('popstate', syncPath);
      window.removeEventListener(SPA_NAVIGATE_EVENT, syncPath);
    };
  }, []);

  if (isAdminRoute()) {
    return (
      <Suspense fallback={<RouteLoading />}>
        <AdminPage />
      </Suspense>
    );
  }
  if (isMiniGamePath(pathname)) {
    return (
      <>
        <RotateDeviceOverlay />
        <Suspense fallback={<RouteLoading />}>
          <MiniGameRouterPage currentPath={pathname} />
        </Suspense>
      </>
    );
  }
  return (
    <>
      <RotateDeviceOverlay />
      <App />
    </>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <RootRouter />
  </React.StrictMode>
);
