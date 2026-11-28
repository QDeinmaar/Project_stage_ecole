import FullCalendar from "@fullcalendar/react";
import type { DateSelectArg, EventClickArg, EventDropArg } from "@fullcalendar/core";
import frLocale from "@fullcalendar/core/locales/fr";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import timeGridPlugin from "@fullcalendar/timegrid";
import { Paper } from "@mantine/core";

import type { Defense } from "../api/types";

const ROOM_COLORS = ["#1c7ed6", "#e8590c", "#2f9e44", "#9c36b5", "#c2255c", "#0c8599", "#f08c00"];

interface Props {
  defenses: Defense[];
  initialDate?: string;
  validRange?: { start: string; end: string };
  editable?: boolean;
  onSelect?: (start: Date, end: Date) => void;
  onEventClick?: (d: Defense) => void;
  onEventDrop?: (d: Defense, start: Date, end: Date, revert: () => void) => void;
}

export function DefenseCalendar({ defenses, initialDate, validRange, editable, onSelect, onEventClick, onEventDrop }: Props) {
  const roomIds = [...new Set(defenses.map((d) => d.room_id))].sort((a, b) => a - b);
  const events = defenses.map((d) => ({
    id: String(d.id),
    title: `${d.room_name} · ${d.student_name}`,
    start: d.starts_at,
    end: d.ends_at,
    backgroundColor: d.status === "DONE" ? "#868e96" : ROOM_COLORS[roomIds.indexOf(d.room_id) % ROOM_COLORS.length],
    borderColor: "transparent",
    editable: editable && d.status === "PLANNED",
    extendedProps: { defense: d },
  }));

  return (
    <Paper withBorder radius="md" p="sm" className="calendar-wrap">
      <FullCalendar
        plugins={[timeGridPlugin, dayGridPlugin, interactionPlugin]}
        locale={frLocale}
        initialView="timeGridWeek"
        initialDate={initialDate}
        headerToolbar={{ left: "prev,next today", center: "title", right: "timeGridWeek,timeGridDay,dayGridMonth" }}
        slotMinTime="08:00:00"
        slotMaxTime="19:00:00"
        slotDuration="00:30:00"
        snapDuration="00:15:00"
        slotLabelInterval="01:00"
        allDaySlot={false}
        weekends={false}
        height="auto"
        nowIndicator
        events={events}
        validRange={validRange}
        selectable={!!onSelect}
        selectMirror
        select={(arg: DateSelectArg) => {
          onSelect?.(arg.start, arg.end);
          arg.view.calendar.unselect();
        }}
        eventClick={(arg: EventClickArg) => onEventClick?.(arg.event.extendedProps.defense as Defense)}
        eventDrop={(arg: EventDropArg) =>
          onEventDrop?.(arg.event.extendedProps.defense as Defense, arg.event.start!, arg.event.end!, arg.revert)
        }
        eventDurationEditable={false}
      />
    </Paper>
  );
}
