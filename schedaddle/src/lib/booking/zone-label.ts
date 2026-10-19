/** "America/Los_Angeles" → "Pacific Time - Los Angeles", as the Figma's booking page shows it. */
export function zoneLabel(zone: string): string {
  const city = zone.split("/").pop()?.replace(/_/g, " ") ?? zone;
  try {
    const generic = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    return generic ? `${generic} - ${city}` : city;
  } catch {
    return city;
  }
}

/** "America/Los_Angeles" → "Pacific Time" */
export function zoneName(zone: string): string {
  return zoneLabel(zone).split(" - ")[0];
}
