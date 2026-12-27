import { useEffect, useState, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { publicApi, type Envelope } from '@/shared/api';
import { Button } from '@/shared/ui';
import { useSession } from './Session';

export function VerifyEmailPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get('token');
  const navigate = useNavigate();
  const session = useSession();

  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const handled = useRef(false);

  useEffect(() => {
    document.title = t('auth.verifyTitle');
  }, [t]);

  useEffect(() => {
    if (handled.current) return;
    if (!token) {
      setStatus('error');
      setErrorMessage(t('auth.verifyNoToken'));
      return;
    }

    handled.current = true;
    (async () => {
      try {
        const { data } = await publicApi.get<Envelope<any>>('/api/v1/auth/verify-email', {
          params: { token },
        });

        if (data.success) {
          if (data.data && localStorage.getItem('accessToken')) {
            localStorage.setItem('user', JSON.stringify(data.data));
            window.dispatchEvent(new Event('stu:session-changed'));
          }
          setStatus('success');
          // Chờ 1.5 giây để người dùng thấy thông báo xác minh thành công trước khi điều hướng
          setTimeout(() => {
            if (session.status === 'authenticated' || localStorage.getItem('accessToken')) {
              navigate('/account/profile', {
                replace: true,
                state: { notice: t('auth.verifiedNotice') },
              });
            } else {
              navigate('/login?verified=true', {
                replace: true,
                state: { notice: t('auth.verifiedLoginNotice') },
              });
            }
          }, 1500);
        } else {
          setStatus('error');
          setErrorMessage(data.message || t('auth.verifyInvalid'));
        }
      } catch (err: any) {
        setStatus('error');
        const msg = err.response?.data?.message || err.message || t('auth.verifyEmailInvalid');
        setErrorMessage(msg);
      }
    })();
  }, [token, session.status, navigate]);

  return (
    <section>
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 64,
            height: 64,
            borderRadius: '50%',
            marginBottom: 20,
            background: status === 'loading' ? '#f1f5f9' : status === 'success' ? '#dcfce7' : '#fee2e2',
          }}
        >
          {status === 'loading' ? (
            <Loader2 size={32} color="#64748b" className="animate-spin" />
          ) : status === 'success' ? (
            <CheckCircle2 size={36} color="#16a34a" />
          ) : (
            <AlertCircle size={36} color="#dc2626" />
          )}
        </div>

        <h1 style={{ marginBottom: 12 }}>
          {status === 'loading'
            ? t('auth.verifying')
            : status === 'success'
              ? t('auth.verifiedSuccess')
              : t('auth.verifyFailed')}
        </h1>

        <p style={{ color: '#475569', fontSize: 15, lineHeight: 1.6, marginBottom: 28 }}>
          {status === 'loading'
            ? t('auth.verifyingDesc')
            : status === 'success'
              ? t('auth.verifiedDesc')
              : errorMessage}
        </p>

        {status === 'success' && (
          <div>
            <Button
              className="primary"
              onClick={() => {
                if (session.status === 'authenticated') {
                  navigate('/account/profile', { replace: true });
                } else {
                  navigate('/login?verified=true', { replace: true });
                }
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              {t('auth.continueNow')} <ArrowRight size={16} />
            </Button>
          </div>
        )}

        {status === 'error' && (
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link className="button primary" to="/login">
              {t('auth.goToLogin')}
            </Link>
            <Link className="button" to="/">
              {t('auth.goHome')}
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
