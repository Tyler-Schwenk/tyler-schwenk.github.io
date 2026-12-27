import { Stack } from "expo-router";
import { AMBER, GREEN } from "~/theme/theme";
import { HEADER } from "~/ui/header";

// a link to a page opens it over its tab's own first page, so there's a way back
export const unstable_settings = {
  anchor: "index",
  live: { anchor: "live" },
  archive: { anchor: "archive" },
  artists: { anchor: "artists" },
  you: { anchor: "you" },
};

const TITLES: Record<string, string> = {
  live: "Live",
  archive: "Archive",
  artists: "Artists",
  you: "You",
  set: "Set",
  dj: "Artist",
  room: "Live room",
  profile: "Name and dancer",
  notifications: "Notifications",
  blocked: "Blocked people",
  about: "About",
  account: "Account",
  "booth/index": "DJ booth",
  "booth/sets": "Your sets",
  "booth/edit-set": "Edit set",
  "booth/trim": "Trim",
  "booth/setup": "Setup",
  "booth/page": "Your page",
  "booth/guide": "BUTT guide",
};

// recordings' pages are lit amber
const AMBER_PAGES = new Set(["archive", "set", "booth/sets", "booth/edit-set", "booth/trim"]);

/** every tab's own stack. sets, dj pages and rooms are in all five, so they open in the tab you're in. */
export default function TabStack() {
  return (
    <Stack
      screenOptions={({ route }) => ({
        ...HEADER,
        title: TITLES[route.name],
        headerShown: route.name !== "index",
        headerTintColor: AMBER_PAGES.has(route.name) ? AMBER.ink : GREEN.ink,
      })}
    />
  );
}
