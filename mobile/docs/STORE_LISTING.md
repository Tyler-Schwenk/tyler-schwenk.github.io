# Store listing

What to paste into App Store Connect and Play Console. Lengths are the stores' limits.

| Field | Text |
|---|---|
| Name (30) | Opium Den |
| Subtitle, Apple (30) | Live DJ sets from the den |
| Short description, Play (80) | Live DJ sets with a room to hang out in, and every past set recorded. |
| Keywords, Apple (100) | dj,live,sets,mix,radio,stream,house,techno,disco,chat,room,music,booth,replay,vinyl |
| Category | Music. Second, Apple: Entertainment |
| Privacy policy | https://opiumden.live/privacy |
| Support | https://opiumden.live/about |
| Delete account, Play | https://opiumden.live/delete-account |

## Description

> Live DJ sets from a small den of friends, and friends of friends.
>
> When someone's on the decks, come into their room: pick a dancer, stand by the speakers and talk to whoever else is in. Missed the start? Drag back to any point in the set, then jump back to live.
>
> When nobody's on, there's a replay going, and every set that's been recorded is in the archive, with its chat playing back along with it.
>
> - Listen without an account. Keep it playing with your phone locked.
> - Get a notification when a DJ goes live. Follow all of them or only the ones you like.
> - Make a profile to chat, and to use your own picture instead of a dancer.
> - DJs: ask for a booth. Set up your stream, title and trim your sets, and have a page of your own.
>
> No ads, and nothing about you gets sold.

## Notes for the reviewers

> Listening needs no account. An account is only asked for to chat, to upload a picture or to become a DJ. Test login: (email and password).
>
> The live room, with its chat, is only there while a DJ is broadcasting. The rest of the time Home plays a replay, and Archive has every past set with its recorded chat. If you'd like to see the live room, tell us when and a DJ will go on air.
>
> Chat and pictures: people agree to the house rules when they make a profile (https://opiumden.live/rules). Names and messages go through a word filter. Tap a person or a message to report or block them. Reports go to us straight away and are looked at within 24 hours, and we remove content and ban people. Our address is on the About page.
>
> An account can be deleted in the app: You, Account, Delete your account.
>
> The recordings are of DJs' own live performances on this station, streamed by them with an account we've approved.
>
> The name is that of the room the station streams from. The app doesn't sell or encourage drugs.

Check the last two are true and said the way you want before sending them.

## Privacy forms

Apple's App Privacy and Play's Data safety ask the same things. All of it is for the app to work, none is for tracking or ads, and all of it goes over an encrypted connection.

| Data | When | Tied to them |
|---|---|---|
| Email | Making a profile | Yes |
| Name | Making a profile, or coming into a room | Yes |
| Chat messages | Sending one | Yes |
| Photos | Using one as a picture, page photo or cover | Yes |
| User id | Having a profile, or being in a room | Yes |
| Push token (a device id) | Turning on notifications | Yes, if logged in |
| When they were in a room (Play: app interactions, Apple: product interaction) | Being in one, for its replay | Yes |
| Bios, links, set descriptions (other user content) | Being a DJ | Yes |
| Crash errors, with a random id for the install | A crash: expo-updates sends it to Expo the next time the app opens | No |

On Play it's all "collected", not "shared", for app functionality, with account management too for name, email and user ids. Crash logs are required, the rest optional.

Not collected: location, contacts, payments, anything for analytics or ads.

## Age rating

Say yes to content and chat from other people, and that there can be strong language in the music, since nobody checks the sets. No to gambling, violence and sexual content, and to drugs, though the name and the poppy may bring that one up.

## Pictures

In `mobile/store/`: Play's 512 px icon and its 1024 x 500 banner. Apple takes its icon from the build. Both stores need phone screenshots, and Apple iPad ones too, since the app runs there.
