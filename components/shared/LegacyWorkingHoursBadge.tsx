'use client';

import { useI18n } from '@/contexts/I18nContext';

export default function LegacyWorkingHoursBadge() {
  const { t } = useI18n();
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-yellow-200 text-yellow-900 border border-yellow-400 shrink-0">
      {t('appointments.legacyWorkingHoursBadge')}
    </span>
  );
}