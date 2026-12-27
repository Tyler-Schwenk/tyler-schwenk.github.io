import * as Crypto from "expo-crypto";
import type { DjGuestMe } from "@/app/opium-den/djApi";
import { HTTP_UNAUTHORIZED, ApiError } from "@/lib/http";
import { request, type RequestOptions } from "~/api/client";
import { refreshLogin, type Login, type Member } from "~/api/den";
import { createStore, useStore } from "~/lib/store";
import { readSecret, saveSecret } from "~/lib/storage";

const GUEST_KEY = "den-guest";
const ACCOUNT_KEY = "den-account";
const MAX_GUEST_NUMBER = 9999;
const EXPIRED_NOTICE = "Your login ran out. Log in again to pick up where you were.";

/** who someone is in the rooms: a guest made up on this phone, or a copy of their profile. */
export type Identity = {
  name: string;
  /** null until they pick a dancer or come into a room. */
  avatar: number | null;
  photoId: number | null;
  /** the secret that holds their name and dancer in a room. */
  ownerKey: string;
  /** the name's made up, so it can be swapped if someone else has it. */
  isMadeUp: boolean;
};

type Account = { token: string; me: Identity };

type SessionState = {
  /** what's saved on this phone has been read. */
  ready: boolean;
  token: string | null;
  me: Identity;
  /** their account from the backend. null as a guest, and until it's loaded. */
  member: Member | null;
  /** why they were logged out, for the login page. */
  notice: string | null;
};

export function makeGuest(): Identity {
  return {
    name: `guest ${Math.ceil(Math.random() * MAX_GUEST_NUMBER)}`,
    avatar: null,
    photoId: null,
    ownerKey: Crypto.randomUUID(),
    isMadeUp: true,
  };
}

function identityOf(member: Member): Identity {
  return { name: member.name, avatar: member.avatar, photoId: member.photo_id, ownerKey: member.owner_key, isMadeUp: false };
}

let guest = makeGuest();

export const session = createStore<SessionState>({ ready: false, token: null, me: guest, member: null, notice: null });

/** reads who's on this phone, then renews their login if they've got one. */
export async function startSession(): Promise<void> {
  const [savedGuest, account] = await Promise.all([readSecret<Identity>(GUEST_KEY), readSecret<Account>(ACCOUNT_KEY)]);
  if (savedGuest) guest = savedGuest;
  else saveSecret(GUEST_KEY, guest);
  session.setState({ ready: true, token: account?.token ?? null, me: account?.me ?? guest });
  if (account) await reloadMember();
}

export function signedIn(login: Login): void {
  session.setState({ token: login.access_token, notice: null });
  adoptMember(login.member);
}

/** takes in their account as the backend just sent it. */
export function adoptMember(member: Member): void {
  const { token } = session.getState();
  if (token === null) return;
  const me = identityOf(member);
  session.setState({ member, me });
  saveSecret(ACCOUNT_KEY, { token, me } satisfies Account);
}

/** the same for just their dj account, which the dj endpoints answer with. */
export function adoptDj(dj: DjGuestMe): void {
  const { member } = session.getState();
  if (member) adoptMember({ ...member, dj });
}

export function signOut(notice: string | null = null): void {
  saveSecret(ACCOUNT_KEY, null);
  session.setState({ token: null, member: null, me: guest, notice });
}

export function changeGuest(change: Pick<Identity, "name" | "avatar" | "isMadeUp">): void {
  guest = { ...guest, ...change };
  saveSecret(GUEST_KEY, guest);
  if (session.getState().token === null) session.setState({ me: guest });
}

/** a request as whoever's logged in. a login that's run out logs them out, saying so. */
export async function authedRequest<T>(path: string, failure: string, options: Omit<RequestOptions, "token"> = {}): Promise<T> {
  const { token } = session.getState();
  try {
    return await request<T>(path, failure, { ...options, token });
  } catch (err) {
    noticeExpiry(err, token);
    throw err;
  }
}

/** renews the login and loads their account. true once it has, false when they're offline or logged out. */
export async function reloadMember(): Promise<boolean> {
  const { token } = session.getState();
  if (token === null) return false;
  try {
    const login = await refreshLogin(token);
    if (session.getState().token !== token) return false;
    signedIn(login);
    return true;
  } catch (err) {
    noticeExpiry(err, token);
    console.warn("couldn't load the profile, using what's saved until next time", err);
    return false;
  }
}

function noticeExpiry(err: unknown, token: string | null): void {
  const expired = err instanceof ApiError && err.status === HTTP_UNAUTHORIZED;
  if (expired && token !== null && session.getState().token === token) signOut(EXPIRED_NOTICE);
}

export function useSession<S>(select: (state: SessionState) => S): S {
  return useStore(session, select);
}

export function useLoggedIn(): boolean {
  return useSession((state) => state.token !== null);
}
