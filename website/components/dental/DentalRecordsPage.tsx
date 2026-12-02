"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import LoginScreen from "@/app/admin/LoginScreen";
import { formatDate } from "@/app/admin/format";
import {
  fetchAllRecordsZip,
  fetchDentalRecords,
  isAccessDenied,
  type DentalAccess,
  type DentalRecords,
} from "@/app/dental/dentalApi";
import { formatDentalDate, withoutPrivate } from "@/app/dental/dentalFormat";
import { DentalFilesProvider, saveBlobUrl } from "./DentalFiles";
import DentalFileList from "./DentalFileList";
import DentalImaging from "./DentalImaging";
import DentalProviders from "./DentalProviders";
import DentalShares from "./DentalShares";
import DentalTimeline from "./DentalTimeline";
import { Section } from "./DentalUi";
import { useDentalAccess } from "./useDentalAccess";

/** the page's views, in tab order. */
const VIEWS = [
  { id: "timeline", label: "Timeline" },
  { id: "imaging", label: "X-rays and photos" },
  { id: "providers", label: "By dentist" },
  { id: "files", label: "All files" },
] as const;

/** the admin-only tab with the paperwork that isn't about care. */
const PRIVATE_VIEW = { id: "private", label: "Private" } as const;

type ViewId = (typeof VIEWS)[number]["id"] | typeof PRIVATE_VIEW.id;

const ZIP_FILE_NAME = "dental-records.zip";

/**
 * tyler's dental records: an overview, then the timeline, imaging, by-dentist and file views,
 * with a download of everything. opened by tyler (admin login) or a dentist (share link in
 * the url hash). see website/docs/DENTAL.md.
 */
export default function DentalRecordsPage() {
  const { ready, access, admin } = useDentalAccess();

  if (!ready) return <CenteredNote>Loading...</CenteredNote>;
  if (!access) {
    return (
      <div className="bg-slate-950">
        <LoginScreen login={admin.login} title="Dental records" />
      </div>
    );
  }
  return <LoadedRecords access={access} onAdminLogout={admin.logout} />;
}

/**
 * loads the records for an access and shows them, or why it couldn't.
 *
 * @param props.access - the admin login or a share link.
 * @param props.onAdminLogout - logs the admin out (their login expired, or they asked).
 */
function LoadedRecords({ access, onAdminLogout }: { access: DentalAccess; onAdminLogout: () => void }) {
  const [data, setData] = useState<DentalRecords | null>(null);
  const [error, setError] = useState<{ message: string; denied: boolean } | null>(null);

  /** logs out on an expired admin login; says whether it did. */
  const handleDenied = useCallback(
    (err: unknown) => {
      if (!isAccessDenied(err) || access.kind !== "admin") return false;
      onAdminLogout();
      return true;
    },
    [access.kind, onAdminLogout]
  );

  useEffect(() => {
    let live = true;
    fetchDentalRecords(access).then(
      (records) => live && setData(records),
      (err: unknown) => {
        if (!live || handleDenied(err)) return;
        setError({ message: err instanceof Error ? err.message : "couldn't load the records", denied: isAccessDenied(err) });
      }
    );
    return () => {
      live = false;
    };
  }, [access, handleDenied]);

  // only a share link gets here on a 401: an admin one has already logged out
  if (error) return <CenteredNote>{error.denied ? "This link has expired or been turned off. Ask Tyler for a new one." : error.message}</CenteredNote>;
  if (!data) return <CenteredNote>Loading records...</CenteredNote>;

  return (
    <DentalFilesProvider access={access}>
      <RecordsView data={data} access={access} onAdminLogout={onAdminLogout} onAccessDenied={handleDenied} />
    </DentalFilesProvider>
  );
}

/**
 * the loaded page: header, overview, the views, and (for the admin) share links. private
 * records (registration, insurance, billing) stay out of the main views; the admin sees them
 * in their own tab. a share link never gets them from the backend at all.
 *
 * @param props.data - the records.
 * @param props.access - how they were loaded, for the zip.
 * @param props.onAdminLogout - logs the admin out.
 * @param props.onAccessDenied - handles a dead admin login; says whether it did.
 */
function RecordsView({
  data,
  access,
  onAdminLogout,
  onAccessDenied,
}: {
  data: DentalRecords;
  access: DentalAccess;
  onAdminLogout: () => void;
  onAccessDenied: (err: unknown) => boolean;
}) {
  const [view, setView] = useState<ViewId>("timeline");
  const shared = withoutPrivate(data);
  const privateRecords = data.records.filter((record) => record.private);
  const tabs = privateRecords.length > 0 ? [...VIEWS, PRIVATE_VIEW] : VIEWS;

  return (
    <div className="min-h-dvh bg-stone-50 text-stone-900">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 sm:py-10">
        <Header data={shared} access={access} onAdminLogout={onAdminLogout} />
        <Overview data={shared} />

        <nav className="sticky top-0 z-10 -mx-4 flex gap-1 overflow-x-auto bg-stone-50/95 px-4 py-2 backdrop-blur print:hidden">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`shrink-0 rounded-lg px-3 py-2 text-sm font-semibold ${view === item.id ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-200"}`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {view === "timeline" && <DentalTimeline data={shared} />}
        {view === "imaging" && <DentalImaging data={shared} />}
        {view === "providers" && <DentalProviders data={shared} />}
        {view === "files" && <DentalFileList data={shared} />}
        {view === "private" && (
          <>
            <p className="text-sm text-stone-600">
              Registration, insurance and billing paperwork. Only you see these: share links never get them, not even in the zip. Your own zip has them.
            </p>
            <DentalFileList data={{ ...data, records: privateRecords }} />
          </>
        )}

        {access.kind === "admin" && <DentalShares adminToken={access.token} onAccessDenied={onAccessDenied} />}
      </div>
    </div>
  );
}

/**
 * who the records are for, who's looking, and the download, print and log out buttons.
 *
 * @param props.data - the records.
 * @param props.access - how they were loaded.
 * @param props.onAdminLogout - logs the admin out.
 */
function Header({ data, access, onAdminLogout }: { data: DentalRecords; access: DentalAccess; onAdminLogout: () => void }) {
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);

  const downloadAll = async () => {
    setZipping(true);
    setZipError(null);
    try {
      const url = URL.createObjectURL(await fetchAllRecordsZip(access));
      saveBlobUrl(url, ZIP_FILE_NAME);
      URL.revokeObjectURL(url);
    } catch (err) {
      setZipError(err instanceof Error ? err.message : "couldn't build the download");
    } finally {
      setZipping(false);
    }
  };

  const { viewer, patient } = data;
  return (
    <header>
      {viewer.kind === "share" && (
        <p className="mb-3 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-900 print:hidden">
          Shared with {viewer.label}. This link works until {viewer.expires_at ? formatDate(viewer.expires_at) : "Tyler turns it off"}.
        </p>
      )}
      <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Dental records</p>
      <h1 className="text-3xl font-bold sm:text-4xl">{patient.name}</h1>
      <p className="mt-1 text-sm text-stone-600">
        {patient.dob && <>Born {formatDentalDate(patient.dob)} - </>}
        {data.visits.length} visits, {data.records.length} files - summary updated {formatDentalDate(data.updated)}
      </p>
      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => void downloadAll()}
          disabled={zipping}
          className="rounded-lg bg-teal-700 px-4 py-2.5 font-semibold text-white hover:bg-teal-600 disabled:opacity-60"
        >
          {zipping ? "Building zip..." : "Download everything (.zip)"}
        </button>
        <button type="button" onClick={() => window.print()} className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 font-semibold text-stone-700 hover:border-teal-600">
          Print summary
        </button>
        {access.kind === "admin" && (
          <button type="button" onClick={onAdminLogout} className="rounded-lg px-4 py-2.5 text-sm text-stone-500 hover:text-stone-900">
            Log out
          </button>
        )}
      </div>
      {zipError && <p className="mt-2 text-sm text-red-700">{zipError}</p>}
    </header>
  );
}

/**
 * the summary, what any dentist should know, and what's still open.
 *
 * @param props.data - the records.
 */
function Overview({ data }: { data: DentalRecords }) {
  const { overview } = data;
  return (
    <Section title="Overview">
      <p className="leading-relaxed text-stone-700">{overview.summary}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {overview.good_to_know.length > 0 && <BulletList title="Good to know" items={overview.good_to_know} tone="text-stone-500" />}
        {overview.open_items.length > 0 && <BulletList title="Still open / to watch" items={overview.open_items} tone="text-rose-700" />}
      </div>
    </Section>
  );
}

/**
 * a small heading and its bullets.
 *
 * @param props.title - the heading.
 * @param props.items - the bullets.
 * @param props.tone - the heading's colour class.
 */
function BulletList({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  return (
    <div>
      <h3 className={`mb-1 text-xs font-bold uppercase tracking-wide ${tone}`}>{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * a message in the middle of an empty page.
 *
 * @param props.children - the message.
 */
function CenteredNote({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh items-center justify-center bg-stone-50 p-6 text-center text-stone-600">{children}</div>;
}
