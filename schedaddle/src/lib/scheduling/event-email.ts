/**
 * "Email It to Me" on the event page: a mailto: link that opens the visitor's
 * own email app with the event's links already written in, so they land in
 * their inbox. Schedaddle sends nothing itself, so no email service is needed
 * and nobody can use the button to email strangers.
 */
export function eventEmailHref({
  title,
  shareLink,
  resultsLink,
}: {
  title: string;
  /** The event page, to come back and change times. */
  shareLink: string;
  /** The organizer's private results link; only for the person who made the event. */
  resultsLink?: string;
}): string {
  const subject = `Schedaddle: ${title}`;
  const lines = [`Your Schedaddle event "${title}":`, shareLink];
  if (resultsLink) {
    lines.push("", "Your private results link (don't share it):", resultsLink);
  }
  lines.push("", "Without an account, these links are the only way back to your event.");
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}
