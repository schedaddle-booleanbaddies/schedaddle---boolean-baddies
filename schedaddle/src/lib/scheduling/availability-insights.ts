export type AvailabilityResponse = {
  response_id: string;
  start_time: string | null;
  end_time: string | null;
};

export type HeatMapSlot = {
  dateKey: string;
  hour: number;
  count: number;
};

export type AvailabilityInsights = {
  dateKeys: string[];
  hours: number[];
  slots: HeatMapSlot[];
  maximumCoverage: number;
  suggestedSlot: HeatMapSlot | null;
};

type AvailabilityRange = {
  responseId: string;
  start: Date;
  end: Date;
};

const millisecondsPerDay = 24 * 60 * 60 * 1000;

export function dateKeyUTC(date: Date) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function dateFromKeyUTC(key: string) {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(Date.UTC(year, month - 1, day, 12));
}

export function formatDateKeyUTC(key: string) {
  return dateFromKeyUTC(key).toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatHourUTC(hour: number) {
  return new Date(Date.UTC(2000, 0, 1, hour)).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
}

function getValidRanges(responses: AvailabilityResponse[]) {
  return responses.flatMap<AvailabilityRange>((response) => {
    if (!response.start_time || !response.end_time) {
      return [];
    }

    const start = new Date(response.start_time);
    const end = new Date(response.end_time);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return [];
    }

    return [{ responseId: response.response_id, start, end }];
  });
}

function mergeRanges(ranges: AvailabilityRange[]) {
  const rangesByResponse = new Map<string, AvailabilityRange[]>();

  for (const range of ranges) {
    const responseRanges = rangesByResponse.get(range.responseId) ?? [];
    responseRanges.push(range);
    rangesByResponse.set(range.responseId, responseRanges);
  }

  return Array.from(rangesByResponse.values()).flatMap((responseRanges) => {
    responseRanges.sort(
      (left, right) => left.start.getTime() - right.start.getTime()
    );

    return responseRanges.reduce<AvailabilityRange[]>((merged, range) => {
      const previous = merged.at(-1);

      if (previous && range.start.getTime() <= previous.end.getTime()) {
        previous.end = new Date(
          Math.max(previous.end.getTime(), range.end.getTime())
        );
        return merged;
      }

      merged.push({ ...range });
      return merged;
    }, []);
  });
}

function getTouchedDateKeys(ranges: AvailabilityRange[]) {
  const dateKeys = new Set<string>();

  for (const range of ranges) {
    const firstDate = Date.UTC(
      range.start.getUTCFullYear(),
      range.start.getUTCMonth(),
      range.start.getUTCDate()
    );
    const lastTouchedDate = new Date(range.end.getTime() - 1);
    const lastDate = Date.UTC(
      lastTouchedDate.getUTCFullYear(),
      lastTouchedDate.getUTCMonth(),
      lastTouchedDate.getUTCDate()
    );

    for (
      let currentDate = firstDate;
      currentDate <= lastDate;
      currentDate += millisecondsPerDay
    ) {
      dateKeys.add(dateKeyUTC(new Date(currentDate)));
    }
  }

  return Array.from(dateKeys).sort();
}

function getTouchedHours(ranges: AvailabilityRange[]) {
  const hours = new Set<number>();

  for (const range of ranges) {
    const firstHour = new Date(range.start);
    firstHour.setUTCMinutes(0, 0, 0);

    for (
      let currentHour = firstHour;
      currentHour < range.end;
      currentHour = new Date(currentHour.getTime() + 60 * 60 * 1000)
    ) {
      hours.add(currentHour.getUTCHours());
    }
  }

  return Array.from(hours).sort((left, right) => left - right);
}

export function buildAvailabilityInsights(
  responses: AvailabilityResponse[]
): AvailabilityInsights | null {
  const ranges = mergeRanges(getValidRanges(responses));

  if (ranges.length === 0) {
    return null;
  }

  const dateKeys = getTouchedDateKeys(ranges);
  const hours = getTouchedHours(ranges);
  const slots = dateKeys.flatMap((dateKey) =>
    hours.map((hour) => {
      const slotStart = dateFromKeyUTC(dateKey);
      slotStart.setUTCHours(hour, 0, 0, 0);

      const slotEnd = new Date(slotStart);
      slotEnd.setUTCHours(hour + 1, 0, 0, 0);

      const guestIds = new Set(
        ranges
          .filter(
            (range) =>
              range.start <= slotStart && range.end >= slotEnd
          )
          .map((range) => range.responseId)
      );

      return { dateKey, hour, count: guestIds.size };
    })
  );

  const maximumCoverage = Math.max(...slots.map((slot) => slot.count));

  return {
    dateKeys,
    hours,
    slots,
    maximumCoverage,
    suggestedSlot:
      maximumCoverage > 0
        ? slots.find((slot) => slot.count === maximumCoverage) ?? null
        : null,
  };
}
