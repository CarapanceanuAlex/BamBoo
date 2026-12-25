// The report flow's categories and reasons; the backend stores exactly these reasons.
const impostorReason = 'Impostor (not a giant panda)';

const maxReportDetails = 500;

enum ReportCategory {
  chat('Something they said in chat', [
    'Harassment',
    'Spam or scams',
    'Inappropriate messages',
    'Other',
  ]),
  profile('Something on their profile', [
    'Fake profile',
    'Inappropriate photos',
    'Other',
  ]),
  offsite('Something that happened off BamBoo', [
    'Harassment',
    'Safety concern',
    'Other',
  ]),
  impostor("They're not a giant panda", [impostorReason]),
  // Blocking is enough: nothing is reported.
  notInterested("I'm just not interested", []);

  const ReportCategory(this.label, this.reasons);

  final String label;
  final List<String> reasons;
}
