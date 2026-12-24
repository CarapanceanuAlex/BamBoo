import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../models/match.dart';
import '../models/message.dart';
import '../models/panda.dart';
import '../router.dart';
import '../state/banners.dart';
import '../state/chats.dart';
import '../state/matches.dart';
import '../state/pandas.dart';
import '../theme/theme.dart';
import '../widgets/chat_composer.dart';
import '../widgets/chat_header.dart';
import '../widgets/chat_options_modal.dart';
import '../widgets/error_state.dart';
import '../widgets/loading_state.dart';
import '../widgets/message_bubble.dart';
import '../widgets/photo_image.dart';
import '../widgets/poller.dart';
import '../widgets/text_link.dart';
import '../widgets/typing_bubble.dart';

const chatPollInterval = Duration(seconds: 3);

class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.matchId});

  final String matchId;

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  // Held so the last callbacks still work while the page is torn down.
  late final MatchesNotifier _matches;
  late final ChatsNotifier _chats;
  Match? _last;

  String get _id => widget.matchId;

  @override
  void initState() {
    super.initState();
    _matches = ref.read(matchesProvider.notifier);
    _chats = ref.read(chatsProvider.notifier);
  }

  bool get _exists {
    final state = ref.read(matchesProvider);
    return state.status != MatchesStatus.ready || state.match(_id) != null;
  }

  void _shown() {
    if (!_exists) return;
    _matches.setOpenChat(_id);
    _chats.open(_id);
    ref.read(bannersProvider.notifier).dropChat(_id);
  }

  void _poll() {
    if (_exists) _chats.poll(_id);
  }

  void _back() => context.canPop() ? context.pop() : context.go(Routes.matches);

  Future<void> _options(Match match, String name) async {
    final choice = await showChatOptions(context, name: name, chat: true);
    if (!mounted || choice == null) return;
    switch (choice) {
      case ChatOption.viewProfile:
        context.push(
          Routes.profilePage(match.pandaId, from: ProfileSource.chat),
        );
      case ChatOption.report:
        context.push(Routes.reportPage(match.pandaId, fromChat: true));
      // Leave first, so the closing page keeps showing the chat.
      case ChatOption.unmatch:
        _back();
        _matches.removeMatch(match.id);
      case ChatOption.block:
        _back();
        _matches.blockPanda(match.pandaId);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = ref.watch(matchesProvider.select((m) => m.status));
    final live = ref.watch(matchesProvider.select((m) => m.match(_id)));
    if (live != null) _last = live;
    // A block from the profile or report page on top takes the match while this page is underneath.
    final current = ModalRoute.isCurrentOf(context) ?? true;
    final match = live ?? (current ? null : _last);
    final panda = match == null
        ? null
        : ref.watch(pandasProvider.select((all) => all[match.pandaId]));
    final name = panda?.name ?? 'this panda';
    final media = MediaQuery.of(context);
    final keyboard = media.viewInsets.bottom;
    final bottom = keyboard > 0 ? 0.0 : media.padding.bottom;
    const gutter = EdgeInsets.symmetric(horizontal: Spacing.gutter);

    final Widget body;
    if (match != null) {
      body = LayoutBuilder(
        builder: (context, constraints) => Column(
          children: [
            Expanded(
              child: _Thread(match: match, panda: panda, name: name),
            ),
            ConstrainedBox(
              constraints: BoxConstraints(maxHeight: constraints.maxHeight),
              child: ChatComposer(matchId: match.id, bottomInset: bottom),
            ),
          ],
        ),
      );
    } else if (status == MatchesStatus.loading) {
      body = const LoadingState();
    } else {
      body = Center(
        child: SingleChildScrollView(
          padding: gutter,
          child: status == MatchesStatus.error
              ? ErrorState(
                  message: 'Chats could not be loaded.',
                  onRetry: _matches.reload,
                )
              : ErrorState(
                  emoji: 'giga_sad',
                  title: 'Chat not found',
                  message: 'This conversation does not exist or was removed.',
                  action: (label: 'Back to Matches', onPressed: _back),
                ),
        ),
      );
    }

    return Poller(
      interval: chatPollInterval,
      onShow: _shown,
      onPoll: _poll,
      onHide: () => _matches.clearOpenChat(_id),
      child: Padding(
        padding: EdgeInsets.only(bottom: keyboard),
        child: Column(
          children: [
            Padding(
              padding: gutter,
              child: ChatHeader(
                panda: panda,
                onBack: _back,
                onMore: match == null ? null : () => _options(match, name),
              ),
            ),
            Expanded(child: body),
          ],
        ),
      ),
    );
  }
}

// The messages, newest at the bottom; only what is on screen is built.
class _Thread extends ConsumerStatefulWidget {
  const _Thread({required this.match, required this.panda, required this.name});

  final Match match;
  final Panda? panda;
  final String name;

  @override
  ConsumerState<_Thread> createState() => _ThreadState();
}

class _ThreadState extends ConsumerState<_Thread> {
  final _scroll = ScrollController();
  // Kept here: a bubble scrolled out of sight is thrown away.
  final _liked = <String>{};

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _toNewest() {
    if (!_scroll.hasClients || _scroll.offset == 0) return;
    if (reduceMotion(context)) {
      _scroll.jumpTo(0);
    } else {
      _scroll.animateTo(
        0,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
      );
    }
  }

  TextStyle get _muted =>
      context.metrics.caption.copyWith(color: context.colors.muted);

  String _date(DateTime at) =>
      MaterialLocalizations.of(context).formatCompactDate(at.toLocal());

  Widget? _status(Chat chat) {
    final photos = widget.panda?.photos ?? const <Photo>[];
    if (chat.typing) {
      return TypingBubble(name: widget.name, photos: photos);
    }
    if (!chat.replyFailed) return null;
    return Row(
      spacing: context.ui(Spacing.s2),
      children: [
        Flexible(
          child: Semantics(
            liveRegion: true,
            child: Text("Couldn't reach ${widget.name}.", style: _muted),
          ),
        ),
        TextLink(
          text: 'Retry',
          label: 'Retry reply from ${widget.name}',
          style: context.metrics.caption.copyWith(fontWeight: FontWeight.w700),
          onTap: () =>
              ref.read(chatsProvider.notifier).requestReply(widget.match.id),
        ),
      ],
    );
  }

  // A quiet intro like messaging apps, not a boxed empty state.
  Widget _intro(Chat chat) => LayoutBuilder(
    builder: (context, constraints) => SingleChildScrollView(
      padding: EdgeInsets.symmetric(
        horizontal: Spacing.gutter,
        vertical: context.ui(Spacing.s2),
      ),
      child: ConstrainedBox(
        constraints: BoxConstraints(
          minHeight: (constraints.maxHeight - 2 * context.ui(Spacing.s2)).clamp(
            0,
            double.infinity,
          ),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          spacing: context.ui(Spacing.s2),
          children: [
            PandaAvatar(
              name: widget.name,
              photos: widget.panda?.photos ?? const [],
              size: 88,
            ),
            Text(
              widget.name,
              textAlign: TextAlign.center,
              style: context.metrics.section.copyWith(
                color: context.colors.ink,
              ),
            ),
            Text(
              'You matched on ${_date(widget.match.matchedAt)}',
              textAlign: TextAlign.center,
              style: _muted,
            ),
            Text(
              'Say hi to start the conversation.',
              textAlign: TextAlign.center,
              style: _muted,
            ),
            ?_status(chat),
          ],
        ),
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final id = widget.match.id;
    ref.listen(chatsProvider.select((c) => c[id]?.messages.lastOrNull?.id), (
      previous,
      next,
    ) {
      if (previous != null) _toNewest();
    });
    final chat = ref.watch(chatsProvider.select((c) => c[id])) ?? const Chat();
    final messages = chat.messages;
    if (messages.isEmpty) {
      if (chat.loaded) return _intro(chat);
      return SingleChildScrollView(
        child: chat.loadFailed
            ? ErrorState(
                message: 'Chats could not be loaded.',
                onRetry: () => ref.read(chatsProvider.notifier).open(id),
              )
            : const LoadingState(),
      );
    }

    // Null stands for the "You matched" line above the first message.
    final rows = <Message?>[null, ...messages];
    final status = _status(chat);
    final extra = status == null ? 0 : 1;
    final count = rows.length + extra;
    final positions = <Key, int>{
      for (final (i, row) in rows.indexed)
        if (row != null) ValueKey(row.id): count - 1 - i,
    };
    final lastMine = messages.where((m) => m.mine).lastOrNull?.id;

    return LayoutBuilder(
      // Short chats start at the top.
      builder: (context, constraints) => Align(
        alignment: Alignment.topCenter,
        child: ListView.builder(
          controller: _scroll,
          // Stays at the newest message while the keyboard or a tray takes room.
          reverse: true,
          shrinkWrap: true,
          padding: EdgeInsets.symmetric(
            horizontal: Spacing.gutter,
            vertical: context.ui(Spacing.s2),
          ),
          itemCount: count,
          findChildIndexCallback: (key) => positions[key],
          itemBuilder: (context, index) {
            if (status != null && index == 0) return status;
            final message = rows[count - 1 - index];
            if (message == null) {
              return _line(
                'You matched with ${widget.name} on '
                '${_date(widget.match.matchedAt)}',
              );
            }
            final bubble = MessageBubble(
              message: message,
              width: constraints.maxWidth - 2 * Spacing.gutter,
              name: widget.name,
              photos: widget.panda?.photos ?? const [],
              liked: _liked.contains(message.id),
              onLike: () => setState(() {
                if (!_liked.remove(message.id)) _liked.add(message.id);
              }),
              onRetry: () =>
                  ref.read(chatsProvider.notifier).retryMessage(id, message.id),
              showStatus: message.id == lastMine,
            );
            return Padding(
              key: ValueKey(message.id),
              padding: EdgeInsets.only(bottom: context.ui(Spacing.s2)),
              // Screen readers announce the panda's newest message.
              child: Semantics(
                container: true,
                liveRegion: !message.mine && message.id == messages.last.id,
                child: bubble,
              ),
            );
          },
        ),
      ),
    );
  }

  Widget _line(String text) => Padding(
    padding: EdgeInsets.only(bottom: context.ui(Spacing.s2)),
    child: Text(text, textAlign: TextAlign.center, style: _muted),
  );
}
