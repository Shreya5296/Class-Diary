import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { usePageTitle } from '../../hooks/usePageTitle';
import { useOptionalAppData } from '../../context/AppDataContext';
import { fetchClasses } from '../classes/classApi';
import { fetchSchedules, WeeklyScheduleEntry } from '../classes/scheduleApi';
import { fetchStudents } from '../students/studentApi';
import { fetchPackages } from '../packages/packageApi';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { getSavedTimezone } from '../../lib/userPreferences';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getMondayForDateStr, shiftMondayStr, getWeekDates, generateCalendarEvents } from '../dashboard/calendarEventGenerator';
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
import viewStyles from './calendarViews.module.css';

export const CalendarPage: React.FC = () => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const cachedDash = appData?.dashboardData;
  const activeTz = getSavedTimezone() || 'Asia/Kolkata';

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [mondayStr, setMondayStr] = useState<string>(() => getMondayForDateStr(toInputDateFormat(new Date(), activeTz)));
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => toInputDateFormat(new Date(), activeTz));
  const [yearMonthStr, setYearMonthStr] = useState<string>(() => toInputDateFormat(new Date(), activeTz).slice(0, 7));

  const [classes, setClasses] = useState<ClassSession[]>(() => cachedDash?.classes || []);
  const [schedules, setSchedules] = useState<WeeklyScheduleEntry[]>(() => cachedDash?.schedules || []);
  const [students, setStudents] = useState<Student[]>(() => cachedDash?.students || []);
  const [packages, setPackages] = useState<Package[]>(() => cachedDash?.packages || []);
  const [loading, setLoading] = useState(() => !cachedDash?.classes?.length);
  const [error, setError] = useState<string | null>(null);
  const [isExtraModalOpen, setIsExtraModalOpen] = useState(false);

  const loadCalendarData = useCallback(async () => {
    if (!classes.length) setLoading(true);
    setError(null);
    try {
      const [cls, scheds, stuList, pkgs] = await Promise.all([
        fetchClasses(undefined, token).catch(() => []), fetchSchedules(undefined, token).catch(() => []),
        fetchStudents({}, token).catch(() => []), fetchPackages(undefined, token).catch(() => []),
      ]);
      setClasses(cls); setSchedules(scheds); setStudents(stuList); setPackages(pkgs);
      if (appData?.updateDashboardCache) appData.updateDashboardCache((prev) => prev ? { ...prev, classes: cls, schedules: scheds, students: stuList, packages: pkgs } : prev);
    } catch (err: unknown) { setError((err as Error).message || 'Failed to load calendar data'); } finally { setLoading(false); }
  }, [token, classes.length, appData]);

  useEffect(() => { loadCalendarData(); }, [token]);

  const weekDates = useMemo(() => getWeekDates(mondayStr), [mondayStr]);
  const sundayStr = weekDates[6];

  const dayColumns = useMemo(() => {
    return buildDayColumns({ datedSessions: classes, recurringSchedules: schedules, students, weekDates, activeTz, packages });
  }, [classes, schedules, students, weekDates, activeTz, packages]);

  const dayCol = useMemo(() => {
    if (viewMode !== 'day') return null;
    return buildDayColumns({ datedSessions: classes, recurringSchedules: schedules, students, weekDates: [selectedDateStr], activeTz, packages })[0];
  }, [viewMode, classes, schedules, students, selectedDateStr, activeTz, packages]);

  const monthGridDates = useMemo(() => {
    if (viewMode !== 'month') return [];
    return getMonthGridDates(parseInt(yearMonthStr.slice(0, 4), 10), parseInt(yearMonthStr.slice(5, 7), 10));
  }, [viewMode, yearMonthStr]);

  const ext = useCalendarExternalView({
    viewMode, selectedDateStr, weekStartStr: weekDates[0], weekEndStr: sundayStr,
    yearMonthStr, monthGridDates, dayColumns, dayCol, token,
  });

  const monthSessions = useMemo(() => {
    if (viewMode !== 'month') return [];
    return generateCalendarEvents({ datedSessions: classes, recurringSchedules: schedules, students, weekDates: monthGridDates, activeTz, packages });
  }, [viewMode, classes, schedules, students, monthGridDates, activeTz, packages]);

  const handlePrev = () => {
    if (viewMode === 'day') setSelectedDateStr((d) => shiftDateStr(d, -1));
    else if (viewMode === 'week') setMondayStr((m) => shiftMondayStr(m, -7));
    else setYearMonthStr((ym) => shiftMonthStr(ym, -1));
  };
  const handleNext = () => {
    if (viewMode === 'day') setSelectedDateStr((d) => shiftDateStr(d, 1));
    else if (viewMode === 'week') setMondayStr((m) => shiftMondayStr(m, 7));
    else setYearMonthStr((ym) => shiftMonthStr(ym, 1));
  };
  const handleToday = () => {
    const today = toInputDateFormat(new Date(), activeTz);
    setSelectedDateStr(today); setMondayStr(getMondayForDateStr(today)); setYearMonthStr(today.slice(0, 7));
  };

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
          viewMode={viewMode} onChangeViewMode={setViewMode} showTitle={false}
          onPrev={handlePrev} onNext={handleNext} onToday={handleToday}
          onScheduleExtraClass={() => setIsExtraModalOpen(true)}
          onLinkExternalCalendar={ext.openAdd}
        />
        <ExternalCalendarPanel calendars={ext.calendars} stale={ext.stale} syncing={ext.syncing || ext.loading} hasLoaded={ext.hasLoaded} lastSyncedAt={ext.lastSyncedAt}
          onToggleEnabled={(id, en) => ext.updateCalendar({ calendar_id: id, enabled: en }).then(() => undefined)}
          onEdit={ext.openEdit} onRemove={(id) => ext.removeCalendar(id).then(() => undefined)} />
        {loading && classes.length === 0 && schedules.length === 0 && <CalendarSkeleton />}
        {error && !loading && classes.length === 0 && <ErrorState message={error} onRetry={loadCalendarData} />}
        {(!loading || classes.length > 0 || schedules.length > 0) && (
          <CalendarViewContent
            viewMode={viewMode} selectedDateStr={selectedDateStr} yearMonthStr={yearMonthStr}
            monthSessions={monthSessions} students={students} activeTz={activeTz}
            dayEvents={ext.mergedDayEvents} weekColumns={ext.mergedWeekColumns}
            externalEvents={ext.events} onSelectExternalEvent={ext.selectEvent}
            onSelectDate={(d) => { setSelectedDateStr(d); setViewMode('day'); }}
          />
        )}
        <ScheduleExtraClassModal
          isOpen={isExtraModalOpen} onClose={() => setIsExtraModalOpen(false)} onScheduled={loadCalendarData}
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
