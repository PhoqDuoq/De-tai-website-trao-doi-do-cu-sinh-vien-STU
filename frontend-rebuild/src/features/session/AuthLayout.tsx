import { Link, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import './register.css';
import './auth.css';

export const AUTH_PATHS = ['/login', '/register', '/register/complete', '/forgot-password', '/verify-email'];
const REGISTER_SIDE = ['/register', '/register/complete', '/verify-email'];

// Bố cục chung cho các trang tài khoản (theo demo/Login): ảnh khuôn viên phủ nền, form là thẻ kính ở giữa.
export function AuthLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const alt = REGISTER_SIDE.includes(pathname);
  return <div className="auth-page">
    <div className="auth-photo" aria-hidden="true">
      <img src="/hero/1.jpg" alt="" className={alt ? '' : 'on'}/>
      <img src="/hero/4.jpg" alt="" className={alt ? 'on' : ''}/>
    </div>
    <div className="auth-card">
      <div className="auth-brand">
        <Link to="/"><img src="/logo-header.png" alt={t('auth.brandBack')} height={40}/></Link>
        <Link className="auth-back" to="/"><ChevronLeft size={16} aria-hidden="true"/>{t('auth.backToStore')}</Link>
      </div>
      <div className="auth-body" key={pathname}><Outlet/></div>
      <footer className="auth-legal">
        <span>© 2026 STU Marketplace</span>
        <nav aria-label={t('auth.policies')}><Link to="/safety">{t('auth.postingRules')}</Link><Link to="/privacy">{t('auth.privacy')}</Link><Link to="/support">{t('auth.support')}</Link></nav>
      </footer>
    </div>
  </div>;
}
