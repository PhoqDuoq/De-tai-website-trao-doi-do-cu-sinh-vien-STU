// Phiên đăng nhập dùng chung (SessionProvider, useSession) và các trang đăng nhập, quên mật khẩu.
import axios from 'axios';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Ban, CheckCircle2, Eye, EyeOff, Info, Lock, LogIn, Mail, User, X } from 'lucide-react';
import { errorText, publicApi, type Envelope } from '@/shared/api';
import { Button } from '@/shared/ui';
import { Trans, useTranslation } from 'react-i18next';
import { emailFormatError, fieldMessage, loginIdError } from './registerContract';
import { GoogleButton } from './GoogleButton';
import { OtpField, otpError, useCooldown } from './OtpField';
import {
  ACCOUNT_DEACTIVATED,
  isCurrentSession,
  sessionGeneration,
  protectedApi,
  safeReturn,
  saveSession,
  type AuthResult,
  type SessionUser,
} from './client';
import { syncGuestActivity } from '@/features/marketplace/userActivity';
type Session = { status: 'guest' | 'loading' | 'authenticated' | 'error'; user: SessionUser | null; retry: () => void };
const Context = createContext<Session>({ status: 'guest', user: null, retry: () => undefined });
export const useSession = () => useContext(Context);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<Session, 'retry'>>({
    status: localStorage.getItem('accessToken') ? 'loading' : 'guest',
    user: null,
  });
  const restore = useCallback(() => {
    let active = true;
    if (!localStorage.getItem('accessToken')) {
      setState({ status: 'guest', user: null });
      return () => {
        active = false;
      };
    }
    setState({ status: 'loading', user: null });
    protectedApi
      .get<Envelope<SessionUser>>('/api/v1/users/me')
      .then(({ data }) => {
        if (!data.success || !data.data) throw new Error('Invalid session response');
        if (active) {
          localStorage.setItem('user', JSON.stringify(data.data));
          setState({ status: 'authenticated', user: data.data });
          syncGuestActivity().catch(cause => console.warn('Không đồng bộ được lịch sử của khách', cause));
        }
      })
      .catch(() => {
        if (active) setState({ status: localStorage.getItem('accessToken') ? 'error' : 'guest', user: null });
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let cancel = restore();
    const update = () => {
      cancel();
      cancel = restore();
    };
    const expired = () => {
      cancel();
      setState({ status: 'guest', user: null });
    };
    const storage = (event: StorageEvent) => {
      if (event.key === 'accessToken' || event.key === null) update();
    };
    const profile = (event: Event) => {
      const detail = (event as CustomEvent<Partial<Pick<SessionUser, 'fullName' | 'avatarUrl'>>>).detail;
      if (detail)
        setState(current =>
          current.user
            ? {
                ...current,
                user: {
                  ...current.user,
                  ...(detail.fullName ? { fullName: detail.fullName } : {}),
                  ...('avatarUrl' in detail ? { avatarUrl: detail.avatarUrl } : {}),
                },
              }
            : current,
        );
    };
    window.addEventListener('stu:profile-updated', profile);
    window.addEventListener('stu:session-changed', update);
    window.addEventListener('stu:session-expired', expired);
    window.addEventListener('storage', storage);
    return () => {
      cancel();
      window.removeEventListener('stu:profile-updated', profile);
      window.removeEventListener('stu:session-changed', update);
      window.removeEventListener('stu:session-expired', expired);
      window.removeEventListener('storage', storage);
    };
  }, [restore]);
  // Báo "đang online" mỗi phút khi tab đang mở; tắt tab hoặc ẩn tab thì ngừng, sau 2 phút người khác thấy "Hoạt động X trước".
  useEffect(() => {
    if (state.status !== 'authenticated') return;
    const beat = () => {
      if (document.visibilityState === 'visible')
        protectedApi.post('/api/v1/users/me/heartbeat').catch(() => undefined);
    };
    beat();
    const timer = window.setInterval(beat, 60_000);
    document.addEventListener('visibilitychange', beat);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [state.status]);
  return (
    <Context.Provider value={{ ...state, retry: () => window.dispatchEvent(new Event('stu:session-changed')) }}>
      {children}
    </Context.Provider>
  );
}
export function SignInPrompt({ returnTo }: { returnTo: string }) {
  const { t } = useTranslation();
  const session = useSession();
  return (
    <div className="session-prompt" role="status">
      <LogIn aria-hidden="true" />
      <h2>{session.status === 'error' ? t('auth.sessionUnchecked') : t('auth.signInToSave')}</h2>
      <p>
        {session.status === 'error'
          ? t('auth.sessionErrorDesc')
          : t('auth.signInToSaveDesc')}
      </p>
      {session.status === 'error' ? (
        <Button onClick={session.retry}>{t('auth.recheckSession')}</Button>
      ) : (
        <Link className="button primary" to={`/login?redirect=${encodeURIComponent(safeReturn(returnTo))}`}>
          {t('auth.signIn')}
        </Link>
      )}
    </div>
  );
}
export function LoginPage() {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = t('auth.loginTitle');
  }, [t]);
  const active = useRef(true);
  const lock = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const session = useSession();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bannedModalMessage, setBannedModalMessage] = useState<string | null>(null);
  const [deactivated, setDeactivated] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ id?: string; password?: string }>({});
  const idRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);
  const isVerified =
    params.get('verified') === 'true' || Boolean(location.state?.verifiedSuccess) || Boolean(location.state?.notice);
  const target = safeReturn(params.get('redirect') || (isVerified ? '/account/profile' : '/account'));
  useEffect(() => {
    if (session.status === 'authenticated') navigate(target, { replace: true });
  }, [session.status, target, navigate]);
  return (
    <>
      <form
        className="auth-stack"
        noValidate
        onSubmit={async event => {
          event.preventDefault();
          if (lock.current) return;
          const invalid = {
            id: loginIdError(username) || undefined,
            password: password.trim() ? undefined : t('validation.passwordRequired'),
          };
          setErrors(invalid);
          if (invalid.id || invalid.password) {
            (invalid.id ? idRef : pwRef).current?.focus();
            return;
          }
          lock.current = true;
          setBusy(true);
          setError('');
          setDeactivated(null);
          const origin = sessionGeneration();
          try {
            const { data } = await publicApi.post<Envelope<AuthResult>>('/api/v1/auth/login', {
              emailOrStudentCode: username.trim(),
              password,
            });
            if (!active.current || !isCurrentSession(origin)) return;
            if (!data.success || !data.data?.accessToken)
              throw new Error(data.message || t('auth.loginFailed'));
            saveSession(data.data);
            window.dispatchEvent(new Event('stu:session-changed'));
            navigate(target, { replace: true });
          } catch (cause) {
            if (axios.isAxiosError(cause)) {
              const status = cause.response?.status;
              const serverMsg = String(cause.response?.data?.message || '');
              if (cause.response?.data?.code === ACCOUNT_DEACTIVATED) {
                setDeactivated(serverMsg);
                return;
              }
              const isBanned =
                status === 403 || status === 423 || /locked|suspended|disabled|ban|khóa|vô hiệu/i.test(serverMsg);
              if (isBanned) {
                setBannedModalMessage(
                  serverMsg ||
                    t('auth.bannedDefault'),
                );
                return;
              }
            }
            setError(t('auth.loginFailedHint'));
          } finally {
            lock.current = false;
            if (active.current) setBusy(false);
          }
        }}
      >
        <h1>{t('auth.loginHeading')}</h1>
        {isVerified && (
          <div role="status" className="auth-alert ok">
            <CheckCircle2 size={18} aria-hidden="true" style={{ verticalAlign: '-4px', marginRight: 6 }} />
            <strong>{t('auth.verifiedSuccess')}</strong> {t('auth.verifiedSuccessDesc')}
          </div>
        )}
        {error && (
          <p role="alert" className="auth-alert">
            {error}
          </p>
        )}
        {deactivated !== null && (
          <p role="alert" className="auth-alert deactivated">
            <Info size={18} aria-hidden="true" />
            <span>
              {deactivated || t('auth.deactivatedDefault')}{' '}
              <Link className="auth-link" to="/support">
                {t('auth.contactSupport')}
              </Link>
            </span>
          </p>
        )}
        <div className="input-group">
          <label htmlFor="login-id">{t('auth.emailOrStudentCode')}</label>
          <div className="input-control-wrap">
            <User size={18} className="input-icon" aria-hidden="true" />
            <input
              id="login-id"
              ref={idRef}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder={t('auth.idPlaceholder')}
              value={username}
              aria-invalid={!!errors.id}
              aria-describedby={errors.id ? 'login-id-error' : undefined}
              onChange={event => {
                setUsername(event.target.value);
                setErrors(current => ({ ...current, id: undefined }));
              }}
              onBlur={() => {
                if (username.trim()) setErrors(current => ({ ...current, id: loginIdError(username) || undefined }));
              }}
            />
          </div>
          {errors.id && (
            <p id="login-id-error" className="field-error-msg">
              {errors.id}
            </p>
          )}
        </div>
        <div className="input-group">
          <div className="auth-label-row">
            <label htmlFor="login-password">{t('auth.password')}</label>
            <Link className="auth-link" to="/forgot-password">
              {t('auth.forgotPassword')}
            </Link>
          </div>
          <div className="input-control-wrap">
            <Lock size={18} className="input-icon" aria-hidden="true" />
            <input
              id="login-password"
              ref={pwRef}
              type={visible ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              onChange={event => {
                setPassword(event.target.value);
                setErrors(current => ({ ...current, password: undefined }));
              }}
            />
            <button
              type="button"
              className="password-toggle-btn"
              aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" className="field-error-msg">
              {errors.password}
            </p>
          )}
        </div>
        <button className="register-submit-btn" type="submit" disabled={busy} aria-busy={busy || undefined}>
          {busy ? t('auth.signingIn') : t('auth.signIn')}
        </button>
        <GoogleButton
          text="signin_with"
          target={target}
          onBanned={(message, code) =>
            code === ACCOUNT_DEACTIVATED
              ? setDeactivated(message)
              : setBannedModalMessage(
                  message ||
                    t('auth.bannedDefault'),
                )
          }
        />
        <p className="auth-switch">
          {t('auth.noAccount')}{' '}
          <Link to={`/register${params.has('redirect') ? `?redirect=${encodeURIComponent(target)}` : ''}`}>
            {t('auth.createAccount')}
          </Link>
        </p>
      </form>
      {bannedModalMessage && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(15, 23, 42, 0.55)',
            padding: 16,
          }}
          onClick={() => setBannedModalMessage(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="banned-account-title"
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              background: '#ffffff',
              borderRadius: 16,
              border: '1px solid #fecdd3',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.2)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                background: '#fff1f2',
                borderBottom: '1px solid #ffe4e6',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#be123c' }}>
                <Ban size={20} aria-hidden="true" />
                <h2 id="banned-account-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                  {t('auth.bannedHeading')}
                </h2>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label={t('common.close')}
                onClick={() => setBannedModalMessage(null)}
                style={{ minWidth: 32, minHeight: 32 }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 14, color: '#334155', lineHeight: 1.6 }}>
                {t('auth.bannedLead')}
              </p>
              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  color: '#9f1239',
                  background: '#fff1f2',
                  border: '1px solid #fecdd3',
                  borderRadius: 8,
                  padding: '10px 12px',
                }}
              >
                {t('auth.bannedDetail', { message: bannedModalMessage })}
              </p>
              <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                {t('auth.bannedHelp')}
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button className="primary" onClick={() => setBannedModalMessage(null)}>
                  {t('auth.understood')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [fieldErr, setFieldErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    document.title = t('auth.forgotTitle');
  }, [t]);
  if (sent) return <ResetPasswordForm email={email.trim()} />;
  return (
    <form
      className="auth-stack"
      noValidate
      onSubmit={async event => {
        event.preventDefault();
        const invalid = emailFormatError(email);
        setFieldErr(invalid);
        if (invalid) {
          input.current?.focus();
          return;
        }
        setBusy(true);
        setError('');
        try {
          await publicApi.post('/api/v1/auth/forgot-password', { email: email.trim() });
          setSent(true);
        } catch (cause) {
          setError(errorText(cause));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Link className="auth-link" to="/login" style={{ justifySelf: 'start' }}>
        ‹ {t('auth.backToLogin')}
      </Link>
      <h1>{t('auth.forgotPassword')}</h1>
      {error && (
        <p role="alert" className="auth-alert">
          {error}
        </p>
      )}
      <div className="input-group">
        <label htmlFor="forgot-email">{t('auth.accountEmail')}</label>
        <div className="input-control-wrap">
          <Mail size={18} className="input-icon" aria-hidden="true" />
          <input
            id="forgot-email"
            ref={input}
            type="email"
            autoComplete="email"
            placeholder="dh52001234@student.stu.edu.vn"
            value={email}
            aria-invalid={!!fieldErr}
            aria-describedby={fieldErr ? 'forgot-email-error' : undefined}
            onChange={event => {
              setEmail(event.target.value);
              setFieldErr('');
            }}
            onBlur={() => {
              if (email.trim()) setFieldErr(emailFormatError(email));
            }}
          />
        </div>
        {fieldErr && (
          <p id="forgot-email-error" className="field-error-msg">
            {fieldErr}
          </p>
        )}
      </div>
      <button className="register-submit-btn" type="submit" disabled={busy} aria-busy={busy || undefined}>
        {busy ? t('listing.submitting') : t('auth.sendResetCode')}
      </button>
    </form>
  );
}

// Bước 2 của quên mật khẩu: nhập mã trong email và mật khẩu mới trên cùng một biểu mẫu.
function ResetPasswordForm({ email }: { email: string }) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useCooldown(60);
  const codeRef = useRef<HTMLInputElement>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<{ code?: string; password?: string; confirm?: string }>({});
  const pwRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    document.title = t('auth.resetTitle');
  }, [t]);
  return (
    <form
      className="auth-stack"
      noValidate
      onSubmit={async event => {
        event.preventDefault();
        setError('');
        const invalid = {
          code: otpError(code) || undefined,
          password: fieldMessage('password', password) || undefined,
          confirm: !confirm
            ? t('validation.confirmNewRequired')
            : confirm !== password
              ? t('validation.confirmMismatch')
              : undefined,
        };
        setErrors(invalid);
        if (invalid.code || invalid.password || invalid.confirm) {
          (invalid.code ? codeRef : invalid.password ? pwRef : confirmRef).current?.focus();
          return;
        }
        setBusy(true);
        try {
          await publicApi.post('/api/v1/auth/reset-password', { email, code, newPassword: password });
          setDone(true);
        } catch (cause) {
          setError(errorText(cause));
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>{t('auth.resetHeading')}</h1>
      <p className="auth-muted">
        <Trans i18nKey="auth.resetSentTo" values={{ email }} components={{ b: <b /> }} />
      </p>
      {error && (
        <p role="alert" className="auth-alert">
          {error}
        </p>
      )}
      {done && (
        <p role="status" className="auth-alert ok">
          {t('auth.resetDone')}{' '}
          <Link className="auth-link" to="/login">
            {t('auth.loginWithNew')}
          </Link>
        </p>
      )}
      <OtpField
        value={code}
        inputRef={codeRef}
        error={errors.code}
        onChange={next => {
          setCode(next);
          setErrors(current => ({ ...current, code: undefined }));
        }}
      />
      <div className="input-group">
        <label htmlFor="new-password">{t('auth.newPassword')}</label>
        <div className="input-control-wrap">
          <Lock size={18} className="input-icon" aria-hidden="true" />
          <input
            id="new-password"
            ref={pwRef}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            maxLength={50}
            placeholder={t('auth.passwordPlaceholder')}
            value={password}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'new-password-error' : undefined}
            onChange={event => {
              setPassword(event.target.value);
              setErrors(current => ({ ...current, password: undefined }));
            }}
            onBlur={() => {
              if (password)
                setErrors(current => ({ ...current, password: fieldMessage('password', password) || undefined }));
            }}
          />
          <button
            type="button"
            className="password-toggle-btn"
            aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {errors.password && (
          <p id="new-password-error" className="field-error-msg">
            {errors.password}
          </p>
        )}
      </div>
      <div className="input-group">
        <label htmlFor="confirm-password">{t('auth.confirmNewPassword')}</label>
        <div className="input-control-wrap">
          <Lock size={18} className="input-icon" aria-hidden="true" />
          <input
            id="confirm-password"
            ref={confirmRef}
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            maxLength={50}
            value={confirm}
            aria-invalid={!!errors.confirm}
            aria-describedby={errors.confirm ? 'confirm-password-error' : undefined}
            onChange={event => {
              setConfirm(event.target.value);
              setErrors(current => ({ ...current, confirm: undefined }));
            }}
          />
        </div>
        {errors.confirm && (
          <p id="confirm-password-error" className="field-error-msg">
            {errors.confirm}
          </p>
        )}
      </div>
      <button className="register-submit-btn" type="submit" disabled={busy || done} aria-busy={busy || undefined}>
        {busy ? t('auth.updating') : t('auth.saveNewPassword')}
      </button>
      <button
        type="button"
        className="button"
        disabled={busy || done || cooldown > 0}
        onClick={async () => {
          setError('');
          setCooldown(60);
          try {
            await publicApi.post('/api/v1/auth/forgot-password', { email });
          } catch (cause) {
            setError(errorText(cause));
          }
        }}
      >
        {cooldown > 0 ? t('auth.resendIn', { seconds: cooldown }) : t('auth.resend')}
      </button>
    </form>
  );
}

export function AccountPanel() {
  return <Navigate to="/account/profile" replace />;
}
