import React from 'react';
import {
  AddExternalCalendarInput,
  ExternalCalendar,
  ExternalCalendarEvent,
  UpdateExternalCalendarInput,
} from '../externalCalendar/externalCalendarTypes';
import { AddExternalCalendarModal } from './AddExternalCalendarModal';
import { ExternalEventPopup } from './ExternalEventPopup';

interface CalendarExternalOverlaysProps {
  isAddOpen: boolean;
  editingCalendar?: ExternalCalendar | null;
  onCloseAdd: () => void;
  onAddCalendar: (input: AddExternalCalendarInput) => Promise<unknown>;
  onUpdateCalendar?: (input: UpdateExternalCalendarInput) => Promise<unknown>;
  selectedEvent: ExternalCalendarEvent | null;
  onCloseEvent: () => void;
}

export const CalendarExternalOverlays: React.FC<CalendarExternalOverlaysProps> = ({
  isAddOpen,
  editingCalendar = null,
  onCloseAdd,
  onAddCalendar,
  onUpdateCalendar,
  selectedEvent,
  onCloseEvent,
}) => (
  <>
    <AddExternalCalendarModal
      isOpen={isAddOpen}
      editingCalendar={editingCalendar}
      onClose={onCloseAdd}
      onSave={onAddCalendar}
      onUpdate={onUpdateCalendar}
    />
    <ExternalEventPopup event={selectedEvent} onClose={onCloseEvent} />
  </>
);
