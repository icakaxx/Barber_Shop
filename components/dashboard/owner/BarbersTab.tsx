'use client';

import { useState } from 'react';
import { Users, Calendar, Scissors, Phone, Edit2, Trash2, ArrowUp, ArrowDown, User, ChevronLeft, ChevronRight } from 'lucide-react';
import { getStatusBadge } from '@/lib/utils/statusBadge';
import BarberFormModal from '@/components/admin/BarberFormModal';
import { useI18n } from '@/contexts/I18nContext';
import type { AppointmentStatus } from '@/lib/types';
import type { Barber } from '@/lib/types';
import {
  addCalendarDays,
  formatAppointmentTimeInShopTz,
  formatShopCalendarDateLabel,
} from '@/lib/utils/shopHours';
import {
  isActiveAppointmentOutsideShopSchedule,
  type ShopScheduleContext,
} from '@/lib/utils/appointmentScheduleHighlight';
import LegacyWorkingHoursBadge from '@/components/shared/LegacyWorkingHoursBadge';

interface Appointment {
  id: string;
  barberId?: string;
  barberName?: string;
  serviceName: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  startTime: string;
  endTime: string;
  status: string;
  notes?: string;
  shopId?: string;
  shopName?: string;
}

interface BarbersTabProps {
  barbers: Barber[];
  appointments: Appointment[];
  barberAppointments: Appointment[];
  selectedBarberId: string | null;
  onBarberSelect: (barberId: string | null) => void;
  barberViewDate: string;
  onDateChange: (date: string) => void;
  sortBy: 'name' | 'appointments';
  onSortChange: (sortBy: 'name' | 'appointments') => void;
  onEditAppointment: (appointment: Appointment) => void;
  onDeleteAppointment: (appointmentId: string) => void;
  deletingId: string | null;
  onReloadAppointments: () => void;
  onBarberUpdate: (barberId: string, data: { displayName: string; bio?: string; photoUrl?: string; isActive?: boolean }) => Promise<void>;
  shopSchedule?: ShopScheduleContext;
}

export default function BarbersTab({
  barbers,
  appointments,
  barberAppointments,
  selectedBarberId,
  onBarberSelect,
  barberViewDate,
  onDateChange,
  sortBy,
  onSortChange,
  onEditAppointment,
  onDeleteAppointment,
  deletingId,
  onReloadAppointments,
  onBarberUpdate,
  shopSchedule,
}: BarbersTabProps) {
  const { t, locale } = useI18n();
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [editingBarber, setEditingBarber] = useState<Barber | null>(null);
  const [showBarberFormModal, setShowBarberFormModal] = useState(false);

  // Sort barbers
  const sortedBarbers = [...barbers].sort((a, b) => {
    if (sortBy === 'name') {
      const nameA = a.displayName.toLowerCase();
      const nameB = b.displayName.toLowerCase();
      return sortOrder === 'asc' 
        ? nameA.localeCompare(nameB)
        : nameB.localeCompare(nameA);
    } else {
      // Sort by appointment count
      const countA = appointments.filter(apt => apt.barberId === a.id).length;
      const countB = appointments.filter(apt => apt.barberId === b.id).length;
      return sortOrder === 'asc' ? countA - countB : countB - countA;
    }
  });

  const getBarberAppointmentCount = (barberId: string) => {
    return appointments.filter(apt => apt.barberId === barberId).length;
  };

  const formatTime = (timeString: string) => formatAppointmentTimeInShopTz(timeString);

  const formatTimeRange = (startTime: string, endTime: string) => {
    return `${formatTime(startTime)} - ${formatTime(endTime)}`;
  };

  const formatDisplayDate = (dateString: string) => formatShopCalendarDateLabel(dateString, locale, 'long');

  const shiftDateByDays = (dateString: string, days: number) => addCalendarDays(dateString, days);

  const parseServicesFromNotes = (notes: string | undefined): string[] => {
    if (!notes) return [];
    const match = notes.match(/Additional services:\s*(.+?)(?:\n|$)/i);
    if (match && match[1]) {
      return match[1].split(',').map(s => s.trim()).filter(s => s.length > 0);
    }
    return [];
  };

  const getAllServices = (app: Appointment): string[] => {
    const services = [app.serviceName];
    const additionalServices = parseServicesFromNotes(app.notes);
    return [...services, ...additionalServices];
  };

  const handleSort = (newSortBy: 'name' | 'appointments') => {
    if (sortBy === newSortBy) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(newSortBy);
      setSortOrder('asc');
    }
  };

  const selectedBarber = barbers.find(b => b.id === selectedBarberId);

  const handleSaveBarber = async (barberData: {
    displayName: string;
    bio?: string;
    photoUrl?: string;
    isActive?: boolean;
  }) => {
    if (!editingBarber) return;
    try {
      await onBarberUpdate(editingBarber.id, barberData);
      setShowBarberFormModal(false);
      setEditingBarber(null);
    } catch (error) {
      alert(error instanceof Error ? error.message : t('dashboard.owner.settingsSaveFailed'));
    }
  };

  return (
    <div className="space-y-6">
      {!selectedBarberId ? (
        <>
          {/* Barbers List View */}
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold">{t('dashboard.owner.barbersTitle')}</h2>
              <p className="text-sm text-gray-500 mt-1">{t('dashboard.owner.barbersSubtitle')}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">{t('dashboard.owner.sortBy')}</span>
              <button
                onClick={() => handleSort('name')}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-all flex items-center gap-2 ${
                  sortBy === 'name'
                    ? 'border-black bg-black text-white'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                {t('dashboard.owner.sortName')}
                {sortBy === 'name' && (sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
              </button>
              <button
                onClick={() => handleSort('appointments')}
                className={`px-3 py-1.5 text-sm font-medium rounded-lg border transition-all flex items-center gap-2 ${
                  sortBy === 'appointments'
                    ? 'border-black bg-black text-white'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                {t('dashboard.owner.sortAppointments')}
                {sortBy === 'appointments' && (sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase">{t('admin.barber')}</th>
                    <th className="px-6 py-4 text-left text-xs font-bold text-gray-500 uppercase">{t('admin.shop')}</th>
                    <th className="px-6 py-4 text-center text-xs font-bold text-gray-500 uppercase">{t('dashboard.owner.sortAppointments')}</th>
                    <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase">{t('admin.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {sortedBarbers.map((barber) => {
                    const appointmentCount = getBarberAppointmentCount(barber.id);
                    return (
                      <tr
                        key={barber.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => onBarberSelect(barber.id)}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0">
                              {barber.photoUrl ? (
                                <img src={barber.photoUrl} alt={barber.displayName} className="w-full h-full object-cover" />
                              ) : (
                                <Users className="w-5 h-5 text-gray-400" />
                              )}
                            </div>
                            <div>
                              <p className="font-bold">{barber.displayName}</p>
                              {barber.bio && (
                                <p className="text-sm text-gray-500">{barber.bio.substring(0, 50)}...</p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-gray-700">{barber.shop?.name || t('dashboard.owner.unknownShop')}</p>
                          {barber.shop?.city && (
                            <p className="text-xs text-gray-500">{barber.shop.city}</p>
                          )}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className="inline-flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-700 rounded-full font-bold text-sm">
                            {appointmentCount}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingBarber(barber);
                                setShowBarberFormModal(true);
                              }}
                              className="px-4 py-2 text-sm font-bold border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
                            >
                              <Edit2 className="w-4 h-4" /> {t('common.edit')}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onBarberSelect(barber.id);
                              }}
                              className="px-4 py-2 text-sm font-bold text-black hover:bg-gray-100 rounded-lg transition-colors"
                            >
                              {t('dashboard.owner.viewSchedule')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Barber Detail View with Appointments */}
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => onBarberSelect(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowUp className="w-5 h-5 rotate-[-90deg]" />
              </button>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0">
                  {selectedBarber?.photoUrl ? (
                    <img src={selectedBarber.photoUrl} alt={selectedBarber.displayName} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-7 h-7 text-gray-400" />
                  )}
                </div>
                <div>
                  <h2 className="text-2xl font-bold">{selectedBarber?.displayName}</h2>
                  <p className="text-sm text-gray-500">{selectedBarber?.shop?.name}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (selectedBarber) {
                    setEditingBarber(selectedBarber);
                    setShowBarberFormModal(true);
                  }
                }}
                className="px-4 py-2 text-sm font-bold border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2"
              >
                <Edit2 className="w-4 h-4" /> {t('common.edit')} {t('dashboard.owner.barberProfile')}
              </button>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto sm:max-w-[380px]">
              <button
                type="button"
                onClick={() => onDateChange(shiftDateByDays(barberViewDate, -1))}
                aria-label={t('dashboard.owner.previousDay')}
                className="h-[40px] w-[40px] shrink-0 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                value={barberViewDate}
                onChange={(e) => onDateChange(e.target.value)}
                className="min-w-0 flex-1 sm:w-auto px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-black focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onDateChange(shiftDateByDays(barberViewDate, 1))}
                aria-label={t('dashboard.owner.nextDay')}
                className="h-[40px] w-[40px] shrink-0 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-xl font-bold">{t('dashboard.owner.appointments')}</h3>
              <p className="text-sm text-gray-500 mt-1">
                {formatDisplayDate(barberViewDate)}
              </p>
            </div>

            <div className="p-6">
              {barberAppointments.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Calendar className="w-8 h-8 text-gray-400" />
                  </div>
                  <h3 className="font-bold text-lg mb-2">{t('appointments.noAppointments')}</h3>
                  <p className="text-gray-500">
                    {t('dashboard.owner.noAppointmentsForBarberOnDate')} {selectedBarber?.displayName}.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4">
                  {barberAppointments.map((app) => {
                    const outsideSchedule = isActiveAppointmentOutsideShopSchedule(app, shopSchedule);
                    return (
                    <div
                      key={app.id}
                      className={`p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                        outsideSchedule
                          ? 'bg-yellow-50 border-yellow-300 ring-1 ring-yellow-200/80'
                          : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <div className="flex items-start gap-4 flex-1">
                        <div className={`p-3 rounded-lg text-center min-w-[120px] ${outsideSchedule ? 'bg-yellow-100/80' : 'bg-white'}`}>
                          <p className="text-xs font-bold text-gray-500 uppercase">{t('appointments.time')}</p>
                          <p className="font-bold text-sm">{formatTimeRange(app.startTime, app.endTime)}</p>
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <h3 className="font-bold text-lg">{app.customerName}</h3>
                             {getStatusBadge(app.status as AppointmentStatus)}
                            {outsideSchedule && <LegacyWorkingHoursBadge />}
                          </div>
                          <div className="text-sm text-gray-600 flex items-start gap-1 mb-1">
                            <Scissors className="w-3 h-3 mt-0.5 flex-shrink-0" />
                            <div>
                              {getAllServices(app).map((service, index) => (
                                <span key={index}>
                                  {service}
                                  {index < getAllServices(app).length - 1 && ', '}
                                </span>
                              ))}
                            </div>
                          </div>
                          <p className="text-sm text-gray-400 flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {app.customerPhone}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => onEditAppointment(app)}
                          className="px-4 py-2 border border-gray-200 text-sm font-bold rounded-lg hover:bg-gray-50 transition-all flex items-center gap-2"
                        >
                          <Edit2 className="w-4 h-4" /> {t('common.edit')}
                        </button>
                        <button
                          onClick={() => onDeleteAppointment(app.id)}
                          disabled={deletingId === app.id}
                          className="px-4 py-2 border border-red-200 text-red-600 text-sm font-bold rounded-lg hover:bg-red-50 transition-all flex items-center gap-2 disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" /> {deletingId === app.id ? t('common.loading') : t('common.delete')}
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {showBarberFormModal && editingBarber && (
        <BarberFormModal
          barber={editingBarber}
          onSave={handleSaveBarber}
          onClose={() => {
            setShowBarberFormModal(false);
            setEditingBarber(null);
          }}
          allowUpload={true}
        />
      )}
    </div>
  );
}
