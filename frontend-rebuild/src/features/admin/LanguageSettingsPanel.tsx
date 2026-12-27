import { useTranslation } from 'react-i18next';
import { Lock } from 'lucide-react';
import { MANAGED_LANGUAGES, toggleManagedLanguage, useEnabledLanguages } from '@/i18n/languageSettings';
import { LanguageFlag, LanguageSwitcher } from '@/shared/LanguageSwitcher';
import { Badge, PageHeader, Switch } from './adminUi';

export function LanguageSettingsPanel() {
  const { t } = useTranslation();
  const enabled = useEnabledLanguages();

  return (
    <>
      <PageHeader
        actions={
          <div className="adm-preview-box">
            <span>{t('admin.langPreview')}</span>
            {enabled.length > 1 ? <LanguageSwitcher /> : <small>{t('admin.langHiddenOnlyVi')}</small>}
          </div>
        }
      />

      <div className="adm-lang-grid">
        {MANAGED_LANGUAGES.map((lang) => {
          const isOn = enabled.includes(lang.code);
          const locked = Boolean(lang.required);
          return (
            <article key={lang.code} className={`adm-lang ${isOn ? 'on' : ''}`}>
              <div className="adm-lang-head">
                <LanguageFlag code={lang.code} size={32} />
                <div className="adm-lang-name">
                  <strong>{t(`language.names.${lang.code}`)} <span>({lang.code.toUpperCase()})</span></strong>
                  <small>{lang.nameNative}</small>
                </div>
                {locked ? (
                  <Badge tone="info" dot={false}><Lock size={12} aria-hidden="true" /> {t('admin.langDefaultBadge')}</Badge>
                ) : (
                  <Switch
                    checked={isOn}
                    onChange={() => toggleManagedLanguage(lang.code)}
                    label={`${isOn ? t('admin.langDisabled') : t('admin.langEnabled')} ${t(`language.names.${lang.code}`)}`}
                  />
                )}
              </div>
              <div className="adm-lang-foot">
                <Badge tone={isOn ? 'success' : 'neutral'}>{isOn ? t('admin.langEnabled') : t('admin.langDisabled')}</Badge>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
