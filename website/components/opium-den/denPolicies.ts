/** the den's house rules and privacy notes, shared by the site (/rules, /privacy) and the phone app. */

/** where to reach a person, on the about page and in the notes below. */
export const CONTACT_EMAIL = "tylerschwenk1@yahoo.com";

export const RULES_PATH = "/rules";
export const PRIVACY_PATH = "/privacy";

export type PolicySection = { heading: string; paragraphs: string[] };

export const HOUSE_RULES: PolicySection[] = [
  {
    heading: "Be good to each other",
    paragraphs: [
      "It's a small room of friends and friends of friends. Talk to people like they're standing next to you.",
      "There's no tolerance for harassment, hate, threats, sexual content, spam, or anything illegal. That goes for messages, names and pictures, and for DJs too.",
    ],
  },
  {
    heading: "If someone isn't",
    paragraphs: [
      "In the app, tap them or their message to report or block them. Reports go straight to Tyler, who looks at them within a day. What breaks the rules gets deleted, and whoever sent it gets banned.",
      "Blocking someone hides them and everything they say from you. They aren't told.",
    ],
  },
  {
    heading: "Your messages stay with the set",
    paragraphs: ["The chat is replayed along with a set's recording, so what you say can be read by anyone who plays it later."],
  },
];

export const PRIVACY_NOTES: PolicySection[] = [
  {
    heading: "The short version",
    paragraphs: ["No ads, no trackers, nothing sold or handed to anyone. You can listen without telling us who you are."],
  },
  {
    heading: "What's kept",
    paragraphs: [
      "If you make a profile: your email (only to log in and reset your password), your password (scrambled, so nobody can read it), your name, and the dancer or picture you picked.",
      "If you come into a live room: the name and dancer you came in as, when you were there, and what you said in the chat. It's shown to the people in the room, and kept with the set's recording so the replay can play it back.",
      "If you turn on notifications: an address for your phone, and which DJs you want to hear about. If you sign up for emails instead, your email address.",
      "If you're a DJ: your page, your recorded sets, and how your setup's going.",
      "If someone's reported: the message or name, and why.",
    ],
  },
  {
    heading: "Who else is involved",
    paragraphs: [
      "It runs on a small home server. Traffic gets there through Cloudflare. The app gets its updates from Expo. Notifications go through Expo and then Apple or Google, and emails go through an email provider. They only get what they need to deliver it.",
    ],
  },
  {
    heading: "Deleting it",
    paragraphs: [
      "In the app, You, then Account, then Delete your account. Your profile, picture, messages and time in the rooms are deleted right away, and for DJs their page and sets too. Backups are overwritten as new ones are made.",
      `No app, or can't get in? Email ${CONTACT_EMAIL} from the address on your account and it'll be done for you.`,
      "Without a profile, anything you said as a guest isn't tied to you. Email with roughly when it was and your name in the room to have it taken down.",
    ],
  },
  {
    heading: "Kids",
    paragraphs: ["The den isn't for anyone under 13, and profiles belonging to them are deleted when we find out."],
  },
  {
    heading: "Questions",
    paragraphs: [`Email ${CONTACT_EMAIL}.`],
  },
];
