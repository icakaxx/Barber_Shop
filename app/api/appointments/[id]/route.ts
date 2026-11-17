import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { requireAuthContext, requireRoles } from '@/lib/auth/getAuthContext'
import { STAFF_ROLES } from '@/lib/auth/types'
import { assertAppointmentStaffAccess } from '@/lib/auth/scope'
import { notConfiguredJson, serverErrorJson } from '@/lib/api/jsonErrors'
import type { ProfileRole } from '@/lib/auth/types'
import { validateSlotAgainstShop } from '@/lib/utils/shopHours'

const SLOT_VALIDATION_MESSAGES: Record<string, string> = {
  CLOSED: 'Салонът е затворен в този ден',
  OUTSIDE_HOURS: 'Часът е извън работното време',
  LUNCH: 'Часът съвпада с обедната почивка',
  SPANS_MIDNIGHT: 'Невалиден времеви диапазон',
  BLOCKED: 'Салонът е в отпуска в тази дата',
  INVALID_SLOT_INTERVAL: 'Резервациите трябва да започват на кратен на 30 минути час',
}

// PUT /api/appointments/[id] — staff only; actor fields from session only
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuthContext()
  if (auth instanceof NextResponse) return auth

  const rg = requireRoles(auth, STAFF_ROLES)
  if (rg instanceof NextResponse) return rg

  const admin = getSupabaseAdmin()
  if (!admin) return notConfiguredJson()

  try {
    const { data: row, error: loadErr } = await admin
      .from('appointments')
      .select('id, barber_id, shop_id, start_time, end_time')
      .eq('id', params.id)
      .single()

    if (loadErr || !row) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const ok = await assertAppointmentStaffAccess(admin, auth, row)
    if (ok instanceof NextResponse) return ok

    const body = await request.json()
    const { status, startTime, endTime, notes, customerName, customerPhone, customerEmail } = body

    const updateData: Record<string, unknown> = {}

    if (status !== undefined) updateData.status = status
    if (startTime !== undefined) updateData.start_time = startTime
    if (endTime !== undefined) updateData.end_time = endTime
    if (notes !== undefined) updateData.notes = notes
    if (customerName !== undefined) updateData.customer_name = customerName
    if (customerPhone !== undefined) updateData.customer_phone = customerPhone
    if (customerEmail !== undefined) updateData.customer_email = customerEmail

    if (status === 'CANCELLED') {
      updateData.cancelled_at = new Date().toISOString()
      updateData.cancelled_by_user_id = auth.userId
      updateData.cancelled_by_role = auth.role as ProfileRole
      if (typeof body.cancelReason === 'string' && body.cancelReason.length > 0) {
        updateData.cancel_reason = body.cancelReason.slice(0, 2000)
      }
    }

    const existingStart = new Date(row.start_time as string)
    const existingEnd = new Date(row.end_time as string)
    const startChanged =
      startTime !== undefined && new Date(startTime).toISOString() !== existingStart.toISOString()
    const endChanged =
      endTime !== undefined && new Date(endTime).toISOString() !== existingEnd.toISOString()

    if (startChanged || endChanged) {
      const nextStart = startTime !== undefined ? new Date(startTime) : existingStart
      const nextEnd = endTime !== undefined ? new Date(endTime) : existingEnd
      if (Number.isNaN(nextStart.getTime()) || Number.isNaN(nextEnd.getTime())) {
        return NextResponse.json({ error: 'Невалиден начален или краен час' }, { status: 400 })
      }

      const { data: shopRow, error: shopErr } = await admin
        .from('shops')
        .select('id, working_hours, lunch_start, lunch_end, lunch_hours')
        .eq('id', row.shop_id)
        .single()

      if (shopErr || !shopRow) {
        return NextResponse.json({ error: 'Shop not found' }, { status: 404 })
      }

      const { data: blockedRows } = await admin
        .from('shop_blocked_dates')
        .select('start_date, end_date')
        .eq('shop_id', row.shop_id)

      const blockedRanges = (blockedRows ?? []).map((r) => ({
        startDate: r.start_date as string,
        endDate: r.end_date as string,
      }))

      const slotCheck = validateSlotAgainstShop(
        shopRow.working_hours,
        shopRow.lunch_start ?? undefined,
        shopRow.lunch_end ?? undefined,
        nextStart,
        nextEnd,
        undefined,
        blockedRanges,
        shopRow.lunch_hours ?? undefined
      )

      if (!slotCheck.ok) {
        return NextResponse.json(
          {
            error: SLOT_VALIDATION_MESSAGES[slotCheck.code] ?? 'Невалиден час за резервация',
            code: slotCheck.code,
          },
          { status: 400 }
        )
      }
    }

    const { data, error } = await admin
      .from('appointments')
      .update(updateData)
      .eq('id', params.id)
      .select(`
        *,
        services:service_id (
          id,
          name,
          duration_min,
          price_bgn
        ),
        barbers:barber_id (
          id,
          display_name
        ),
        shops:shop_id (
          id,
          name
        )
      `)
      .single()

    if (error) {
      console.error('Error updating appointment:', error.code)
      return serverErrorJson()
    }

    const appointment = {
      id: data.id,
      barberId: data.barber_id,
      barberName: data.barbers?.display_name || 'Unknown',
      serviceId: data.service_id,
      serviceName: data.services?.name || 'Unknown Service',
      shopId: data.shop_id,
      shopName: data.shops?.name || 'Unknown Shop',
      customerUserId: data.customer_user_id,
      customerName: data.customer_name,
      customerPhone: data.customer_phone,
      customerEmail: data.customer_email,
      startTime: data.start_time,
      endTime: data.end_time,
      status: data.status,
      notes: data.notes,
      cancelledByUserId: data.cancelled_by_user_id,
      cancelledByRole: data.cancelled_by_role,
      cancelReason: data.cancel_reason,
      cancelledAt: data.cancelled_at,
      createdAt: data.created_at,
      updatedAt: data.updated_at
    }

    return NextResponse.json(appointment)
  } catch (error) {
    console.error('Error in PUT /api/appointments/[id]:', error)
    return serverErrorJson()
  }
}

// DELETE /api/appointments/[id] — cancel; staff only; actor from session
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuthContext()
  if (auth instanceof NextResponse) return auth

  const rg = requireRoles(auth, STAFF_ROLES)
  if (rg instanceof NextResponse) return rg

  const admin = getSupabaseAdmin()
  if (!admin) return notConfiguredJson()

  try {
    const { searchParams } = new URL(request.url)
    const cancelReason = searchParams.get('cancelReason')

    const { data: row, error: loadErr } = await admin
      .from('appointments')
      .select('id, barber_id, shop_id')
      .eq('id', params.id)
      .single()

    if (loadErr || !row) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const ok = await assertAppointmentStaffAccess(admin, auth, row)
    if (ok instanceof NextResponse) return ok

    const { error } = await admin
      .from('appointments')
      .update({
        status: 'CANCELLED',
        cancelled_at: new Date().toISOString(),
        cancelled_by_user_id: auth.userId,
        cancelled_by_role: auth.role,
        cancel_reason: cancelReason?.slice(0, 2000) || null
      })
      .eq('id', params.id)

    if (error) {
      console.error('Error cancelling appointment:', error.code)
      return serverErrorJson()
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error in DELETE /api/appointments/[id]:', error)
    return serverErrorJson()
  }
}
