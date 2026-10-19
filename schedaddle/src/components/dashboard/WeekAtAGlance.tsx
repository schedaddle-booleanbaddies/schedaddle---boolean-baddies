/** PB-15 — presentational dashboard data until real queries are available. */
export default function WeekAtAGlance() {
  const days = [
    ["Mon", "13", "09:00–12:00"], ["Tue", "14", "08:00–14:00"], ["Wed", "15", "12:00–17:00"],
    ["Thu", "16", "Off"], ["Fri", "17", "13:00–18:00"], ["Sat", "18", "09:00–13:00"], ["Sun", "19", "Off"],
  ];

  return (
    <section className="rounded-2xl bg-surface-card p-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl font-semibold text-ink">This Week at a Glance</h2>
          <span className="text-sm text-ink-muted">13 – 19 April</span>
        </div>
        <span className="text-sm font-medium text-brand-strong">View My Week →</span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map(([day, date, hours]) => (
          <div key={day} className={`rounded-xl border p-3 text-center ${day === "Fri" ? "border-brand bg-brand-subtle" : "border-line bg-white"}`}>
            <p className="text-xs text-ink-muted">{day}</p>
            <p className={`mt-1 text-xl font-semibold ${day === "Fri" ? "text-brand" : "text-ink"}`}>{date}</p>
            <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs font-medium ${hours === "Off" ? "bg-[#eef1ef] text-ink-muted" : "bg-[#7ac792] text-[#1d5335]"}`}>{hours}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
