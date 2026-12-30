// Nút, hộp thoại, thông báo rỗng/lỗi và khung chờ tải dùng chung.
import { forwardRef, useLayoutEffect, useRef, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { X, SearchX, WifiOff } from 'lucide-react';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function Button(
  { className = '', ...props },
  ref,
) {
  return <button ref={ref} className={`button ${className}`} {...props} />;
});
/** Ô nhập số tiền: hiện 500.000 khi gõ, còn `value`/`onValue` là chuỗi số thô "500000". */
export function MoneyInput({
  value,
  onValue,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValue: (digits: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const digitsAfterCaret = useRef<number | null>(null);
  const text = value === '' ? '' : Math.round(Number(value)).toLocaleString('vi-VN');
  // Thêm dấu chấm làm con trỏ nhảy về cuối: đặt lại theo số chữ số nằm bên phải nó.
  useLayoutEffect(() => {
    if (digitsAfterCaret.current === null) return;
    let at = text.length;
    for (let left = digitsAfterCaret.current; left > 0 && at > 0; at--) if (text[at - 1] !== '.') left--;
    if (text[at - 1] === '.') at--;
    digitsAfterCaret.current = null;
    input.current?.setSelectionRange(at, at);
  });
  return (
    <input
      {...props}
      ref={input}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={17} // 13 chữ số, vừa cột price DECIMAL(15,2)
      value={text}
      onChange={e => {
        const { value: typed, selectionStart } = e.target;
        digitsAfterCaret.current = typed.slice(selectionStart ?? typed.length).replace(/\D/g, '').length;
        onValue(typed.replace(/\D/g, '').replace(/^0+(?=\d)/, ''));
      }}
    />
  );
}
export function Modal({
  title,
  children,
  trigger,
  open,
  onOpenChange,
}: {
  title: string;
  children: ReactNode;
  trigger: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim" />
        <Dialog.Content className="dialog">
          <div className="dialog-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label={t('common.close')}>
              <X aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            {t('common.dialogHint', { title })}
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Feedback({ error, retry, children }: { error?: string; retry?: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="feedback" role={error ? 'alert' : 'status'}>
      {error ? <WifiOff aria-hidden="true" /> : <SearchX aria-hidden="true" />}
      <h2>{error ? t('common.loadFailed') : t('common.noMatches')}</h2>
      <p>{error || t('common.noMatchesDesc')}</p>
      {retry && <Button onClick={retry}>{t('common.retry')}</Button>}
      {children}
    </div>
  );
}
export function SkeletonGrid() {
  const { t } = useTranslation();
  return (
    <div aria-busy="true" role="status" aria-label={t('common.loadingListings')}>
      <span className="sr-only">{t('common.loadingListings')}</span>
      <div className="product-grid">
        {Array.from({ length: 12 }, (_, i) => (
          <div className="skeleton-card" key={i} aria-hidden="true">
            <div />
            <span />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
