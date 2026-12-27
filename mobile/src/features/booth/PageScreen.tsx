import { useState } from "react";
import {
  DJ_GUEST_BIO_MAX_LENGTH,
  DJ_GUEST_LINK_LABEL_MAX_LENGTH,
  DJ_GUEST_LINK_URL_MAX_LENGTH,
  DJ_GUEST_MAX_LINKS,
  DJ_GUEST_ME_PATH,
  DJ_GUEST_NAME_MAX_LENGTH,
  djOwnPhotoUrl,
  type DjGuestLink,
  type DjGuestMe,
} from "@/app/opium-den/djApi";
import { draftBody, draftFrom, draftProblem, type PageDraft } from "@/components/opium-den/djPageDraft";
import { queryClient } from "~/api/queries";
import { useAction } from "~/lib/useAction";
import { useKeepEdits } from "~/lib/useKeepEdits";
import { adoptDj, authedRequest } from "~/session/session";
import { Button, TextButton } from "~/ui/Button";
import { Card, Notice, Section } from "~/ui/blocks";
import { Field } from "~/ui/Field";
import { Screen } from "~/ui/Screen";
import { Text } from "~/ui/Text";
import { CoverEditor } from "./CoverEditor";
import { WithDj } from "./WithDj";

const PHOTO_PATH = `${DJ_GUEST_ME_PATH}/photo`;
const EMPTY_LINK: DjGuestLink = { label: "", url: "" };

/** their dj account as it just came back, and everywhere it shows. */
function adoptPage(dj: DjGuestMe): void {
  adoptDj(dj);
  queryClient.invalidateQueries({ queryKey: ["artists"] });
  queryClient.invalidateQueries({ queryKey: ["artist"] });
}

async function changePhoto(form: FormData | null): Promise<void> {
  if (form) adoptPage(await authedRequest<DjGuestMe>(PHOTO_PATH, "couldn't upload your photo", { method: "PUT", form }));
  else adoptPage(await authedRequest<DjGuestMe>(PHOTO_PATH, "couldn't remove your photo", { method: "DELETE" }));
}

function Links({ links, onChange }: { links: DjGuestLink[]; onChange: (links: DjGuestLink[]) => void }) {
  const edit = (index: number, change: Partial<DjGuestLink>) => onChange(links.map((link, i) => (i === index ? { ...link, ...change } : link)));
  return (
    <Section name="Links">
      <Text variant="small" tone="muted">
        SoundCloud, Instagram, wherever people can find you. Leave the name blank to use the site&apos;s.
      </Text>
      {links.map((link, index) => (
        <Card key={index}>
          <Field label="Address" value={link.url} onChangeText={(url) => edit(index, { url })} placeholder="soundcloud.com/you" maxLength={DJ_GUEST_LINK_URL_MAX_LENGTH} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Field label="Name (optional)" value={link.label} onChangeText={(label) => edit(index, { label })} placeholder="SoundCloud" maxLength={DJ_GUEST_LINK_LABEL_MAX_LENGTH} />
          <TextButton label="remove" accessibilityLabel={`Remove link ${index + 1}`} tone="muted" onPress={() => onChange(links.filter((_, i) => i !== index))} />
        </Card>
      ))}
      {links.length < DJ_GUEST_MAX_LINKS && <Button label="Add a link" icon="plus" onPress={() => onChange([...links, EMPTY_LINK])} />}
    </Section>
  );
}

function PageForm({ dj }: { dj: DjGuestMe }) {
  const [draft, setDraft] = useState<PageDraft>(() => draftFrom(dj));
  const [tried, setTried] = useState(false);
  const { busy, run, notice } = useAction();
  const problem = draftProblem(draft);
  const changed = JSON.stringify(draftBody(draft)) !== JSON.stringify(draftBody(draftFrom(dj)));
  useKeepEdits(changed);
  const update = (change: Partial<PageDraft>) => setDraft({ ...draft, ...change });
  const save = async () => {
    setTried(true);
    if (problem) return;
    await run(
      async () => {
        const saved = await authedRequest<DjGuestMe>(DJ_GUEST_ME_PATH, "couldn't save your page", { method: "PATCH", json: draftBody(draft) });
        adoptPage(saved);
        setDraft(draftFrom(saved));
        setTried(false);
      },
      dj.is_waiting ? "Saved. It shows once Tyler lets you in." : "Saved. It's live on your page."
    );
  };
  return (
    <Screen>
      <Text tone="muted">{dj.is_waiting ? "Everything here is public once Tyler lets you in." : "Everything here is public."}</Text>
      <CoverEditor uri={djOwnPhotoUrl(dj)} what="photo" hint="On your page, and on your sets without a cover. Saves straight away." onChange={changePhoto} />
      <Field label="DJ name" value={draft.name} onChangeText={(name) => update({ name })} maxLength={DJ_GUEST_NAME_MAX_LENGTH} autoCorrect={false} />
      <Field label="About you" value={draft.bio} onChangeText={(bio) => update({ bio })} placeholder="On your page, and under your sets' descriptions." multiline maxLength={DJ_GUEST_BIO_MAX_LENGTH} />
      <Links links={draft.links} onChange={(links) => update({ links })} />
      {tried && <Notice text={problem} bad />}
      <Notice {...notice} />
      <Button label="Save" filled busy={busy} disabled={!changed} onPress={save} />
    </Screen>
  );
}

/** a dj's public page, as they edit it. */
export function PageScreen() {
  return <WithDj>{(dj) => <PageForm dj={dj} />}</WithDj>;
}
