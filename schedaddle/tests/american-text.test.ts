import { describe, expect, it } from "vitest";
import { americanMessage } from "../src/lib/text/american";

describe("americanMessage (database messages shown in American English)", () => {
  it("spells canceled and canceling the American way", () => {
    expect(americanMessage("This swap request can no longer be cancelled")).toBe(
      "This swap request can no longer be canceled",
    );
    expect(americanMessage("Cancelled. Cancelling twice is fine.")).toBe("Canceled. Canceling twice is fine.");
  });

  it("puts the month before the day", () => {
    expect(americanMessage("This code expired on 13 April. Ask a team admin to send you a new one")).toBe(
      "This code expired on April 13. Ask a team admin to send you a new one",
    );
    expect(americanMessage("Expired on 1 December")).toBe("Expired on December 1");
  });

  it("leaves everything else alone", () => {
    expect(americanMessage("Give a reason for the swap")).toBe("Give a reason for the swap");
    expect(americanMessage("Shift at 13:00, 2 hours")).toBe("Shift at 13:00, 2 hours");
    expect(americanMessage("Already on April 13")).toBe("Already on April 13");
  });
});
