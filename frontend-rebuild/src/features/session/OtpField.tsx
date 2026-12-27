import { useEffect, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n/config';
import { KeyRound } from 'lucide-react';

export const otpError = (code: string) => (/^\d{6}$/.test(code) ? '' : i18n.t('validation.otp'));

/** Đếm ngược số giây còn phải chờ trước khi được gửi lại mã (máy chủ cũng chặn 60 giây). */
export function useCooldown(initial: number) {
  const [seconds, setSeconds] = useState(initial);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds] as const;
}

// Ô nhập mã 6 số, dùng chung cho đăng ký và quên mật khẩu.
export function OtpField({
  value,
  onChange,
  error,
  inputRef,
}: {
  value: string;
  onChange: (code: string) => void;
  error?: string;
  inputRef: Ref<HTMLInputElement>;
}) {
  const { t } = useTranslation();
  return (
    <div className="input-group">
      <label htmlFor="otp-code">{t('auth.otp')}</label>
      <div className="input-control-wrap">
        <KeyRound size={18} className="input-icon" aria-hidden="true" />
        <input
          id="otp-code"
          ref={inputRef}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder={t('auth.otpPlaceholder')}
          value={value}
          aria-invalid={!!error}
          aria-describedby={error ? 'otp-code-error' : undefined}
          onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        />
      </div>
      {error && (
        <p id="otp-code-error" className="field-error-msg">
          {error}
        </p>
      )}
    </div>
  );
}
