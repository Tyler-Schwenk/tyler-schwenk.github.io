import type { DjChatMessage } from "@/app/opium-den/djApi";
import { barsPath } from "~/ui/Waveform";
import { placeMessages } from "./LiveTrace";

const START_MS = Date.UTC(2026, 11, 1, 20);

function said(id: number, created_at: string): DjChatMessage {
  return { id, nickname: "moth", content: "hi", created_at };
}

it("puts this set's messages along the time so far, and leaves out the last set's", () => {
  const messages = [said(1, "2026-12-01T19:59:00"), said(2, "2026-12-01T20:05:00"), said(3, "2026-12-01T20:10:00")];
  const placed = placeMessages(messages, START_MS, START_MS + 10 * 60_000);
  expect(placed.map(({ message, share }) => [message.id, share])).toEqual([[2, 0.5], [3, 1]]);
});

it("draws nothing before it's been laid out", () => {
  expect(barsPath([0.5, 1], 0, 40)).toBe("");
});
