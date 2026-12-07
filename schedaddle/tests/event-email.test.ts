import { describe, expect, it } from "vitest";
import { eventEmailHref } from "../src/lib/scheduling/event-email";

const shareLink = "https://schedaddle-smoky.vercel.app/event/7e79a5f3";

function decoded(href: string) {
  const url = new URL(href);
  return { subject: url.searchParams.get("subject"), body: url.searchParams.get("body") ?? "" };
}

describe("Email It to Me on the event page", () => {
  it("opens the visitor's email app with no recipient filled in", () => {
    expect(eventEmailHref({ title: "scrum 1", shareLink }).startsWith("mailto:?")).toBe(true);
  });

  it("puts the event name in the subject and the link in the message", () => {
    const { subject, body } = decoded(eventEmailHref({ title: "scrum 1", shareLink }));
    expect(subject).toBe("Schedaddle: scrum 1");
    expect(body).toContain(shareLink);
    expect(body).not.toContain("results");
  });

  it("adds the private results link only for the person who made the event", () => {
    const resultsLink = `${shareLink}/results/token`;
    const { body } = decoded(eventEmailHref({ title: "scrum 1", shareLink, resultsLink }));
    expect(body).toContain(resultsLink);
    expect(body).toContain("don't share it");
  });

  it("keeps titles with & and ? intact", () => {
    const { subject } = decoded(eventEmailHref({ title: "Q&A? Lunch", shareLink }));
    expect(subject).toBe("Schedaddle: Q&A? Lunch");
  });
});
