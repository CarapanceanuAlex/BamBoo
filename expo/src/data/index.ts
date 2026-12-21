import type { Panda } from "../types";

// Red pandas are impostors posing as giant pandas; the report flow checks this.
export const isImpostor = (panda: Pick<Panda, "species">) =>
  panda.species === "red";

// Profiles the backend sent (discover, matches, blocks, likes), so screens that only know an id can show real people.
const remembered = new Map<string, Panda>();

export function rememberPandas(list: Panda[]) {
  for (const panda of list) remembered.set(panda.id, panda);
}

// On sign-out or a user switch: distances and visibility were the last viewer's.
export function forgetPandas() {
  remembered.clear();
}

export function getPandaById(id: string): Panda | undefined {
  return remembered.get(id);
}
