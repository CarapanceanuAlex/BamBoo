// The one list of interests; profiles and filters store ids from here. Same list as expo/src/interests.ts.
typedef Interest = ({String id, String label, String category});

const minInterests = 3;
const maxInterests = 5;

const interestCategories = [
  'Food',
  'Outdoors',
  'Chill',
  'Social',
  'Creative',
  'Sport',
];

const List<Interest> interests = [
  (id: 'tea', label: 'Tea', category: 'Food'),
  (id: 'cooking', label: 'Cooking', category: 'Food'),
  (id: 'baking', label: 'Baking', category: 'Food'),
  (id: 'snacks', label: 'Snacks', category: 'Food'),
  (id: 'fruit', label: 'Fruit', category: 'Food'),
  (id: 'coffee', label: 'Coffee', category: 'Food'),
  (id: 'dumplings', label: 'Dumplings', category: 'Food'),
  (id: 'hiking', label: 'Hiking', category: 'Outdoors'),
  (id: 'climbing', label: 'Tree climbing', category: 'Outdoors'),
  (id: 'gardening', label: 'Gardening', category: 'Outdoors'),
  (id: 'stargazing', label: 'Stargazing', category: 'Outdoors'),
  (id: 'travel', label: 'Travel', category: 'Outdoors'),
  (id: 'camping', label: 'Camping', category: 'Outdoors'),
  (id: 'photography', label: 'Photography', category: 'Outdoors'),
  (id: 'naps', label: 'Naps', category: 'Chill'),
  (id: 'books', label: 'Books', category: 'Chill'),
  (id: 'yoga', label: 'Yoga', category: 'Chill'),
  (id: 'cats', label: 'Cats', category: 'Chill'),
  (id: 'puzzles', label: 'Puzzles', category: 'Chill'),
  (id: 'board-games', label: 'Board games', category: 'Chill'),
  (id: 'knitting', label: 'Knitting', category: 'Chill'),
  (id: 'gossip', label: 'Gossip', category: 'Social'),
  (id: 'dancing', label: 'Dancing', category: 'Social'),
  (id: 'karaoke', label: 'Karaoke', category: 'Social'),
  (id: 'pranks', label: 'Pranks', category: 'Social'),
  (id: 'festivals', label: 'Lantern festivals', category: 'Social'),
  (id: 'volunteering', label: 'Volunteering', category: 'Social'),
  (id: 'languages', label: 'Languages', category: 'Social'),
  (id: 'calligraphy', label: 'Calligraphy', category: 'Creative'),
  (id: 'sumi-e', label: 'Sumi-e ink', category: 'Creative'),
  (id: 'poetry', label: 'Poetry', category: 'Creative'),
  (id: 'music', label: 'Music', category: 'Creative'),
  (id: 'drums', label: 'Drums', category: 'Creative'),
  (id: 'pottery', label: 'Pottery', category: 'Creative'),
  (id: 'theatre', label: 'Theatre', category: 'Creative'),
  (id: 'running', label: 'Running', category: 'Sport'),
  (id: 'swimming', label: 'Swimming', category: 'Sport'),
  (id: 'cycling', label: 'Cycling', category: 'Sport'),
  (id: 'tai-chi', label: 'Tai chi', category: 'Sport'),
  (id: 'badminton', label: 'Badminton', category: 'Sport'),
  (id: 'gym', label: 'Gym', category: 'Sport'),
];

final _byId = {for (final interest in interests) interest.id: interest};

// Unknown ids (stale data) are skipped rather than shown raw.
List<Interest> getInterests(List<String> ids) => [
  for (final id in ids) ?_byId[id],
];

// Interests both sides picked come first; the rest keep their order.
List<String> sharedFirst(List<String> ids, List<String> mine) => [
  ...ids.where(mine.contains),
  ...ids.where((id) => !mine.contains(id)),
];

List<String> interestLabels(List<String> ids) => [
  for (final interest in getInterests(ids)) interest.label,
];
