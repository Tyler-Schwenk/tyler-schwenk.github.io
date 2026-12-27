import { createStore, useStore } from "~/lib/store";
import { readSaved, save } from "~/lib/storage";

const BLOCKS_KEY = "den-blocks";

export type Blocked = { authorId: string; name: string };

/** people this phone doesn't want to see. it stays on the phone, so the other person never knows. */
const blocks = createStore<{ people: Blocked[] }>({ people: [] });

export async function loadBlocks(): Promise<void> {
  const people = await readSaved<Blocked[]>(BLOCKS_KEY);
  if (people) blocks.setState({ people });
}

function setPeople(people: Blocked[]): void {
  blocks.setState({ people });
  save(BLOCKS_KEY, people);
}

export function block(person: Blocked): void {
  const others = blocks.getState().people.filter((other) => other.authorId !== person.authorId);
  setPeople([...others, person]);
}

export function unblock(authorId: string): void {
  setPeople(blocks.getState().people.filter((person) => person.authorId !== authorId));
}

export function useBlocks(): Blocked[] {
  return useStore(blocks, (state) => state.people);
}

/** leaves out anything from someone blocked. works on messages, people and their stays alike. */
export function withoutBlocked<T extends { author_id?: string | null }>(items: T[], blocked: Blocked[]): T[] {
  if (blocked.length === 0) return items;
  const ids = new Set(blocked.map((person) => person.authorId));
  return items.filter((item) => !item.author_id || !ids.has(item.author_id));
}
