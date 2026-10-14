import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAvailabilityInsights,
  type AvailabilityResponse,
} from "../src/lib/scheduling/availability-insights";

function response(
  responseId: string,
  startTime: string,
  endTime: string
): AvailabilityResponse {
  return {
    response_id: responseId,
    start_time: startTime,
    end_time: endTime,
  };
}

function slot(
  result: NonNullable<ReturnType<typeof buildAvailabilityInsights>>,
  dateKey: string,
  hour: number
) {
  return result.slots.find(
    (candidate) =>
      candidate.dateKey === dateKey && candidate.hour === hour
  );
}

test("partial final hours do not count as complete one-hour meetings", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T10:30:00.000Z",
      "2026-10-09T11:30:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(result.dateKeys.length, 1);
  assert.equal(slot(result, "2026-10-09", 10)?.count, 0);
  assert.equal(slot(result, "2026-10-09", 11)?.count, 0);
  assert.equal(result.suggestedSlot, null);
});

test("ranges crossing midnight include both touched dates", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T23:30:00.000Z",
      "2026-10-10T00:30:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.deepEqual(result.dateKeys, ["2026-10-09", "2026-10-10"]);
  assert.equal(slot(result, "2026-10-09", 23)?.count, 0);
  assert.equal(slot(result, "2026-10-10", 0)?.count, 0);
});

test("exact-hour boundaries count the complete hour", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(slot(result, "2026-10-09", 9)?.count, 1);
  assert.equal(slot(result, "2026-10-09", 10)?.count, 1);
  assert.equal(result.suggestedSlot?.hour, 9);
});

test("duplicate ranges do not count one guest more than once", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(slot(result, "2026-10-09", 9)?.count, 1);
  assert.equal(slot(result, "2026-10-09", 10)?.count, 1);
});

test("adjacent ranges merge for one guest", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T10:00:00.000Z"
    ),
    response(
      "guest-1",
      "2026-10-09T10:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(slot(result, "2026-10-09", 9)?.count, 1);
  assert.equal(slot(result, "2026-10-09", 10)?.count, 1);
});

test("suggested time chooses the slot with highest guest coverage", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T12:00:00.000Z"
    ),
    response(
      "guest-2",
      "2026-10-09T10:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(result.maximumCoverage, 2);
  assert.deepEqual(result.suggestedSlot, {
    dateKey: "2026-10-09",
    hour: 10,
    count: 2,
  });
});

test("earliest slot wins when guest coverage is tied", () => {
  const result = buildAvailabilityInsights([
    response(
      "guest-1",
      "2026-10-09T09:00:00.000Z",
      "2026-10-09T10:00:00.000Z"
    ),
    response(
      "guest-2",
      "2026-10-09T10:00:00.000Z",
      "2026-10-09T11:00:00.000Z"
    ),
  ]);

  assert.ok(result);
  assert.equal(result.maximumCoverage, 1);
  assert.deepEqual(result.suggestedSlot, {
    dateKey: "2026-10-09",
    hour: 9,
    count: 1,
  });
});

test("no submitted availability produces no insights", () => {
  assert.equal(
    buildAvailabilityInsights([
      {
        response_id: "guest-1",
        start_time: null,
        end_time: null,
      },
    ]),
    null
  );
});
