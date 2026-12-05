import {
  categoryLabel,
  impostorReason,
  reasonsByCategory,
  reportCategories,
} from "./reports";

describe("report reasons", () => {
  it("has an entry for every category", () => {
    for (const { id } of reportCategories) {
      expect(reasonsByCategory[id]).toBeDefined();
    }
  });

  it("keeps the impostor reason exact and alone", () => {
    expect(reasonsByCategory.impostor).toEqual([impostorReason]);
    expect(impostorReason).toBe("Impostor (not a giant panda)");
  });

  it("reports nothing for not interested", () => {
    expect(reasonsByCategory.notInterested).toEqual([]);
  });

  it("ends the open lists with Other", () => {
    for (const id of ["chat", "profile", "offsite"] as const) {
      expect(reasonsByCategory[id].at(-1)).toBe("Other");
    }
  });

  it("labels categories", () => {
    expect(categoryLabel("chat")).toBe("Something they said in chat");
  });
});
