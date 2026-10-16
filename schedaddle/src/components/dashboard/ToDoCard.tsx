/** No backlog story covers this yet — see the note in the dashboard page. */
export default function ToDoCard() {
  const tasks = [
    [false, "Approve next week’s schedule"],
    [false, "Reply to Jordan's availability poll"],
    [false, "Add New Shift for Thursday"],
    [true, "Meeting w/ Marcus @ Downtown 14:00"],
  ] as const;

  return (
    <section className="min-h-[316px] rounded-2xl bg-surface-card p-6">
      <h2 className="text-xl font-semibold text-ink">To Do</h2>
      <ul className="mt-5 space-y-4">
        {tasks.map(([complete, label]) => (
          <li key={label} className="flex items-center gap-3 text-sm text-ink">
            <span className={`flex size-5 shrink-0 items-center justify-center rounded-md border ${complete ? "border-brand bg-brand text-white" : "border-ink"}`}>
              {complete ? "✓" : ""}
            </span>
            <span className={complete ? "text-ink-muted line-through" : ""}>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
