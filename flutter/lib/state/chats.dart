import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../logic/chat_photos.dart';
import '../logic/gifs_klipy.dart';
import '../logic/match_sync.dart';
import '../models/message.dart';
import '../models/panda.dart';
import 'matches.dart';
import 'pandas.dart';
import 'session.dart';
import 'user_scope.dart';
import 'wallet.dart';

@immutable
class Chat {
  const Chat({
    this.messages = const [],
    this.loaded = false,
    this.loadFailed = false,
    this.typing = false,
    this.replyFailed = false,
  });

  // Oldest first.
  final List<Message> messages;
  final bool loaded;
  final bool loadFailed;
  // An AI panda's reply is pending.
  final bool typing;
  final bool replyFailed;

  Chat copyWith({
    List<Message>? messages,
    bool? loaded,
    bool? loadFailed,
    bool? typing,
    bool? replyFailed,
  }) => Chat(
    messages: messages ?? this.messages,
    loaded: loaded ?? this.loaded,
    loadFailed: loadFailed ?? this.loadFailed,
    typing: typing ?? this.typing,
    replyFailed: replyFailed ?? this.replyFailed,
  );
}

// One user's chats by match id, loaded when opened.
class ChatsNotifier extends Notifier<Map<String, Chat>>
    with UserScoped<Map<String, Chat>> {
  final _fetching = <String, Future<void>>{};
  // Latest reply request per match: only it drives the typing and failure state.
  final _replies = <String, int>{};
  int _sequence = 0;

  @override
  Map<String, Chat> build() {
    watchUser();
    _fetching.clear();
    _replies.clear();
    return const {};
  }

  ApiClient get _api => ref.read(apiClientProvider);
  MatchesNotifier get _matches => ref.read(matchesProvider.notifier);
  String? get _userId => ref.read(sessionProvider).user?.id;

  Chat _chat(String matchId) => state[matchId] ?? const Chat();

  void _set(String matchId, Chat chat) => state = {...state, matchId: chat};

  // The whole chat again: fresh photo links and read receipts.
  Future<void> open(String matchId) => _fetch(matchId, full: true);

  // Only what is new. Never overlaps.
  Future<void> poll(String matchId) =>
      _fetch(matchId, full: !_chat(matchId).loaded);

  Future<void> _fetch(String matchId, {required bool full}) {
    if (_matches.isOpen(matchId) && _matches.owesRead(matchId)) {
      _matches.markRead(matchId);
    }
    final running = _fetching[matchId];
    if (running != null) return running;
    late final Future<void> next;
    next = _read(matchId, full: full).whenComplete(() {
      if (identical(_fetching[matchId], next)) _fetching.remove(matchId);
    });
    return _fetching[matchId] = next;
  }

  Future<void> _read(String matchId, {required bool full}) async {
    final userId = _userId;
    if (userId == null) return;
    final current = guard();
    if (_chat(matchId).loadFailed) {
      _set(matchId, _chat(matchId).copyWith(loadFailed: false));
    }
    try {
      final incoming = await _api.listMessages(
        matchId,
        await token(),
        userId: userId,
        since: full ? null : pollSince(_chat(matchId).messages),
      );
      if (!current()) return;
      final chat = _chat(matchId);
      final known = {for (final message in chat.messages) message.id};
      final received = chat.loaded
          ? incoming.where((m) => !m.mine && !known.contains(m.id)).toList()
          : const <Message>[];
      _set(
        matchId,
        chat.copyWith(
          loaded: true,
          messages: mergeMessages(chat.messages, incoming, freshPhotos: full),
          // The reply that could not be fetched arrived after all.
          replyFailed: chat.replyFailed && received.isEmpty,
        ),
      );
      final open = _matches.isOpen(matchId);
      if (open && incoming.isNotEmpty) {
        _matches.saw(matchId, incoming.last.sentAt);
      }
      if (received.isNotEmpty) {
        _preview(matchId, received.last, unreadCount: open ? 0 : null);
      }
      // The first load can bring messages that arrived after the chat was marked read.
      final unread = !chat.loaded && incoming.any((m) => !m.mine && !m.read);
      if (open && (received.isNotEmpty || unread)) _matches.markRead(matchId);
    } catch (error) {
      if (!current()) return;
      if (!_endedBy(error, matchId) && !_chat(matchId).loaded) {
        _set(matchId, _chat(matchId).copyWith(loadFailed: true));
      }
      debugPrint('Could not load a chat: ${error.runtimeType}');
    }
  }

  // A 404 means the other side unmatched or blocked.
  bool _endedBy(Object error, String matchId) {
    final ended = error is ApiError && error.status == 404;
    if (ended) _matches.markGone(matchId);
    return ended;
  }

  void _preview(String matchId, Message message, {int? unreadCount}) =>
      _matches.touch(
        matchId,
        messagePreview(
          message.text,
          photos: message.photos.length,
          gift: message.gift,
          gif: message.gif,
        ),
        message.sentAt,
        unreadCount: unreadCount,
      );

  void sendMessage(
    String matchId, {
    String text = '',
    List<ChatPhoto> photos = const [],
    Gift? gift,
    SentGif? gif,
  }) {
    final now = DateTime.now();
    final message = Message(
      // Doubles as the clientId.
      id: 'local-${now.microsecondsSinceEpoch}-${_sequence++}',
      matchId: matchId,
      sender: Message.me,
      text: text,
      sentAt: now,
      photos: photos,
      gift: gift,
      gif: gif,
      status: MessageStatus.sending,
    );
    final chat = _chat(matchId);
    _set(matchId, chat.copyWith(messages: [...chat.messages, message]));
    // Replying means the panda's messages were read.
    _preview(matchId, message, unreadCount: 0);
    _deliver(message);
  }

  void retryMessage(String matchId, String messageId) {
    final message = _chat(matchId).messages
        .where((m) => m.id == messageId)
        .firstOrNull;
    if (message == null || message.status != MessageStatus.failed) return;
    final again = message.copyWith(status: MessageStatus.sending);
    _replace(matchId, messageId, again);
    _deliver(again);
  }

  void _replace(String matchId, String id, Message next) {
    final chat = _chat(matchId);
    _set(
      matchId,
      chat.copyWith(
        messages: [
          for (final message in chat.messages)
            if (message.id == id)
              next
            // A poll may already have brought the saved copy.
            else if (message.id != next.id)
              message,
        ],
      ),
    );
  }

  Future<void> _deliver(Message local) async {
    final userId = _userId;
    if (userId == null) return;
    final current = guard();
    final matchId = local.matchId;
    void refreshWallet() {
      if (local.gift != null) ref.read(walletStoreProvider.notifier).refresh();
    }

    try {
      final access = await token();
      final uploaded = await Future.wait([
        for (final photo in local.photos)
          _api.uploadChatPhoto(matchId, photo.bytes!, access),
      ]);
      final saved = await _api.sendMessage(
        matchId,
        access,
        userId: userId,
        clientId: local.id,
        text: local.text,
        photos: uploaded,
        gift: local.gift,
        gif: local.gif,
      );
      if (!current()) return;
      refreshWallet();
      _replace(
        matchId,
        local.id,
        saved.copyWith(
          photos: [
            for (final (i, photo) in saved.photos.indexed)
              ChatPhoto(
                url: photo.url,
                width: photo.width,
                height: photo.height,
                bytes: i < local.photos.length ? local.photos[i].bytes : null,
              ),
          ],
        ),
      );
      _matches.saw(matchId, saved.sentAt);
      _preview(matchId, saved);
      requestReply(matchId);
    } catch (error) {
      if (!current()) return;
      // A gift refused for an empty wallet shows the real count.
      refreshWallet();
      _replace(
        matchId,
        local.id,
        local.copyWith(
          status: MessageStatus.failed,
          error: userMessage(error, 'Could not send your message.'),
        ),
      );
      _endedBy(error, matchId);
    }
  }

  // Also the retry after a failed reply.
  Future<void> requestReply(String matchId) async {
    final userId = _userId;
    final match = ref.read(matchesProvider).match(matchId);
    if (userId == null || match == null) return;
    // Real users answer for themselves.
    if (ref.read(pandasProvider)[match.pandaId]?.kind != PandaKind.ai) return;
    final current = guard();
    final request = (_replies[matchId] ?? 0) + 1;
    _replies[matchId] = request;
    bool latest() => current() && _replies[matchId] == request;
    _set(matchId, _chat(matchId).copyWith(typing: true, replyFailed: false));
    try {
      final reply = await _api.requestBotReply(
        matchId,
        await token(),
        userId: userId,
      );
      // A newer request only takes over the typing state; this reply is stored all the same.
      if (!current()) return;
      final now = ref.read(matchesProvider).match(matchId);
      if (now == null) return;
      final chat = _chat(matchId);
      // A reply means the panda read everything sent before it.
      final thread = [
        for (final message in chat.messages)
          message.mine &&
                  message.status == MessageStatus.sent &&
                  message.sentAt.isBefore(reply.sentAt)
              ? message.copyWith(read: true)
              : message,
      ];
      // A poll or a retried request may already have brought it.
      final fresh = !thread.any((m) => m.id == reply.id);
      _set(matchId, chat.copyWith(messages: mergeMessages(thread, [reply])));
      if (fresh) {
        _preview(
          matchId,
          reply,
          unreadCount: _matches.isOpen(matchId) ? 0 : now.unreadCount + 1,
        );
        if (_matches.isOpen(matchId)) {
          _matches.saw(matchId, reply.sentAt);
          _matches.markRead(matchId);
        }
      }
    } catch (error) {
      if (!latest()) return;
      if (!_endedBy(error, matchId)) {
        _set(matchId, _chat(matchId).copyWith(replyFailed: true));
      }
    } finally {
      if (latest()) _set(matchId, _chat(matchId).copyWith(typing: false));
    }
  }
}

final chatsProvider = NotifierProvider<ChatsNotifier, Map<String, Chat>>(
  ChatsNotifier.new,
);
