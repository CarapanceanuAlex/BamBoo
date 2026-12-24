import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../logic/emojis.dart';
import '../logic/gifs_klipy.dart';
import '../logic/mood_threads.dart';
import '../logic/tiers.dart';
import '../models/message.dart';
import '../models/mood.dart';
import '../models/panda.dart';
import 'earnings.dart';
import 'matches.dart';
import 'pandas.dart';
import 'pending_likes.dart';
import 'session.dart';
import 'spend_ids.dart';
import 'subscription.dart';
import 'user_scope.dart';
import 'wallet.dart';

// What the comment box holds; `text` is as typed, with emoji stand-ins.
typedef CommentDraft = ({
  String text,
  Gif? gif,
  Gift? gift,
  MoodComment? replyingTo,
});

// A send that was taken back, waiting for the comment box to put it back.
// `draft` goes back into the box; `clientId` was sent with `sent`.
typedef FailedComment = ({
  CommentDraft draft,
  CommentDraft sent,
  String clientId,
  String message,
});

// Whether `next` is `sent` once more: any gift after a failed gift is, so it cannot charge twice.
bool _isRetry(CommentDraft sent, CommentDraft next) {
  if (sent.gift != null || next.gift != null) {
    return sent.gift != null && next.gift != null;
  }
  return sent.text.trim() == next.text.trim() &&
      sent.gif?.url == next.gif?.url &&
      sent.replyingTo?.id == next.replyingTo?.id;
}

// Signed photo links last an hour; a feed older than this is read again.
const _linksOld = Duration(minutes: 45);
const _maybePublished =
    'Your post may have been published. Check Bamboon before posting again.';

// The time of day, so a test can let signed photo links grow old.
final clockProvider = Provider<DateTime Function()>((_) => DateTime.now);

enum MoodStatus { loading, ready, error }

@immutable
class PostComments {
  const PostComments({
    this.list = const [],
    this.loaded = false,
    this.loadError = '',
    this.likeError = '',
    this.failed = const [],
  });

  // Newest first.
  final List<MoodComment> list;
  final bool loaded;
  final String loadError;
  final String likeError;
  // Sends taken back and not yet put back in the box, oldest first.
  final List<FailedComment> failed;

  PostComments copyWith({
    List<MoodComment>? list,
    bool? loaded,
    String? loadError,
    String? likeError,
    List<FailedComment>? failed,
  }) => PostComments(
    list: list ?? this.list,
    loaded: loaded ?? this.loaded,
    loadError: loadError ?? this.loadError,
    likeError: likeError ?? this.likeError,
    failed: failed ?? this.failed,
  );
}

@immutable
class Mood {
  const Mood({
    this.posts,
    this.failed = false,
    this.comments = const {},
    this.unlocking = const {},
    this.unlockErrors = const {},
    this.likeFailed = const {},
    this.created = 0,
  });

  // Newest first; null until loaded.
  final List<MoodPost>? posts;
  // The last read failed; posts read before it stay.
  final bool failed;
  final Map<String, PostComments> comments;
  final Set<String> unlocking;
  final Map<String, String> unlockErrors;
  // Posts whose last like did not save.
  final Set<String> likeFailed;
  // Counts up with every post published, so the feed knows to show the first page.
  final int created;

  MoodStatus get status => posts != null
      ? MoodStatus.ready
      : failed
      ? MoodStatus.error
      : MoodStatus.loading;

  Mood copyWith({
    List<MoodPost>? posts,
    bool? failed,
    Map<String, PostComments>? comments,
    Set<String>? unlocking,
    Map<String, String>? unlockErrors,
    Set<String>? likeFailed,
    int? created,
  }) => Mood(
    posts: posts ?? this.posts,
    failed: failed ?? this.failed,
    comments: comments ?? this.comments,
    unlocking: unlocking ?? this.unlocking,
    unlockErrors: unlockErrors ?? this.unlockErrors,
    likeFailed: likeFailed ?? this.likeFailed,
    created: created ?? this.created,
  );
}

// One user's Bamboon feed and the comments opened in it.
class MoodNotifier extends Notifier<Mood> with UserScoped<Mood> {
  // The newest read of the feed; older answers are dropped.
  int _request = 0;
  bool _reading = false;
  // When the feed on screen was asked for.
  DateTime? _readAt;
  // A photo already had the feed read again.
  bool _photoRetried = false;
  // Being deleted or deleted: a list read meanwhile must not bring them back.
  final _deleted = <String>{};
  PendingLikes _postLikes = PendingLikes();
  PendingLikes _commentLikes = PendingLikes();
  // The newest read of each post's comments; older answers are dropped.
  final _reads = <String, int>{};

  @override
  Mood build() {
    _reading = false;
    _readAt = null;
    _photoRetried = false;
    _deleted.clear();
    _postLikes = PendingLikes();
    _commentLikes = PendingLikes();
    if (watchUser() != null) {
      _load();
      // A plan opens or closes locked posts; a block changes the comment counts.
      ref.listen(planProvider.select((plan) => plan.tier), (_, _) => _load());
      // A new list of blocks, and again once the server has taken one.
      ref.listen(
        matchesProvider.select(
          (m) =>
              '${m.blocksSaved} ${(m.blockedIds.toList()..sort()).join(',')}',
        ),
        (_, _) => _load(),
      );
    }
    return const Mood();
  }

  ApiClient get _api => ref.read(apiClientProvider);
  WalletNotifier get _wallet => ref.read(walletStoreProvider.notifier);

  void _remember(Iterable<Panda?> pandas) =>
      ref.read(pandasProvider.notifier).remember(pandas.nonNulls);

  Future<void> reload() {
    state = state.copyWith(failed: false);
    return _load();
  }

  bool get _linksAreOld {
    final read = _readAt;
    return read != null &&
        ref.read(clockProvider)().difference(read) > _linksOld;
  }

  // For when the feed comes back on screen.
  Future<void> refreshIfOld() async {
    if (_linksAreOld && !_reading) await _load();
  }

  // A photo did not load: its link may have run out, so read once for new ones. No loop: a link
  // that was just read is not asked for again.
  Future<void> photoFailed() async {
    if (_reading || (_photoRetried && !_linksAreOld)) return;
    await retryPhoto();
  }

  Future<void> retryPhoto() {
    _photoRetried = true;
    return _load(forPhoto: true);
  }

  Future<void> _load({bool forPhoto = false}) async {
    final current = guard();
    final request = ++_request;
    final mark = _postLikes.mark;
    final at = ref.read(clockProvider)();
    _reading = true;
    if (!forPhoto) _photoRetried = false;
    try {
      final posts = await _api.listMoodPosts(await token());
      if (!current() || request != _request) return;
      _reading = false;
      _readAt = at;
      _remember([for (final post in posts) post.panda]);
      state = state.copyWith(
        failed: false,
        posts: [
          for (final post in posts)
            if (!_deleted.contains(post.id))
              post.liked(_postLikes.shown(post.id, mark) ?? post.likedByMe),
        ],
      );
    } catch (error) {
      debugPrint('Could not load the feed: ${error.runtimeType}');
      if (!current() || request != _request) return;
      _reading = false;
      state = state.copyWith(failed: true);
    }
  }

  MoodPost? _post(String id) =>
      state.posts?.where((p) => p.id == id).firstOrNull;

  void _patch(String id, MoodPost Function(MoodPost) change) {
    final posts = state.posts;
    if (posts == null) return;
    state = state.copyWith(
      posts: [for (final post in posts) post.id == id ? change(post) : post],
    );
  }

  // Shows at once; taken back when it cannot be saved.
  Future<void> toggleLike(String id) async {
    final post = _post(id);
    if (post == null) return;
    final liked = !post.likedByMe;
    final current = guard();
    _patch(id, (p) => p.liked(liked));
    if (state.likeFailed.contains(id)) {
      state = state.copyWith(likeFailed: {...state.likeFailed}..remove(id));
    }
    final back = await _postLikes.set(id, liked, () async {
      final access = await token();
      if (current()) await _api.setMoodPostLiked(id, liked, access);
    });
    if (back == null || !current()) return;
    _patch(id, (p) => p.liked(back));
    state = state.copyWith(likeFailed: {...state.likeFailed, id});
  }

  // Never throws: a refusal stays in the state.
  Future<void> unlock(String id) async {
    if (state.unlocking.contains(id)) return;
    final current = guard();
    state = state.copyWith(
      unlocking: {...state.unlocking, id},
      unlockErrors: {...state.unlockErrors}..remove(id),
    );
    try {
      await _wallet.unlockPost(id);
      // The post is read again for its photo.
      if (current()) await _load();
    } catch (error) {
      if (!current()) return;
      // The coins may be gone: show the real balance, and the post if it opened.
      if (isUnclear(error)) await Future.wait([_wallet.refresh(), _load()]);
      if (!current()) return;
      state = state.copyWith(
        unlockErrors: {
          ...state.unlockErrors,
          id: userMessage(error, 'Could not unlock this post. Try again.'),
        },
      );
    } finally {
      if (current()) {
        state = state.copyWith(unlocking: {...state.unlocking}..remove(id));
      }
    }
  }

  // Publishes a post of mine; it becomes the first page. Throws the ApiError.
  Future<void> createPost(
    Uint8List photo, {
    required String caption,
    int? coinPrice,
    TierId? requiredTier,
  }) async {
    final current = guard();
    // Outside the try: without a token nothing was sent.
    final access = await token();
    final MoodPost created;
    try {
      created = await _api.createMoodPost(
        photo,
        access,
        caption: caption,
        coinPrice: coinPrice,
        requiredTier: requiredTier,
      );
    } catch (error) {
      // A 401 is refused before anything is stored.
      if (!isUnclear(error) || (error is ApiError && error.status == 401)) {
        rethrow;
      }
      // It may have been published all the same.
      if (current()) {
        _load();
        ref.invalidate(earningsProvider);
      }
      throw const ApiError(_maybePublished);
    }
    if (!current()) return;
    ref.invalidate(earningsProvider);
    final posts = state.posts;
    state = state.copyWith(
      posts: posts == null ? null : [created, ...posts],
      created: state.created + 1,
    );
    // Without a list, or with one on its way that may not hold it, read again.
    if (posts == null || _reading) _load();
  }

  // Disappears at once; comes back, and throws the ApiError, when the server refuses.
  Future<void> deletePost(String id) async {
    final posts = state.posts;
    final index = posts?.indexWhere((p) => p.id == id) ?? -1;
    if (posts == null || index < 0) return;
    final removed = posts[index];
    final current = guard();
    _deleted.add(id);
    state = state.copyWith(posts: [...posts]..removeAt(index));
    try {
      await _api.deleteMoodPost(id, await token());
      if (current()) ref.invalidate(earningsProvider);
    } catch (error) {
      // A 404 means it is already gone.
      if (error is ApiError && error.status == 404) return;
      if (current()) {
        _deleted.remove(id);
        final now = [...?state.posts];
        if (!now.any((p) => p.id == id)) {
          now.insert(index.clamp(0, now.length), removed);
        }
        state = state.copyWith(posts: now);
        if (isUnclear(error)) _load();
      }
      rethrow;
    }
  }

  PostComments _thread(String postId) =>
      state.comments[postId] ?? const PostComments();

  void _setThread(String postId, PostComments thread) =>
      state = state.copyWith(comments: {...state.comments, postId: thread});

  // Loads a post's comments, or quietly reads them again. Never throws.
  Future<void> loadComments(String postId) async {
    final current = guard();
    if (_thread(postId).loadError.isNotEmpty) {
      _setThread(postId, _thread(postId).copyWith(loadError: ''));
    }
    final mark = _commentLikes.mark;
    final read = (_reads[postId] ?? 0) + 1;
    _reads[postId] = read;
    bool latest() => current() && _reads[postId] == read;
    try {
      final list = await _api.listMoodComments(postId, await token());
      if (!latest()) return;
      _remember([for (final comment in list) comment.author]);
      final ids = {for (final comment in list) comment.id};
      final thread = _thread(postId);
      final merged = [
        // Sent after this read started: kept, so none vanishes.
        ...thread.list.where((c) => c.mine && !ids.contains(c.id)),
        for (final c in list)
          c.liked(_commentLikes.shown(c.id, mark) ?? c.likedByMe),
      ];
      _setThread(
        postId,
        thread.copyWith(loaded: true, loadError: '', list: merged),
      );
      // The comments are the fresher count, also after a send with no clear answer.
      final blocked = ref.read(matchesProvider).blockedIds;
      final count = merged.where((c) => !blocked.contains(c.authorId)).length;
      _patch(postId, (post) => post.copyWith(commentCount: count));
    } catch (error) {
      if (!latest()) return;
      _setThread(
        postId,
        _thread(postId).copyWith(
          loadError: userMessage(error, 'Comments could not be loaded.'),
        ),
      );
    }
  }

  void _count(String postId, int by) => _patch(
    postId,
    (post) => post.copyWith(commentCount: post.commentCount + by),
  );

  // Appears at once. Never throws: a failed send leaves its draft in the thread. `retryOf` is the
  // failed one the box took this draft from.
  Future<void> addComment(
    String postId,
    CommentDraft draft, {
    FailedComment? retryOf,
  }) async {
    final text = standInsToTokens(draft.text.trim());
    final target = draft.replyingTo;
    final current = guard();
    final retry = retryOf != null && _isRetry(retryOf.sent, draft);
    final clientId = retry ? retryOf.clientId : newClientId();
    final local = MoodComment(
      id: '${MoodComment.localPrefix}$clientId',
      postId: postId,
      authorId: ownId,
      text: text,
      createdAt: DateTime.now(),
      gif: draft.gif,
      gift: draft.gift,
      parentId: target == null ? null : threadParentId(target),
      replyToAuthorId: target?.authorId,
    );
    _setThread(
      postId,
      _thread(postId).copyWith(list: [local, ..._thread(postId).list]),
    );
    _count(postId, 1);
    try {
      final saved = await _api.addMoodComment(
        postId,
        await token(),
        clientId: clientId,
        text: text,
        gif: draft.gif,
        gift: draft.gift,
        replyTo: target?.id,
      );
      if (!current()) return;
      final list = _thread(postId).list;
      // The server answered with the earlier send: what was changed since is not posted.
      final gift = draft.gift;
      final words =
          retry &&
          gift != null &&
          (saved.text != text ||
              saved.gif?.url != draft.gif?.url ||
              saved.replyToAuthorId != target?.authorId);
      final changed =
          words ||
          (retry &&
              gift != null &&
              (saved.gift?.kind != gift.kind ||
                  saved.gift?.count != gift.count));
      // Its words come back without the gift; a changed gift alone is only said.
      final CommentDraft back = (
        text: words ? draft.text : '',
        gif: words ? draft.gif : null,
        gift: null,
        replyingTo: words ? target : null,
      );
      // A read that finished first may already hold it.
      final known = list.any((c) => c.id == saved.id);
      _setThread(
        postId,
        _thread(postId).copyWith(
          list: [
            for (final c in list)
              if (c.id != local.id) c else if (!known) saved,
          ],
          failed: changed
              ? [
                  ..._thread(postId).failed,
                  (
                    draft: back,
                    sent: back,
                    clientId: newClientId(),
                    message: 'Your earlier comment with this gift was posted.',
                  ),
                ]
              : null,
        ),
      );
      // A read brought it first and counted it.
      if (known) _count(postId, -1);
    } catch (error) {
      if (!current()) return;
      _setThread(
        postId,
        _thread(postId).copyWith(
          list: [..._thread(postId).list.where((c) => c.id != local.id)],
          failed: [
            ..._thread(postId).failed,
            (
              draft: draft,
              sent: draft,
              clientId: clientId,
              message: userMessage(
                error,
                'Could not post your comment. Try again.',
              ),
            ),
          ],
        ),
      );
      _count(postId, -1);
      // It may be there all the same.
      if (isUnclear(error)) loadComments(postId);
    } finally {
      // The server took the gift from the wallet, or refused it: show the real count.
      if (draft.gift != null && current()) _wallet.refresh();
    }
  }

  // A restored draft its box closed on, unsent: first in line again.
  void keepDraft(String postId, FailedComment draft) => _setThread(
    postId,
    _thread(postId).copyWith(failed: [draft, ..._thread(postId).failed]),
  );

  // The comment box took the oldest draft back.
  void takeFailed(String postId) => _setThread(
    postId,
    _thread(postId).copyWith(failed: _thread(postId).failed.sublist(1)),
  );

  Future<void> toggleCommentLike(String postId, String commentId) async {
    final comment = _thread(postId).list
        .where((c) => c.id == commentId)
        .firstOrNull;
    if (comment == null || comment.local) return;
    final liked = !comment.likedByMe;
    final current = guard();
    void show(bool on, String error) => _setThread(
      postId,
      _thread(postId).copyWith(
        likeError: error,
        list: [
          for (final c in _thread(postId).list)
            c.id == commentId ? c.liked(on) : c,
        ],
      ),
    );
    show(liked, '');
    final back = await _commentLikes.set(commentId, liked, () async {
      final access = await token();
      if (current()) {
        await _api.setMoodCommentLiked(commentId, liked, access);
      }
    });
    if (back != null && current()) show(back, 'Could not save your like.');
  }
}

final moodProvider = NotifierProvider<MoodNotifier, Mood>(MoodNotifier.new);

Set<String> _blocked(Ref ref) =>
    ref.watch(matchesProvider.select((m) => m.blockedIds));

// The feed without blocked pandas' posts.
final moodPostsProvider = Provider<List<MoodPost>>((ref) {
  final posts = ref.watch(moodProvider.select((m) => m.posts));
  final blocked = _blocked(ref);
  return [...?posts?.where((post) => !blocked.contains(post.pandaId))];
});

// A post's comments without blocked pandas' ones.
final moodCommentsProvider = Provider.family<PostComments, String>((
  ref,
  postId,
) {
  final thread =
      ref.watch(moodProvider.select((m) => m.comments[postId])) ??
      const PostComments();
  final blocked = _blocked(ref);
  return thread.copyWith(
    list: [...thread.list.where((c) => !blocked.contains(c.authorId))],
  );
});

typedef PostCreator = ({
  String name,
  List<Photo> photos,
  TierId? tier,
  bool mine,
});

// Who made a post or comment: you for your own (profile photo, name and plan).
final postCreatorProvider = Provider.family<PostCreator?, String>((ref, id) {
  if (id == ownId) {
    final profile = ref.watch(sessionProvider.select((s) => s.user?.profile));
    final tier = ref.watch(planProvider.select((p) => p.tier));
    return (
      name: profile?.name ?? 'You',
      photos: profile?.photos ?? const <Photo>[],
      tier: tier == TierId.free ? null : tier,
      mine: true,
    );
  }
  final panda = ref.watch(pandasProvider.select((all) => all[id]));
  return panda == null
      ? null
      : (name: panda.name, photos: panda.photos, tier: panda.tier, mine: false);
});
