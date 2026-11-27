'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, Calendar, Loader2, Users } from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';
import { convertCurrency, formatPrice as formatPricePlain } from '@/lib/i18n/translations';
import {
  formatAppointmentTimeInShopTz,
  formatShopCalendarDateLabel,
  getShopTodayYMD,
  SHOP_BUSINESS_TIMEZONE,
} from '@/lib/utils/shopHours';
import {
  type EarningsPreset,
  getPresetEarningsRange,
  validateEarningsRange,
} from '@/lib/utils/earningsDateRange';
import { getStatusBadge } from '@/lib/utils/statusBadge';
interface EarningsApiResponse {
  from: string;
  to: string;
  totalAmountBgn: number;
  appointmentCount: number;
  multiServiceWarningCount: number;
  byBarber: {
    barberId: string;
    barberName: string;
    totalAmountBgn: number;
    count: number;
  }[];
  byDay: { date: string; totalAmountBgn: number; count: number }[];
  appointments: {
    id: string;
    startTime: string;
    endTime: string;
    status: string;
    customerName: string;
    barberName: string;
    serviceName: string;
    amountBgn: number;
    date: string;
  }[];
}

interface EarningsTabProps {
  shopId: string;
  shopName?: string;
}

function formatEurOnly(amountBgn: number, locale: 'bg' | 'en'): string {
  const eur = convertCurrency(amountBgn, 'BGN', 'EUR');
  return formatPricePlain(eur, 'EUR', locale);
}

export default function EarningsTab({ shopId, shopName }: EarningsTabProps) {
  const { t, locale } = useI18n();
  const today = useMemo(() => getShopTodayYMD(SHOP_BUSINESS_TIMEZONE), []);
  const [preset, setPreset] = useState<EarningsPreset>('this_month');
  const [from, setFrom] = useState(() => getPresetEarningsRange('this_month', today).from);
  const [to, setTo] = useState(() => getPresetEarningsRange('this_month', today).to);
  const [data, setData] = useState<EarningsApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = useCallback(
    (next: Exclude<EarningsPreset, 'custom'>) => {
      const range = getPresetEarningsRange(next, getShopTodayYMD(SHOP_BUSINESS_TIMEZONE));
      setPreset(next);
      setFrom(range.from);
      setTo(range.to);
    },
    []
  );

  const formatEur = useCallback(
    (amountBgn: number) => formatEurOnly(amountBgn, locale),
    [locale]
  );

  const fetchEarnings = useCallback(async () => {
    const validation = validateEarningsRange(from, to);
    if (!validation.ok) {
      setError(t('dashboard.owner.earningsInvalidRange'));
      setData(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const url = `/api/owner/earnings?shopId=${encodeURIComponent(shopId)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        setError(t('dashboard.owner.earningsLoadFailed'));
        setData(null);
        return;
      }
      const json = (await res.json()) as EarningsApiResponse;
      setData(json);
    } catch {
      setError(t('dashboard.owner.earningsLoadFailed'));
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [from, to, shopId, t]);

  useEffect(() => {
    void fetchEarnings();
  }, [fetchEarnings]);

  const periodLabel = `${formatShopCalendarDateLabel(from, locale)} – ${formatShopCalendarDateLabel(to, locale)}`;

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-6">
        <h2 className="text-xl font-bold">
          {t('dashboard.owner.earningsTitle')}
          {shopName ? ` — ${shopName}` : ''}
        </h2>
        <p className="text-sm text-gray-500 mt-1">{t('dashboard.owner.earningsSubtitle')}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              ['this_month', 'earningsPresetMonth'],
              ['last_7', 'earningsPreset7'],
              ['last_14', 'earningsPreset14'],
              ['custom', 'earningsPresetCustom'],
            ] as const
          ).map(([id, labelKey]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (id === 'custom') {
                  setPreset('custom');
                } else {
                  applyPreset(id);
                }
              }}
              className={`px-3 py-2 min-h-[40px] rounded-lg text-sm font-semibold border transition-colors touch-manipulation ${
                preset === id
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
              }`}
            >
              {t(`dashboard.owner.${labelKey}`)}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="mt-4 flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {t('dashboard.owner.earningsFrom')}
              </label>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-gray-500 mb-1">
                {t('dashboard.owner.earningsTo')}
              </label>
              <input
                type="date"
                value={to}
                min={from}
                max={today}
                onChange={(e) => setTo(e.target.value)}
                className="w-full p-2.5 border border-gray-200 rounded-lg text-sm"
              />
            </div>
          </div>
        )}

        <p className="text-xs text-gray-400 mt-3">{periodLabel}</p>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16 text-gray-500 gap-2">
          <Loader2 className="w-5 h-5 animate-spin" />
          {t('dashboard.owner.earningsLoading')}
        </div>
      )}

      {!loading && error && (
        <div className="bg-red-50 text-red-800 border border-red-100 rounded-xl p-4 text-sm">
          {error}
        </div>
      )}

      {!loading && !error && data && (
        <>
          {data.multiServiceWarningCount > 0 && (
            <div className="bg-amber-50 text-amber-900 border border-amber-100 rounded-xl p-4 text-sm">
              {t('dashboard.owner.earningsMultiServiceWarning').replace(
                '{count}',
                String(data.multiServiceWarningCount)
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <Banknote className="w-5 h-5 text-emerald-600" />
                <span className="text-sm text-gray-500">{t('dashboard.owner.earningsTotal')}</span>
              </div>
              <p className="text-3xl font-bold tabular-nums">{formatEur(data.totalAmountBgn)}</p>
            </div>
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center gap-3 mb-2">
                <Calendar className="w-5 h-5 text-gray-400" />
                <span className="text-sm text-gray-500">{t('dashboard.owner.earningsCount')}</span>
              </div>
              <p className="text-3xl font-bold tabular-nums">{data.appointmentCount}</p>
            </div>
          </div>

          {data.byBarber.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-gray-500" />
                <h3 className="font-bold text-sm">{t('dashboard.owner.earningsByBarber')}</h3>
              </div>
              <div className="divide-y divide-gray-100">
                {data.byBarber.map((row) => (
                  <div
                    key={row.barberId}
                    className="flex items-center justify-between px-4 py-3 text-sm"
                  >
                    <div>
                      <span className="font-medium">{row.barberName}</span>
                      <span className="text-gray-400 ml-2">
                        {row.count} {t('dashboard.owner.earningsAppointmentsShort')}
                      </span>
                    </div>
                    <span className="font-semibold tabular-nums">{formatEur(row.totalAmountBgn)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.appointments.length > 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h3 className="font-bold text-sm">{t('dashboard.owner.earningsDetails')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[640px]">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="text-left px-4 py-3">{t('dashboard.owner.date')}</th>
                      <th className="text-left px-4 py-3">{t('dashboard.barber.customerName')}</th>
                      <th className="text-left px-4 py-3">{t('appointments.barber')}</th>
                      <th className="text-left px-4 py-3">{t('appointments.services')}</th>
                      <th className="text-left px-4 py-3">{t('appointments.status')}</th>
                      <th className="text-right px-4 py-3">{t('services.price')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.appointments.map((apt) => (
                      <tr key={apt.id}>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="block">{formatShopCalendarDateLabel(apt.date, locale)}</span>
                          <span className="text-xs text-gray-500">
                            {formatAppointmentTimeInShopTz(apt.startTime)}
                          </span>
                        </td>
                        <td className="px-4 py-3">{apt.customerName}</td>
                        <td className="px-4 py-3">{apt.barberName}</td>
                        <td className="px-4 py-3">{apt.serviceName}</td>
                        <td className="px-4 py-3">{getStatusBadge(apt.status as import('@/lib/types').AppointmentStatus)}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {formatEur(apt.amountBgn)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200 text-gray-500">
              {t('dashboard.owner.earningsEmpty')}
            </div>
          )}
        </>
      )}
    </div>
  );
}