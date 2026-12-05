// The report flow's categories and their specific reasons, in one place (also the reasons the api stores).
export const impostorReason = "Impostor (not a giant panda)";

export const maxReportDetails = 500;

export type ReportCategory =
  "chat" | "profile" | "offsite" | "impostor" | "notInterested";

export const reportCategories: { id: ReportCategory; label: string }[] = [
  { id: "chat", label: "Something they said in chat" },
  { id: "profile", label: "Something on their profile" },
  { id: "offsite", label: "Something that happened off BamBoo" },
  { id: "impostor", label: "They're not a giant panda" },
  { id: "notInterested", label: "I'm just not interested" },
];

// "I'm just not interested" has no reasons: blocking is enough, nothing is reported.
export const reasonsByCategory: Record<ReportCategory, string[]> = {
  chat: ["Harassment", "Spam or scams", "Inappropriate messages", "Other"],
  profile: ["Fake profile", "Inappropriate photos", "Other"],
  offsite: ["Harassment", "Safety concern", "Other"],
  impostor: [impostorReason],
  notInterested: [],
};

export const categoryLabel = (id: ReportCategory) =>
  reportCategories.find((c) => c.id === id)?.label ?? "";
