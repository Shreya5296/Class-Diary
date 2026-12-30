import React, { useState, useMemo } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useOptionalAppData } from '../../context/AppDataContext';
import { getSavedTimezone } from '../../lib/userPreferences';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getMondayForDateStr, getWeekDates, generateCalendarEvents } from '../dashboard/calendarEventGenerator';
import { CalendarViewMode } from './calendarTypes';
import { shiftDateStr, shiftMonthStr, formatMonthTitle, formatDayTitle, formatWeekHeading, getMonthGridDates } from './calendarDateUtils';
import { buildDayColumns } from './calendarGridBuilder';
import { CalendarViewContent } from './CalendarViewContent';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import { CalendarControlsBar } from './CalendarControlsBar';
import { ScheduleExtraClassModal } from './ScheduleExtraClassModal';
import { PageHeader } from '../../layout/PageHeader';
import { CalendarSkeleton } from '../../components/feedback/Skeleton';
import { ErrorState } from '../../components/feedback/ErrorState';
import { useCalendarExternalView } from './useCalendarExternalView';
import { ExternalCalendarPanel } from './ExternalCalendarPanel';
import { CalendarExternalOverlays } from './CalendarExternalOverlays';
import { useCalendarData } from './useCalendarData';
import viewStyles from './calendarViews.module.css';

export const CalendarPage: React.FC = () => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const activeTz = getSavedTimezone() || 'Asia/Kolkata';

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [mondayStr, setMondayStr] = useState<string>(() => getMondayForDateStr(toInputDateFormat(new Date(), activeTz)));
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => toInputDateFormat(new Date(), activeTz));
  const [yearMonthStr, setYearMonthStr] = useState<string>(() => toInputDateFormat(new Date(), activeTz).slice(0, 7));
  const [isExtraModalOpen, setIsExtraModalOpen] = useState(false);

  const { classes, schedules, students, packages, loading, error, loadCalendarData } = useCalendarData(token, appData);

  const weekDates = useMemo(() => getWeekDates(mondayStr), [mondayStr]);
  const sundayStr = weekDates[6];
  const dayColumns = useMemo(
    () => buildDayColumns({ datedSessions: classes, recurringSchedules: schedules, students, weekDates, activeTz, packages }),
    [classes, schedules, students, weekDates, activeTz, packages]
  );
  const dayCol = useMemo(
    () => (viewMode === 'day' ? buildDayColumns({ datedSessions: classes, recurringSchedules: schedules, students, weekDates: [selectedDateStr], activeTz, packages })[0] : null),
    [viewMode, classes, schedules, students, selectedDateStr, activeTz, packages]
  );
  const monthGridDates = useMemo(
    () => (viewMode === 'month' ? getMonthGridDates(parseInt(yearMonthStr.slice(0, 4), 10), parseInt(yearMonthStr.slice(5, 7), 10)) : []),
    [viewMode, yearMonthStr]
  );

  const ext = useCalendarExternalView({
    viewMode, selectedDateStr, weekStartStr: weekDates[0], weekEndStr: sundayStr,
    yearMonthStr, monthGridDates, dayColumns, dayCol, token,
  });

  const monthSessions = useMemo(
    () => (viewMode === 'month' ? generateCalendarEvents({ datedSessions: classes, recurringSchedules: schedules, students, weekDates: monthGridDates, activeTz, packages }) : []),
    [viewMode, classes, schedules, students, monthGridDates, activeTz, packages]
  );

  const syncFromDate = (dateStr: string) => {
    setSelectedDateStr(dateStr);
    setMondayStr(getMondayForDateStr(dateStr));
    setYearMonthStr(dateStr.slice(0, 7));
  };
  const handleChangeViewMode = (nextMode: CalendarViewMode) => {
    if (nextMode === 'week') setMondayStr(getMondayForDateStr(selectedDateStr));
    else if (nextMode === 'month') setYearMonthStr(selectedDateStr.slice(0, 7));
    setViewMode(nextMode);
  };
  const shiftSelectedMonth = (ym: string, delta: number) => {
    const nextYm = shiftMonthStr(ym, delta);
    const [ny, nm] = nextYm.split('-').map(Number);
    const maxDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    const curDay = parseInt(selectedDateStr.slice(8, 10), 10) || 1;
    const nextDate = `${nextYm}-${String(Math.min(curDay, maxDay)).padStart(2, '0')}`;
    syncFromDate(nextDate);
  };
  const handlePrev = () => {
    if (viewMode === 'day') syncFromDate(shiftDateStr(selectedDateStr, -1));
    else if (viewMode === 'week') syncFromDate(shiftDateStr(selectedDateStr, -7));
    else shiftSelectedMonth(yearMonthStr, -1);
  };
  const handleNext = () => {
    if (viewMode === 'day') syncFromDate(shiftDateStr(selectedDateStr, 1));
    else if (viewMode === 'week') syncFromDate(shiftDateStr(selectedDateStr, 7));
    else shiftSelectedMonth(yearMonthStr, 1);
  };
  const handleToday = () => { syncFromDate(toInputDateFormat(new Date(), activeTz)); };

  const titleText = viewMode === 'day' ? formatDayTitle(selectedDateStr, activeTz) : viewMode === 'month' ? formatMonthTitle(yearMonthStr) : formatWeekHeading(mondayStr, sundayStr);
  usePageTitle(titleText);

  return (
    <div className={`${viewStyles.page} ${doodleStyles.pageHost}`}>
      <PageDoodles />
      <div className={doodleStyles.foreground}>
        <div className={viewStyles.headerWrap}>
          <PageHeader title={titleText} />
        </div>
        <CalendarControlsBar
          viewMode={viewMode} onChangeViewMode={handleChangeViewMode} showTitle={false}
          onPrev={handlePrev} onNext={handleNext} onToday={handleToday}
          onScheduleExtraClass={() => setIsExtraModalOpen(true)}
          onLinkExternalCalendar={ext.openAdd}
          hasExternalCalendars={ext.calendars.length > 0}
        />
        <ExternalCalendarPanel calendars={ext.calendars} stale={ext.stale} syncError={ext.syncError || ext.loadError} syncing={ext.syncing || ext.loading} hasLoaded={ext.hasLoaded} lastSyncedAt={ext.lastSyncedAt}
          onSyncNow={ext.syncNow}
          onToggleEnabled={(id, en) => ext.updateCalendar({ calendar_id: id, enabled: en }).then(() => undefined)}
          onEdit={ext.openEdit} onRemove={(id) => ext.removeCalendar(id).then(() => undefined)} />
        {loading && classes.length === 0 && schedules.length === 0 && <CalendarSkeleton />}
        {error && !loading && classes.length === 0 && <ErrorState message={error} onRetry={() => loadCalendarData(true)} />}
        {(!loading || classes.length > 0 || schedules.length > 0) && (
          <CalendarViewContent
            viewMode={viewMode} selectedDateStr={selectedDateStr} yearMonthStr={yearMonthStr}
            monthSessions={monthSessions} students={students} activeTz={activeTz}
            dayEvents={ext.mergedDayEvents} weekColumns={ext.mergedWeekColumns}
            externalEvents={ext.events} onSelectExternalEvent={ext.selectEvent}
            onSelectDate={(d) => { syncFromDate(d); setViewMode('day'); }}
          />
        )}
        <ScheduleExtraClassModal
          isOpen={isExtraModalOpen} onClose={() => setIsExtraModalOpen(false)} onScheduled={() => loadCalendarData(true)}
          students={students} packages={packages} classes={classes} initialDate={selectedDateStr} token={token} activeTz={activeTz}
        />
        <CalendarExternalOverlays
          isAddOpen={ext.isAddOpen} editingCalendar={ext.editingCalendar} onCloseAdd={ext.closeAdd} onAddCalendar={ext.addCalendar}
          onUpdateCalendar={ext.updateCalendar} selectedEvent={ext.selectedEvent} onCloseEvent={ext.closeEvent}
        />
      </div>
    </div>
  );
};
