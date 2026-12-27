"use client";

import { DJ_CHAT_PATH, DJ_ROOM_PHOTOS_PATH, djRoomPhotoUrl } from "@/app/opium-den/djApi";
import { adminRequest, errorMessage, useAdminData, useAdminFetch } from "./adminApi";
import { formatDate, plural } from "./format";
import { Badge, Button, Card, FlashMessage, Muted, Toolbar, useFlash } from "./ui";

const REPORTS_PATH = "/dj/reports";
const BANS_PATH = "/dj/bans";

/** someone or something they said, reported from the phone app. */
type DjReport = {
  id: number;
  /** null for a report about a person, or once the message is deleted. */
  message_id: number | null;
  nickname: string;
  content: string | null;
  /** null without one, or once it's removed. */
  photo_id: number | null;
  room: string | null;
  reason: string;
  note: string | null;
  created_at: string;
  /** false for a message from before who sent them was kept. */
  can_ban: boolean;
  is_banned: boolean;
};

type DjBan = { id: number; nickname: string; created_at: string };

type ReportAction = "delete-message" | "delete-photo" | "ban" | "dismiss";

const CONFIRMS: Record<ReportAction, string | null> = {
  "delete-message": "Delete this message from the room and the set's replay? It can't be undone.",
  "delete-photo": "Remove this picture from the room and every replay? It can't be undone.",
  ban: "Ban them from every room and the chat? You can let them back in below.",
  dismiss: null,
};

function requestFor(action: ReportAction, report: DjReport): [path: string, method: "DELETE" | "POST"] {
  if (action === "delete-message") return [`${DJ_CHAT_PATH}/${report.message_id}`, "DELETE"];
  if (action === "delete-photo") return [`${DJ_ROOM_PHOTOS_PATH}/${report.photo_id}`, "DELETE"];
  if (action === "ban") return [`${REPORTS_PATH}/${report.id}/ban`, "POST"];
  return [`${REPORTS_PATH}/${report.id}`, "DELETE"];
}

function ReportRow({ report, onAct }: { report: DjReport; onAct: (action: ReportAction, report: DjReport) => void }) {
  return (
    <li className="flex flex-col gap-2 border-b border-den-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-den-ink">{report.nickname}</span>
        <Badge tone="orange">{report.reason}</Badge>
        {report.is_banned && <Badge tone="grey">banned</Badge>}
        <span className="text-xs text-den-faint">
          {report.room && `in ${report.room}, `}
          {formatDate(report.created_at)}
        </span>
      </div>
      {report.content && <p className="break-words text-sm text-den-ink">&quot;{report.content}&quot;</p>}
      {report.photo_id !== null && (
        // eslint-disable-next-line @next/next/no-img-element -- a static export can't optimize images from the pi
        <img src={djRoomPhotoUrl(report.photo_id)} alt="The picture they were using" className="h-20 w-20 object-cover" />
      )}
      {report.note && <p className="whitespace-pre-line break-words text-sm text-den-muted">{report.note}</p>}
      <div className="flex flex-wrap gap-2">
        {report.message_id !== null && (
          <Button size="sm" variant="danger" onClick={() => onAct("delete-message", report)}>
            Delete message
          </Button>
        )}
        {report.photo_id !== null && (
          <Button size="sm" variant="danger" onClick={() => onAct("delete-photo", report)}>
            Remove picture
          </Button>
        )}
        {report.can_ban && !report.is_banned && (
          <Button size="sm" variant="danger" onClick={() => onAct("ban", report)}>
            Ban
          </Button>
        )}
        <Button size="sm" onClick={() => onAct("dismiss", report)}>
          Done with it
        </Button>
      </div>
    </li>
  );
}

/** what's been reported from the live rooms, with what to do about it, and who's banned. */
export default function ReportsPanel() {
  const adminFetch = useAdminFetch();
  const reports = useAdminData<DjReport[]>(REPORTS_PATH, "couldn't load the reports");
  const bans = useAdminData<DjBan[]>(BANS_PATH, "couldn't load who's banned");
  const [flash, showFlash] = useFlash();

  const reload = () => {
    reports.reload();
    bans.reload();
  };
  const send = async (path: string, method: string) => {
    try {
      await adminRequest(adminFetch, path, "that didn't go through", { method });
    } catch (err) {
      showFlash("error", errorMessage(err));
    }
    reload();
  };
  const act = (action: ReportAction, report: DjReport) => {
    const question = CONFIRMS[action];
    if (question === null || window.confirm(question)) send(...requestFor(action, report));
  };

  return (
    <Card className="mb-4 p-3">
      <Toolbar summary={reports.data ? `Reports: ${reports.data.length} to look at` : "Reports"}>
        <Button size="sm" onClick={reload}>
          Refresh
        </Button>
      </Toolbar>
      <FlashMessage flash={flash} />
      {!reports.data && <Muted>{reports.error ?? "Loading..."}</Muted>}
      {reports.data?.length === 0 && <Muted>Nothing reported.</Muted>}
      <ul>
        {reports.data?.map((report) => (
          <ReportRow key={report.id} report={report} onAct={act} />
        ))}
      </ul>
      {bans.data && bans.data.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-den-muted">{plural(bans.data.length, "person", "people")} banned</summary>
          <ul className="mt-3 flex flex-col gap-1">
            {bans.data.map((ban) => (
              <li key={ban.id} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 truncate text-den-ink">{ban.nickname}</span>
                <span className="text-xs text-den-faint">{formatDate(ban.created_at)}</span>
                <Button size="sm" onClick={() => send(`${BANS_PATH}/${ban.id}`, "DELETE")}>
                  Let back in
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
