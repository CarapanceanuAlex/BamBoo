import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/emojis.dart';
import '../logic/gifs_klipy.dart';
import '../logic/gifts.dart';
import '../logic/mood.dart';
import '../logic/mood_threads.dart';
import '../models/message.dart';
import '../models/mood.dart';
import '../state/gifs.dart';
import '../state/mood.dart';
import '../state/pandas.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'composer_tools.dart';
import 'decor.dart';
import 'emoji_tray.dart';
import 'field_error.dart';
import 'gif_draft.dart';
import 'gif_picker.dart';
import 'gift_card.dart';
import 'gift_tray.dart';
import 'pressable.dart';
import 'text_field.dart';
import 'text_link.dart';

enum _Tray { emoji, gif, gift }

// The comment box of the sheet: text, a GIF and a gift (kept as chips until Send) and a reply
// bar, posted as one comment. It must be given a bounded height: the trays shrink to fit.
class CommentComposer extends ConsumerStatefulWidget {
  const CommentComposer({
    super.key,
    required this.postId,
    required this.sheetHeight,
    required this.bottomInset,
    required this.onLeave,
    required this.onReplySent,
  });

  final String postId;
  final double sheetHeight;
  final double bottomInset;
  // The gift tray is about to open the Shop.
  final VoidCallback onLeave;
  // A reply was sent under this top-level comment: open its thread.
  final ValueChanged<String> onReplySent;

  @override
  ConsumerState<CommentComposer> createState() => CommentComposerState();
}

class CommentComposerState extends ConsumerState<CommentComposer> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  _Tray? _tray;
  Gift? _gift;
  Gif? _gif;
  MoodComment? _replyingTo;
  String _error = '';
  // Set while the box holds a draft taken back from a failed send, so closing cannot lose it.
  ({MoodNotifier store, bool Function() current, FailedComment failed})?
  _restored;

  @override
  void initState() {
    super.initState();
    _text.addListener(() {
      if (_empty) _restored = null;
    });
    // A store must not change while the tree is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      ref.read(gifsEnabledProvider.notifier).check();
      // A send that failed while the sheet was closed.
      _restoreNext();
    });
  }

  @override
  void dispose() {
    if (_restored case (:final store, :final current, :final failed)
        when !_empty) {
      final postId = widget.postId;
      final FailedComment kept = (
        draft: _draft,
        sent: failed.sent,
        clientId: failed.clientId,
        message: failed.message,
      );
      // A store must not change while the tree is being torn down.
      scheduleMicrotask(() {
        if (current()) store.keepDraft(postId, kept);
      });
    }
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  // Puts the box in reply mode for this comment or reply.
  void startReply(MoodComment comment) {
    setState(() => _replyingTo = comment);
    _focus.requestFocus();
  }

  bool get _empty =>
      _text.text.isEmpty &&
      _gif == null &&
      _gift == null &&
      _replyingTo == null;

  // The oldest unsent draft returns, only into an empty box: its GIF, gift and reply target never
  // join other words.
  void _restoreNext() {
    if (!mounted || !_empty) return;
    final waiting = ref.read(moodCommentsProvider(widget.postId)).failed;
    if (waiting.isEmpty) return;
    final failed = waiting.first;
    final draft = failed.draft;
    _setText(draft.text);
    setState(() {
      _gif = draft.gif;
      _gift = draft.gift;
      _replyingTo = draft.replyingTo;
      _error = failed.message;
    });
    final store = ref.read(moodProvider.notifier);
    // A message alone leaves the box empty: nothing to hand back or retry.
    _restored = _empty
        ? null
        : (store: store, current: store.guard(), failed: failed);
    store.takeFailed(widget.postId);
  }

  // Takes one thing out of the draft; an emptied box can take a waiting one.
  void _drop(VoidCallback change) {
    setState(change);
    if (_empty) _restored = null;
    _restoreNext();
  }

  void _setText(String text) => _text.value = TextEditingValue(
    text: text,
    selection: TextSelection.collapsed(offset: text.length),
  );

  CommentDraft get _draft =>
      (text: _text.text, gif: _gif, gift: _gift, replyingTo: _replyingTo);

  bool get _canSend =>
      _text.text.trim().isNotEmpty || _gift != null || _gif != null;

  void _send() {
    if (!_canSend) return;
    final typed = _text.text.trim();
    // Counted after the emojis became tokens, as the server will.
    if (standInsToTokens(typed).runes.length > maxCommentLength) {
      setState(
        () => _error = 'Comments can be up to $maxCommentLength characters.',
      );
      return;
    }
    final draft = (
      text: typed,
      gif: _gif,
      gift: _gift,
      replyingTo: _replyingTo,
    );
    final retryOf = _restored?.failed;
    _restored = null;
    _text.clear();
    setState(() {
      _error = '';
      _gif = null;
      _gift = null;
      _replyingTo = null;
      _tray = null;
    });
    if (draft.replyingTo case final target?) {
      widget.onReplySent(threadParentId(target));
    }
    ref
        .read(moodProvider.notifier)
        .addComment(widget.postId, draft, retryOf: retryOf);
    _restoreNext();
  }

  void _toggle(_Tray tray) {
    final open = _tray != tray;
    setState(() => _tray = open ? tray : null);
    // The tray takes the keyboard's place.
    if (open) {
      _focus.unfocus();
    } else {
      _focus.requestFocus();
    }
  }

  Widget _replyBar(BuildContext context, MoodComment target) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: Spacing.gutter),
    child: Row(
      spacing: context.ui(Spacing.s2),
      children: [
        Expanded(
          child: Text(
            'Replying to '
            '${authorName(target.authorId, ref.watch(pandasProvider))}',
            style: context.metrics.caption.copyWith(
              color: context.colors.muted,
            ),
          ),
        ),
        _Remove(
          label: 'Cancel the reply',
          onTap: () => _drop(() => _replyingTo = null),
        ),
      ],
    ),
  );

  Widget _chips(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      Spacing.gutter,
      context.ui(Spacing.s2),
      Spacing.gutter,
      0,
    ),
    child: Wrap(
      spacing: context.ui(Spacing.s2),
      runSpacing: context.ui(Spacing.s2),
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        if (_gift case final gift?)
          Container(
            constraints: const BoxConstraints(minHeight: minTouchTarget),
            padding: EdgeInsets.only(left: context.ui(Spacing.s3)),
            decoration: BoxDecoration(
              color: context.colors.card,
              border: Border.all(color: context.colors.primary),
              borderRadius: BorderRadius.circular(Radii.pill),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              spacing: context.ui(Spacing.s2),
              children: [
                CurrencyIcon(kind: giftArt(gift.kind), size: context.ui(22)),
                Text(
                  giftAmount(gift),
                  style: context.metrics.label.copyWith(
                    color: context.colors.ink,
                  ),
                ),
                _Remove(
                  label: 'Remove the gift: ${giftAmount(gift)}',
                  onTap: () => _drop(() => _gift = null),
                ),
              ],
            ),
          ),
        if (_gif case final gif?)
          GifDraft(gif: gif, onRemove: () => _drop(() => _gif = null)),
      ],
    ),
  );

  Widget _inputRow(BuildContext context, {required int maxLines}) {
    final gifs = ref.watch(gifsEnabledProvider) ?? false;
    final gif = _tray == _Tray.gif;
    final gift = _tray == _Tray.gift;
    final replying = _replyingTo != null;
    return ComposerRow(
      children: [
        if (gifs)
          ComposerButton(
            label: gif ? 'Close GIF' : 'GIF',
            icon: gif ? MdiIcons.keyboardOutline : MdiIcons.paperclip,
            onTap: () => _toggle(_Tray.gif),
          ),
        ComposerButton(
          label: gift ? 'Close gifts' : 'Add a gift',
          icon: gift ? MdiIcons.keyboardOutline : MdiIcons.giftOutline,
          onTap: () => _toggle(_Tray.gift),
        ),
        Expanded(
          child: ComposerInput(
            controller: _text,
            focusNode: _focus,
            label: replying ? 'Add a reply' : 'Add a comment',
            hint: replying ? 'Add a reply…' : 'Add a comment…',
            maxLines: maxLines,
            emojiOpen: _tray == _Tray.emoji,
            onEmoji: () => _toggle(_Tray.emoji),
            onSubmit: _send,
            inputFormatters: const [RuneLimit(maxCommentLength)],
          ),
        ),
        ListenableBuilder(
          listenable: _text,
          builder: (context, _) =>
              SendButton(label: 'Post comment', onTap: _canSend ? _send : null),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final thread = moodCommentsProvider(widget.postId);
    // Taking a draft changes the store, which must not happen while it is still telling of one.
    ref.listen(
      thread.select((t) => t.failed),
      (_, _) => WidgetsBinding.instance
        ..addPostFrameCallback((_) => _restoreNext())
        ..scheduleFrame(),
    );
    final waiting = ref.watch(thread.select((t) => t.failed.firstOrNull));
    final keyboard = MediaQuery.viewInsetsOf(context).bottom > 0;
    final gif = _tray == _Tray.gif;
    // Back closes an open tray before the sheet.
    return PopScope(
      canPop: _tray == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) setState(() => _tray = null);
      },
      child: Padding(
        padding: EdgeInsets.only(bottom: widget.bottomInset),
        child: LayoutBuilder(
          builder: (context, constraints) => Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (gif)
                Flexible(
                  child: GifPicker(
                    onPick: (picked) {
                      // Waits with the text; Send posts them together.
                      setState(() {
                        _gif = picked;
                        _tray = null;
                      });
                      _focus.requestFocus();
                    },
                    onClose: () => setState(() => _tray = null),
                  ),
                ),
              if ((_tray != null && !gif) ||
                  _replyingTo != null ||
                  _gift != null ||
                  _gif != null)
                Flexible(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_tray == _Tray.emoji)
                          EmojiTray(
                            onPick: (name) =>
                                _setText(_text.text + emojiStandIns[name]!),
                          ),
                        if (_tray == _Tray.gift)
                          ConstrainedBox(
                            constraints: BoxConstraints(
                              maxHeight: widget.sheetHeight * 0.5,
                            ),
                            child: SingleChildScrollView(
                              child: GiftTray(
                                addsToDraft: true,
                                onGift: (picked) => setState(() {
                                  _gift = picked;
                                  _tray = null;
                                }),
                                onLeave: widget.onLeave,
                              ),
                            ),
                          ),
                        if (_replyingTo case final target?)
                          _replyBar(context, target),
                        if (_gift != null || _gif != null) _chips(context),
                      ],
                    ),
                  ),
                ),
              if (_error.isNotEmpty)
                Padding(
                  padding: EdgeInsets.fromLTRB(
                    Spacing.gutter,
                    context.ui(Spacing.s2),
                    Spacing.gutter,
                    0,
                  ),
                  child: FieldError(_error),
                ),
              if (waiting != null) _waiting(context, waiting),
              // While the GIF search has the keyboard, the input gives up its room.
              Visibility(
                visible: !(gif && keyboard && !_focus.hasFocus),
                maintainState: true,
                child: _inputRow(
                  context,
                  maxLines: constraints.maxHeight < 260 ? 2 : 4,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // An unsent draft behind what is in the box now.
  Widget _waiting(BuildContext context, FailedComment next) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: Spacing.gutter),
    child: ListenableBuilder(
      listenable: _text,
      builder: (context, _) => _empty
          ? TextLink(
              text: 'Put back the comment that is waiting',
              style: context.metrics.caption,
              onTap: _restoreNext,
            )
          : Text(
              '${next.message} An unsent comment is waiting for an empty box.',
              style: context.metrics.caption.copyWith(
                color: context.colors.muted,
              ),
            ),
    ),
  );
}

class _Remove extends StatelessWidget {
  const _Remove({required this.label, required this.onTap});

  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    label: label,
    onTap: onTap,
    borderRadius: BorderRadius.circular(Radii.pill),
    child: SizedBox.square(
      dimension: minTouchTarget,
      child: Icon(
        MdiIcons.close,
        size: context.ui(18),
        color: context.colors.muted,
      ),
    ),
  );
}
