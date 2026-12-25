import { SpendIds } from "./spendIds";

const lost = new Error("lost answer");
const refused = new Error("refused");
const isUnclear = (error: unknown) => error === lost;

// Spends once and gives back the id it was sent with.
async function idOf(ids: SpendIds, key: string, error?: Error) {
  let sent = "";
  await ids
    .spend(
      key,
      async (id) => {
        sent = id;
        if (error) throw error;
      },
      isUnclear,
    )
    .catch(() => {});
  return sent;
}

describe("SpendIds", () => {
  it("reuses the id only while the outcome is unclear", async () => {
    const ids = new SpendIds();
    const first = await idOf(ids, "undo1", lost);
    expect(await idOf(ids, "undo5")).not.toBe(first);
    expect(await idOf(ids, "undo1", refused)).toBe(first);
    expect(await idOf(ids, "undo1")).not.toBe(first);
  });

  it("forgets unclear ids when the user changes", async () => {
    const ids = new SpendIds();
    const first = await idOf(ids, "undo1", lost);
    ids.clear();
    expect(await idOf(ids, "undo1")).not.toBe(first);
  });
});
