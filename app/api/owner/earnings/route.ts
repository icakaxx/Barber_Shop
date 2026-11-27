import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { requireAuthContext, requireRoles } from '@/lib/auth/getAuthContext';
import { assertShopOwnerOrSuperAdmin } from '@/lib/auth/scope';
import { OWNER_OR_ADMIN } from '@/lib/auth/types';
import { notConfiguredJson, serverErrorJson } from '@/lib/api/jsonErrors';
import { parseServicesFromNotes } from '@/lib/email/parseAppointmentServices';
import {
  formatDateYYYYMMDDInTimeZone,
  getShopLocalDayQueryBounds,
  SHOP_BUSINESS_TIMEZONE,
} from '@/lib/utils/shopHours';
import { validateEarningsRange } from '@/lib/utils/earningsDateRange';

export async function GET(request: NextRequest) {
  const auth = await requireAuthContext();
  if (auth instanceof NextResponse) return auth;

  const roleGate = requireRoles(auth, OWNER_OR_ADMIN);
  if (roleGate instanceof NextResponse) return roleGate;

  const admin = getSupabaseAdmin();
  if (!admin) return notConfiguredJson();

  const shopId = new URL(request.url).searchParams.get('shopId');
  const from = new URL(request.url).searchParams.get('from');
  const to = new URL(request.url).searchParams.get('to');

  if (!shopId || !from || !to) {
    return NextResponse.json(
      { error: 'shopId, from, and to are required (YYYY-MM-DD)' },
      { status: 400 }
    );
  }

  const rangeCheck = validateEarningsRange(from, to);
  if (!rangeCheck.ok) {
    return NextResponse.json({ error: 'Invalid date range', code: rangeCheck.code }, { status: 400 });
  }

  const shopAccess = await assertShopOwnerOrSuperAdmin(admin, auth, shopId);
  if (shopAccess instanceof NextResponse) return shopAccess;

  const { startIso } = getShopLocalDayQueryBounds(from);
  const { endExclusiveIso } = getShopLocalDayQueryBounds(to);
  const nowIso = new Date().toISOString();

  try {
    const { data, error } = await admin
      .from('appointments')
      .select(`
        id,
        barber_id,
        start_time,
        end_time,
        status,
        customer_name,
        notes,
        barbers:barber_id (
          id,
          display_name,
          profiles:profile_id (
            full_name
          )
        ),
        services:service_id (
          id,
          name,
          price_bgn
        )
      `)
      .eq('shop_id', shopId)
      .gte('start_time', startIso)
      .lt('start_time', endExclusiveIso)
      .neq('status', 'CANCELLED')
      .lte('end_time', nowIso)
      .order('start_time', { ascending: true });

    if (error) {
      console.error('Error fetching earnings:', error.code);
      return serverErrorJson();
    }

    type EarningsRow = {
      id: string;
      barber_id: string;
      start_time: string;
      end_time: string;
      status: string;
      customer_name: string;
      notes: string | null;
      services: { name: string; price_bgn: number } | null;
      barbers: {
        display_name: string | null;
        profiles: { full_name: string | null } | null;
      } | null;
    };

    const rows = (data ?? []) as unknown as EarningsRow[];

    let totalAmountBgn = 0;
    let multiServiceWarningCount = 0;

    const byBarberMap = new Map<
      string,
      { barberId: string; barberName: string; totalAmountBgn: number; count: number }
    >();
    const byDayMap = new Map<string, { date: string; totalAmountBgn: number; count: number }>();

    const appointments = rows.map((apt) => {
      const priceBgn = Number(apt.services?.price_bgn) || 0;
      const primaryName = apt.services?.name || 'Unknown Service';
      const serviceNames = parseServicesFromNotes(apt.notes, primaryName);
      if (serviceNames.length > 1) multiServiceWarningCount += 1;

      const barberName =
        apt.barbers?.display_name ||
        apt.barbers?.profiles?.full_name ||
        'Unknown';
      const barberId = apt.barber_id;
      const dayKey = formatDateYYYYMMDDInTimeZone(
        new Date(apt.start_time as string),
        SHOP_BUSINESS_TIMEZONE
      );

      totalAmountBgn += priceBgn;

      const barberAgg = byBarberMap.get(barberId) ?? {
        barberId,
        barberName,
        totalAmountBgn: 0,
        count: 0,
      };
      barberAgg.totalAmountBgn += priceBgn;
      barberAgg.count += 1;
      byBarberMap.set(barberId, barberAgg);

      const dayAgg = byDayMap.get(dayKey) ?? {
        date: dayKey,
        totalAmountBgn: 0,
        count: 0,
      };
      dayAgg.totalAmountBgn += priceBgn;
      dayAgg.count += 1;
      byDayMap.set(dayKey, dayAgg);

      return {
        id: apt.id,
        startTime: apt.start_time,
        endTime: apt.end_time,
        status: apt.status,
        customerName: apt.customer_name,
        barberId,
        barberName,
        serviceName: primaryName,
        serviceNames,
        amountBgn: priceBgn,
        date: dayKey,
      };
    });

    const byBarber = Array.from(byBarberMap.values()).sort(
      (a, b) => b.totalAmountBgn - a.totalAmountBgn
    );
    const byDay = Array.from(byDayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    return NextResponse.json({
      from,
      to,
      totalAmountBgn: Math.round(totalAmountBgn * 100) / 100,
      appointmentCount: appointments.length,
      multiServiceWarningCount,
      byBarber,
      byDay,
      appointments,
    });
  } catch (err) {
    console.error('Error in GET /api/owner/earnings:', err);
    return serverErrorJson();
  }
}