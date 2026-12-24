import '../models/mood.dart';
import '../models/panda.dart';

typedef Thread = ({MoodComment comment, List<MoodComment> replies});

// Top-level comments keep the order they come in (newest first); replies sit under their parent,
// oldest first, one level deep. A reply whose parent is missing (hidden, blocked) is left out.
List<Thread> buildThreads(List<MoodComment> comments) {
  final replies = <String, List<MoodComment>>{};
  for (final comment in comments) {
    if (comment.parentId case final parent?) {
      (replies[parent] ??= []).add(comment);
    }
  }
  return [
    for (final comment in comments)
      if (comment.parentId == null)
        (
          comment: comment,
          replies: [...?replies[comment.id]]
            ..sort((a, b) => a.createdAt.compareTo(b.createdAt)),
        ),
  ];
}

// Replying to a reply attaches to the top-level comment above it.
String threadParentId(MoodComment tapped) => tapped.parentId ?? tapped.id;

sealed class ThreadRow {
  const ThreadRow();
}

class CommentThreadRow extends ThreadRow {
  const CommentThreadRow(this.comment, {this.reply = false});

  final MoodComment comment;
  final bool reply;
}

class ToggleThreadRow extends ThreadRow {
  const ToggleThreadRow(
    this.parentId, {
    required this.count,
    required this.open,
  });

  final String parentId;
  final int count;
  final bool open;
}

// Each thread's replies stay behind a "View N replies" row until its parent id is in `expanded`.
List<ThreadRow> threadRows(List<Thread> threads, Set<String> expanded) => [
  for (final (:comment, :replies) in threads) ...[
    CommentThreadRow(comment),
    if (replies.isNotEmpty) ...[
      ToggleThreadRow(
        comment.id,
        count: replies.length,
        open: expanded.contains(comment.id),
      ),
      if (expanded.contains(comment.id))
        for (final reply in replies) CommentThreadRow(reply, reply: true),
    ],
  ],
];

String toggleLabel(int count, bool open) =>
    open ? 'Hide replies' : 'View $count ${count == 1 ? 'reply' : 'replies'}';

// "you" for yourself (`capital` for the start of a sentence or a row), else the panda's name.
String authorName(
  String authorId,
  Map<String, Panda> pandas, {
  bool capital = false,
}) => authorId == ownId
    ? (capital ? 'You' : 'you')
    : pandas[authorId]?.name ?? 'someone';
