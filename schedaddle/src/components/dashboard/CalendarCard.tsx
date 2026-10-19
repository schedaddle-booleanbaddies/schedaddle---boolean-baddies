/** No backlog story covers this yet — see the note in the dashboard page. */
export default function CalendarCard() {
  // April 2026 starts on a Wednesday (Figma 6:36).
  const weeks = [
    ["", "", "", "1", "2", "3", "4"],
    ["5", "6", "7", "8", "9", "10", "11"],
    ["12", "13", "14", "15", "16", "17", "18"],
    ["19", "20", "21", "22", "23", "24", "25"],
    ["26", "27", "28", "29", "30", "", ""],
  ];

  return (
    <section className="min-h-[316px] rounded-2xl bg-surface-card p-6">
      <h2 className="text-xl font-semibold text-ink">Calendar</h2>
      <p className="mt-4 text-sm text-ink-muted">April 2026</p>
      <div className="mt-4 grid grid-cols-7 gap-y-3 text-center text-xs text-ink">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <span key={`${day}-${index}`} className="text-ink-muted">{day}</span>)}
        {weeks.flat().map((day, index) => <span key={`${day}-${index}`} className={day === "17" ? "rounded-md bg-brand py-1 font-semibold text-white" : "py-1"}>{day}</span>)}
      </div>
    </section>
  );
}
