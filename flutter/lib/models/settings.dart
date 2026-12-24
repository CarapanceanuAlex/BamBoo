// The on/off settings. Each name is the backend's JSON field.
enum PrivacyKey {
  showDistance('Show my distance', 'Others see how far away you are.'),
  showStatus(
    'Show my Notes status to matches',
    'Your note appears for the pandas you matched with.',
  ),
  paused(
    'Pause my profile',
    'Hidden from Discover. You can still chat with matches.',
  );

  const PrivacyKey(this.label, this.description);

  final String label;
  final String description;
}

enum NotificationKey {
  newMatches('New matches'),
  messages('Messages'),
  superLikes('Super-likes'),
  earnings('Earnings');

  const NotificationKey(this.label);

  final String label;
}
