import type { Metadata } from "next";
import {
  ALERTS_PAGE_PATH,
  BOOTH_GUIDE_PATH,
  BOOTH_JOIN_PATH,
  BOOTH_PATH,
  DJ_ADMIN_PATH,
  DJ_PROFILE_PATH,
  LIVE_ROOM_PATH,
  LIVE_SECTION_PATH,
  SET_PAGE_PATH,
} from "@/app/opium-den/djApi";
import MovedPage from "@/components/opium-den/MovedPage";
import { denPageMetadata } from "@/den/denMetadata";
import { DEN_SITE_URL } from "@/lib/siteMetadata";

/** each old page under /opium-den/live, and its path on opiumden.live. */
const MOVED: Record<string, string> = {
  "": LIVE_SECTION_PATH,
  room: LIVE_ROOM_PATH,
  set: SET_PAGE_PATH,
  dj: DJ_PROFILE_PATH,
  alerts: ALERTS_PAGE_PATH,
  admin: DJ_ADMIN_PATH,
  booth: BOOTH_PATH,
  "booth/guide": BOOTH_GUIDE_PATH,
  guest: BOOTH_PATH,
  "guest/guide": BOOTH_GUIDE_PATH,
  "guest/join": BOOTH_JOIN_PATH,
};

type Props = { params: Promise<{ page?: string[] }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(MOVED).map((old) => ({ page: old ? old.split("/") : [] }));
}

async function newUrl({ params }: Props): Promise<string> {
  const { page = [] } = await params;
  return `${DEN_SITE_URL}${MOVED[page.join("/")]}`;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return denPageMetadata({
    title: "Live from the den",
    description: "DJ sets from the Opium Den, live and recorded",
    path: await newUrl(props),
  });
}

/** where the live section was before it got its own site. links to it are all over (alert emails, shared sets), so each one forwards. */
export default async function OldLivePage(props: Props) {
  return <MovedPage to={await newUrl(props)} />;
}
