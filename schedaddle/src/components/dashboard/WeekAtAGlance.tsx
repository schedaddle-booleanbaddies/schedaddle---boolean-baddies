import WidgetSlot from "./WidgetSlot";

/** PB-15 — week at a glance. Replace this whole file with the real widget. */
export default function WeekAtAGlance() {
  return (
    <WidgetSlot
      title="This Week at a Glance"
      figmaNode="383:2"
      story="PB-15"
      contains="Seven day columns, Mon–Sun, each showing that day's shift or 'Off', with today outlined in green. A 'View My Week →' link sits top right. PB-15 says this merges shifts, accepted bookings and connected-calendar events."
      className="min-h-[191px]"
    />
  );
}
