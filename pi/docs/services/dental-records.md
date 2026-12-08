# Dental Records

Tyler's dental records from every dentist, in one place: a snapshot for a new dentist, a timeline of visits,
the x-rays and photos, and every file, at `tyler-schwenk.com/dental`. Private. Only the
admin login or a share link gets in. The page is in `website/docs/DENTAL.md`.

The repo is public, so **no record, and nothing from one, ever goes in git**. The records and
their manifest live in `input/dental/` on the laptop (gitignored) and on the Pi's SSD, and
nowhere else.

## How it fits together

```
laptop: input/dental/            records.json + the files (the source of truth)
   |  python pi/scripts/sync_dental.py   (tar over ssh)
   v
fart-pi: /mnt/ssd/dental/        same files, 700, mounted read-only as /app/dental
   |  website backend /dental endpoints (admin JWT or X-Dental-Share)
   v
tyler-schwenk.com/dental         fetches everything with the login or share token
```

## The manifest: `records.json`

Everything the page shows comes from this one file, next to the records. The backend checks
it against `app/schemas/dental.py` every time it's read. If it's missing or broken, the page
says so (a 503 with the reason) and the backend log has the details.

| Key | What it is |
|-----|-----------|
| `patient` | `name`, `dob` (YYYY-MM-DD) |
| `updated` | When the manifest was last brought up to date |
| `overview` | The snapshot, written for a dentist taking Tyler on, in the third person: `reason` (optional: why he's coming in, so the office can book the right dentist), `summary` (the history in a paragraph), `alerts` (what to know before treating: allergies, medications, anesthesia, anything to follow up), `good_to_know` (other background), `open_items` (still to do or watch), `key_dates` (each `label`, `date` or null for "not in these records", optional `note`: last cleaning, last full mouth x-rays and the like), `not_included` (records known to exist that aren't here), `key_records` (ids of the few files worth opening first, in order: the reports, the perio chart, the open treatment plan) |
| `tooth_status` | Where each tooth with any history stands now: `teeth` (one, or a run sharing one thing like a retainer wire), `status` (a short line), optional `detail`, `watch` (flags it on the page) |
| `providers` | Each dentist, practice or lab: `id`, `name`, `role`, optional `practice`, `address`, `phone`, `fax`, `email`, `website` |
| `visits` | Each appointment: `date`, `provider` (an id), `kind` (`exam`, `procedure`, `follow-up`, `cleaning`, `consult`, `other`), `title`, `summary` (plain words), `clinical_notes` (the chart notes as written, newlines kept), `teeth`, `records` (ids of that day's files) |
| `records` | Each file: `id` (lowercase letters, digits, dashes; used in its url), `file` (path under the folder, forward slashes), `title`, `category`, optional `date`, `provider`, `teeth`, `notes`, `private` |

`private: true` is for paperwork that isn't about care: registration and health history
forms, insurance claims and EOBs, front-desk visit forms (contact details and fees), office
policies and consent forms. Only the admin sees those (in the page's Private tab); share
links never get them, not even in the zip. Anything a dentist would want (notes, reports,
charts, imaging, treatment plans, prescriptions, lab slips) stays shared. Duplicate copies
an office sends twice are left out of the manifest altogether.

Teeth are universal numbers as strings (`"24"`, 1-32). The page has a by-tooth view, so tag
every x-ray and photo with the teeth it shows. When the numbers are read off the image rather
than written on it, say so in the record's `notes`.

Categories: `report`, `clinical-notes`, `perio-chart`, `imaging`, `treatment-plan`, `consent`,
`prescription`, `visit-slip`, `lab`, `insurance`, `registration`, `other`.

The checks: provider and record ids are unique, every provider and record a visit names
exists, every `key_records` id is a record that isn't `private`, and no `file` is absolute
or uses `..`.

## Adding records from another dentist

1. Put their files in `input/dental/`. A subfolder per dentist is fine (`input/dental/qadeer/...`).
2. Add them to `records.json`: the provider, a visit per appointment, a record per file. Read
   each file and write the visit summaries and clinical notes from it. Update `overview`
   (the key dates especially, and `reason` and `key_records` for whoever's next), `tooth_status` and `updated`. Look for identifiers like a
   social security number in scanned headers: that file goes `private`, with its text typed
   into the visits instead.
3. Sync: `python pi/scripts/sync_dental.py` from the repo root (on the home network, or
   `--host tyler@fart-pi.taila4ff35.ts.net` over Tailscale). It checks every listed file
   exists before sending anything.
4. Reload the page. The manifest is read fresh on every request, so there's no restart.

Files in the folder that the manifest doesn't list never leave the laptop.

## Sync script

`pi/scripts/sync_dental.py` sends `records.json` and every file it lists as one tar over
one ssh connection. On the Pi it unpacks into `~/.dental-incoming` (`/mnt/ssd` itself is
root's), and only once that worked empties `/mnt/ssd/dental` and copies the new set in.
Docker makes `/mnt/ssd/dental` as root the first time the backend starts. The script hands it
to the ssh user with `sudo -n` the first time, then sets it to 700. A dropped connection leaves the
old copy alone. The live folder is refilled rather than replaced because the container's
bind mount points at that exact directory. Files the manifest no longer lists are gone from
the Pi afterwards. Running it again changes nothing.

## Share links

Made on the page itself, signed in as the admin ("Share links", at the bottom): who it's for
and how many days it works (1-365, default 30). The link is
`https://tyler-schwenk.com/dental#share=<token>`. The token is in the hash, so browsers never
send it to a server or put it in a referrer.

- A link sees everything except records marked `private`.
- The token is shown once. Only its sha256 is stored (`dental_share_links`), so a leaked
  database doesn't leak working links.
- The list shows when each link was last opened (updated at most every 5 minutes).
- "Turn off" deletes the link and it stops working straight away. An expired link stops
  working at its expiry and stays in the list until deleted.

## Backend

| File | What it does |
|------|--------------|
| `app/routers/dental.py` | The endpoints and `require_dental_viewer` (admin JWT, or a live share link in `X-Dental-Share`) |
| `app/dental_records.py` | Reads and validates the manifest, finds a record's file, builds the zip with its `README.txt` summary |
| `app/schemas/dental.py` | The manifest's schema and the share link shapes |
| `app/models/dental.py` | `DentalShareLink` |

Endpoints and auth are in `pi/docs/api.md` ("Dental records"). Files are sent with
`Cache-Control: private, no-store`.

## Deploying

The backend needs the SSD mount (`${MEDIA_ROOT}/dental:/app/dental:ro` in
`docker-compose.yml`) and makes the `dental_share_links` table itself on startup. After
pulling: `docker compose up -d --build` in `pi/services/website-backend/`, then run the sync
from the laptop.

The `/mnt/ssd/dental` folder isn't in the backups yet (there are none; see
`pi/docs/architecture.md`). The laptop's `input/dental/` is the only other copy, so keep
the originals the dentists sent too.
