import React from 'react';
import { AddExternalCalendarInput, ExternalCalendarEvent } from '../externalCalendar/externalCalendarTypes';
import { AddExternalCalendarModal } from './AddExternalCalendarModal';
import { ExternalEventPopup } from './ExternalEventPopup';

interface CalendarExternalOverlaysProps {
  isAddOpen: boolean;
  onCloseAdd: () => void;
  onAddCalendar: (input: AddExternalCalendarInput) => Promise<unknown>;
  selectedEvent: ExternalCalendarEvent | null;
  onCloseEvent: () => void;
}

export const CalendarExternalOverlays: React.FC<CalendarExternalOverlaysProps> = ({
  isAddOpen,
  onCloseAdd,
  onAddCalendar,
  selectedEvent,
  onCloseEvent,
}) => (
  <>
    <AddExternalCalendarModal isOpen={isAddOpen} onClose={onCloseAdd} onSave={onAddCalendar} />
    <ExternalEventPopup event={selectedEvent} onClose={onCloseEvent} />
  </>
);
