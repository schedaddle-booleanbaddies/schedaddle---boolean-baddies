/** PB-16 — pending responses. Replace this whole file with the real widget. */
export default function PendingResponses() {
  const responses = [
    ["Maya", "4 days ago", "Needs your availability for next week"],
    ["Jordan", "2 days ago", "Monthly meeting poll"],
    ["Marcus", "yesterday", "Quarterly schedule input"],
  ];

  return (
    <section className="min-h-[316px] rounded-2xl bg-surface-card p-6">
      <h2 className="text-xl font-semibold text-ink">Pending responses</h2>
      <ul className="mt-5 space-y-5">
        {responses.map(([name, age, description]) => (
          <li key={name}>
            <p className="text-sm font-medium text-ink">{name} · {age}</p>
            <p className="mt-1 text-sm text-ink-muted">{description}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
