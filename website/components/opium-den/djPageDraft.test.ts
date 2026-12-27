import { describe, expect, it } from "vitest";
import { draftBody, draftProblem, type PageDraft } from "./djPageDraft";

function draft(change: Partial<PageDraft>): PageDraft {
  return { name: "Tracepoint", bio: "", links: [], ...change };
}

describe("draftBody", () => {
  it("trims, drops empty links, and names unlabelled ones after their site", () => {
    const links = [
      { label: "", url: " www.soundcloud.com/tracepoint " },
      { label: " mixes ", url: "https://example.com" },
      { label: " ", url: "" },
    ];
    expect(draftBody(draft({ name: " Tracepoint ", links }))).toEqual({
      name: "Tracepoint",
      bio: "",
      links: [
        { label: "soundcloud.com", url: "www.soundcloud.com/tracepoint" },
        { label: "mixes", url: "https://example.com" },
      ],
    });
  });
});

describe("draftProblem", () => {
  it("wants a name, and an address for every labelled link", () => {
    expect(draftProblem(draft({}))).toBeNull();
    expect(draftProblem(draft({ name: " " }))).toBe("Your DJ name can't be empty.");
    expect(draftProblem(draft({ links: [{ label: "mixes", url: "" }] }))).toContain("missing its address");
  });
});
