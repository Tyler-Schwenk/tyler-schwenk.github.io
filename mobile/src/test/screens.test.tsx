import { act, screen, waitFor } from "@testing-library/react-native";
import { renderRouter } from "expo-router/testing-library";
import { queryClient } from "~/api/queries";
import { fakeBackend } from "./backend";

jest.mock("expo-notifications", () => ({ setNotificationHandler: jest.fn(), useLastNotificationResponse: () => null }));

const DJ = { id: 1, name: "Tracepoint", handle: "tracepoint", bio: null, photo_id: null, links: [] };
const SET = { id: 3, title: "Warehouse Friday", description: null, started_at: "2026-12-18T11:53:00", duration_s: 600, dj: DJ, co_djs: [], image_id: null, is_private: false };
const OFF_AIR = { live: false, listeners: 0, streams: [] };

beforeEach(() => {
  fakeBackend({
    "GET /dj/status": { body: OFF_AIR },
    "GET /dj/sets": { body: [SET] },
    "GET /dj/sets/3": { body: SET },
    "GET /dj/sets/3/waveform": { body: { peaks: [0.2, 0.8] } },
    "GET /dj/sets/3/chat": { body: [] },
    "GET /dj/sets/3/people": { body: [] },
    "GET /dj/guests/profiles": { body: [DJ] },
    "GET /dj/guests/profiles/tracepoint": { body: { ...DJ, sets: [SET] } },
  });
});
afterEach(() => queryClient.clear());

it.each([
  ["/", "Live from the den"],
  ["/live", "Nobody's on right now"],
  ["/archive", "Warehouse Friday"],
  ["/artists", "Tracepoint"],
  ["/you", "a guest, just on this phone"],
  ["/set?id=3", "nobody chatted during this one."],
  ["/dj?name=tracepoint", "hours"],
  ["/booth", "Play your own sets here"],
  ["/booth/guide", "Good to know"],
  ["/notifications", "Notifications on this phone"],
  ["/rules", "Be good to each other"],
  ["/reset", "That link's missing its code"],
])("opens %s without a login", async (path, words) => {
  await act(() => void renderRouter("./app", { initialUrl: path }));
  await waitFor(() => expect(screen.getAllByText(new RegExp(words, "i"), { includeHiddenElements: true }).length).toBeGreaterThan(0));
});
