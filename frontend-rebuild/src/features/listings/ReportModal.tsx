// Hộp thoại báo cáo tin đăng hoặc người dùng.
import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { protectedApi } from '@/features/session/client';
import { useSession } from '@/features/session/Session';
import { errorText, type Envelope } from '@/shared/api';
import { Button } from '@/shared/ui';

export type ReportTargetType = 'LISTING' | 'USER';

const LISTING_REASONS = ['FRAUD_SCAM', 'PROHIBITED_GOODS', 'SPAM', 'OFFENSIVE_CONTENT', 'INAPPROPRIATE_BEHAVIOR', 'OTHER'] as const;

const USER_REASONS = ['FRAUD_SCAM', 'INAPPROPRIATE_BEHAVIOR', 'OFFENSIVE_CONTENT', 'SPAM', 'PROHIBITED_GOODS', 'OTHER'] as const;

export function ReportModal({
  isOpen,
  onClose,
  targetType,
  targetId,
  targetLabel,
}: {
  isOpen: boolean;
  onClose: () => void;
  targetType: ReportTargetType;
  targetId: number | null | undefined;
  targetLabel?: string;
}) {
  const { t } = useTranslation();
  const session = useSession();
  const navigate = useNavigate();
  const reasons = targetType === 'USER' ? USER_REASONS : LISTING_REASONS;
  const [reason, setReason] = useState<string>(reasons[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!isOpen || !targetId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    if (session.status !== 'authenticated') {
      onClose();
      navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }

    const cleanDetails = details.trim();
    if (cleanDetails.length < 10) {
      setError(t('report.tooShort'));
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { data } = await protectedApi.post<Envelope<unknown>>('/api/v1/reports', {
        targetType,
        targetId: Number(targetId),
        reason,
        details: cleanDetails,
      });
      if (!data.success) {
        throw new Error(data.message || t('report.failed'));
      }
      setDone(true);
      setDetails('');
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const handleClose = () => {
    setError('');
    setDone(false);
    setReason(reasons[0]);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(15, 23, 42, 0.5)',
        padding: 16,
      }}
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-heading"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          background: '#ffffff',
          borderRadius: 16,
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #f1f5f9',
            background: '#fff1f2',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#be123c' }}>
            <AlertTriangle size={18} aria-hidden="true" />
            <h2 id="report-modal-heading" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              {targetType === 'USER' ? t('report.userHeading') : t('report.listingHeading')}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={t('common.close')}
            onClick={handleClose}
            style={{ minWidth: 32, minHeight: 32 }}
          >
            <X size={18} />
          </button>
        </div>

        {done ? (
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p role="status" style={{ margin: 0, fontSize: 14, color: '#065f46', background: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: 10, padding: '12px 14px' }}>
              {t('report.sent')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button className="primary" onClick={handleClose}>
                {t('common.close')}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ margin: 0, fontSize: 13, color: '#475569', lineHeight: 1.5 }}>
              {t('report.target')} <strong style={{ color: '#0f172a' }}>{targetLabel || `#${targetId}`}</strong>
            </p>

            <div>
              <label htmlFor="report-reason" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#1e293b' }}>
                {t('report.reason')}
              </label>
              <select
                id="report-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14 }}
              >
                {reasons.map((item) => (
                  <option key={item} value={item}>
                    {t(`report.reasons.${targetType}.${item}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="report-details" style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#1e293b' }}>
                {t('report.details')}
              </label>
              <textarea
                id="report-details"
                rows={4}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t('report.detailsPlaceholder')}
                style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, resize: 'vertical' }}
              />
            </div>

            {error && (
              <p role="alert" className="field-error" style={{ margin: 0 }}>
                {error}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <Button type="button" onClick={handleClose} disabled={busy}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" className="primary" disabled={busy}>
                {busy ? t('listing.submitting') : t('report.submit')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
