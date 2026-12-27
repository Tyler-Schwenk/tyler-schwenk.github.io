# Getting the app out

Once the app's in the stores, some of this is done for good. `APP.md` is how it works.

## 1. The backend, then the site

The app needs endpoints the site doesn't (`/den`, `/dj/reports`), so the Pi goes first or signing up is a 404. Merge to main,
then `/deploy-pi`. The `m0012` migration runs as it starts. The push to main deploys the website and
opiumden.live, including `/privacy`, `/rules` and `/reset`, which the app and the stores link to.

New settings on the Pi: none. Password reset and report emails use the mail set-up it has
(`pi/docs/services/dj-stream.md#setting-up-email`), and reports go to `DJ_GUEST_REQUEST_EMAIL`.

The site and the older backend get along until then: the reports card just can't load.

## 2. The Expo project

It's `@tyler-schwenk/opium-den` on expo.dev; its id is `EAS_PROJECT_ID` in `app.config.ts`. Run everything below from `mobile/`, logged in with
`npx eas-cli@latest login`.

`eas.json` has three builds: `development` (with the dev server), `preview` (installs straight on a phone) and `production` (for the
stores, numbering itself).

What gets uploaded to build is the repo root's `.easignore`, which only lets in the app and the site code it shares. Expo ignores `.gitignore` once it's there, so
keep it a list of what's allowed: the repo's folder has private files in it. If the app starts using another folder, add it, and check with
`npx eas-cli@latest build:inspect --platform android --profile preview --stage archive --output <an empty folder>`.

## 3. Notifications

- **Android**: the Firebase project `opium-den`. Its `google-services.json` (Project settings, Your apps) goes in `mobile/` for local builds, where it's
  gitignored; Expo's servers have it as the file variable `GOOGLE_SERVICES_JSON`. Expo sends with a service account key from the same project
  (Service accounts), given to it with `npx eas-cli@latest credentials --platform android`, Google Service Account, FCM V1. That key's a secret:
  never in this repo, which is public.
- **iPhone**: the same `credentials` command makes the push key, with an Apple developer login.

Check with a real phone: turn on You, Notifications, then send an alert from the DJ admin page. Its count of phones goes up by one.

## 4. Links to opiumden.live

The app asks both phones to open the site's links in it, and they check with the site first. It needs two files in
`website/den/public/.well-known/`, which the den's deploy puts online as they are. Without its one, a phone opens links in the browser.

`assetlinks.json` is for Android. It has the SHA-256 fingerprint of the key Expo signs with. Builds from the Play Store are signed by Google instead, so
theirs (Play Console, App signing) has to be added next to it.

`apple-app-site-association` (no extension), with the Apple team ID. The paths are `LINKED_PATHS` in `app.config.ts` and the front page:

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["<TEAMID>.live.opiumden.app"],
        "components": [
          { "/": "/" },
          { "/": "/set" },
          { "/": "/dj" },
          { "/": "/room" },
          { "/": "/artists" },
          { "/": "/about" },
          { "/": "/rules" },
          { "/": "/privacy" },
          { "/": "/booth*" },
          { "/": "/reset" }
        ]
      }
    ]
  }
}
```

Check: `adb shell pm get-app-links live.opiumden.app` says `verified`, and a set link in a message opens the app.

## 5. Try it on real phones

What an emulator can't show, in the order it's likely to go wrong:

1. An iPhone playing live, locked, for a whole set, and going from wifi to mobile data on the way.
2. A phone call, another app's sound, and headphones coming out.
3. Lock screen and car controls.
4. A notification, tapped with the app closed.
5. Uploading a photo, and VoiceOver or TalkBack through a room.

## 6. The stores

The text to paste in is in `STORE_LISTING.md`.

```bash
npx eas-cli@latest build --profile production --platform all
npx eas-cli@latest submit --platform all
```

- **Privacy policy**: `https://opiumden.live/privacy`. **Support**: `https://opiumden.live/about`.
- **Deleting an account**: You, Account, Delete your account. Play also asks for a web address for it: the privacy page says how.
- **What's collected**, for both forms: email, name, chat messages, photos, a user id and a push token. All for the app to work, tied to the person, none for
  tracking or ads.
- **Age rating**: it has a public chat between strangers and unedited music. Say so.
- **People's content** (Apple 1.2): the rules are agreed to at sign-up, and there's a word filter, reporting, blocking, bans, and an address to write to. The rules promise
  reports are looked at within a day, so somebody has to.
- **A login for the reviewers**: make an account for them, and say in the notes that listening needs none, that the live room only has a stage and
  chat while someone's on air, and what's on the archive meanwhile. Being on air during the review helps.
- **The music**: the notes should say who plays it and that sets are the DJs' own. Either store can ask about rights to the recordings.
- **The name**: if "Opium Den" is turned down (Apple 1.4.3, drugs), change `APP_NAME` to "The Den". The segment display titles and the site's
  pages keep theirs.
- **Play's personal accounts** made since November 2023 need a closed test with 12 people for 14 days before anything's public.

## 7. After that

**A fix over the air** reaches phones without a store review. It can only change the javascript and images:

```bash
npx eas-cli@latest update --channel production --environment production --message "what changed"
```

Phones fetch it as the app opens and use it the next time it's opened. It only goes to builds with the same `version`. Try it on a `preview` build first (`--channel preview --environment preview`).

**A new store build** is for anything native: a package with native code, a permission, an icon, a plugin or an Expo SDK. Raise `version` in `app.config.ts`
in the same change, so an update that needs the new build can't land on an old one, and run section 6's two commands.
