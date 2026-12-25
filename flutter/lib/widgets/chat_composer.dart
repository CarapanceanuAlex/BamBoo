import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../logic/chat_photos.dart';
import '../logic/emojis.dart';
import '../logic/gifs_klipy.dart';
import '../models/message.dart';
import '../state/chats.dart';
import '../state/gifs.dart';
import '../state/photos.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'composer_tools.dart';
import 'draft_thumbnail.dart';
import 'emoji_tray.dart';
import 'field_error.dart';
import 'gif_draft.dart';
import 'gif_picker.dart';
import 'gift_tray.dart';
import 'options_menu.dart';
import 'photo_viewer.dart';

const _maxMessageLength = 1000;
const _tooBig =
    'Some photos are too large to send together. Try fewer or smaller ones.';

enum _Tray { emoji, gif, gift }

// The input row with its trays. It must be given a bounded height: the trays shrink to fit.
class ChatComposer extends ConsumerStatefulWidget {
  const ChatComposer({
    super.key,
    required this.matchId,
    required this.bottomInset,
  });

  final String matchId;
  // Home-indicator inset, so the opaque bar extends under it.
  final double bottomInset;

  @override
  ConsumerState<ChatComposer> createState() => _ChatComposerState();
}

class _ChatComposerState extends ConsumerState<ChatComposer> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  // One tray at a time above the input (the paperclip menu is a popover).
  _Tray? _tray;
  List<ChatPhoto> _photos = const [];
  // A picked GIF waits here until Send; never together with photos.
  Gif? _gif;
  String _error = '';
  bool _picking = false;

  @override
  void initState() {
    super.initState();
    // A store must not change while the tree is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.read(gifsEnabledProvider.notifier).check();
    });
  }

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  ChatsNotifier get _chats => ref.read(chatsProvider.notifier);

  bool get _canSend =>
      _text.text.trim().isNotEmpty || _photos.isNotEmpty || _gif != null;

  void _send() {
    if (!_canSend) return;
    final text = standInsToTokens(_text.text.trim());
    // Counted after the emojis became tokens, as the server will.
    if (text.runes.length > _maxMessageLength) {
      setState(
        () => _error = 'Keep messages under $_maxMessageLength characters.',
      );
      return;
    }
    _chats.sendMessage(widget.matchId, text: text, photos: _photos, gif: _gif);
    _text.clear();
    setState(() {
      _photos = const [];
      _gif = null;
      _error = '';
    });
  }

  // At the end, with the cursor after it.
  void _addEmoji(String name) {
    final text = _text.text + emojiStandIns[name]!;
    _text.value = TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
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

  Future<void> _pick(ImageSource source) async {
    final room = maxChatPhotos - _photos.length;
    if (_picking || room <= 0) return;
    _picking = true;
    setState(() => _error = '');
    try {
      final picked = await ref.read(chatPhotoPickerProvider)(source, room);
      if (!mounted) return;
      final fit = fitPhotos(_photos, picked);
      setState(() {
        _photos = [..._photos, ...fit.added];
        if (fit.tooBig) _error = _tooBig;
      });
    } catch (error) {
      if (mounted) {
        setState(() => _error = userMessage(error, 'Could not add the photo.'));
      }
    } finally {
      _picking = false;
    }
  }

  void _menu(BuildContext anchor, {required bool gifs}) {
    setState(() => _tray = null);
    final more = _photos.length < maxChatPhotos && _gif == null;
    showOptionsMenu(anchor, [
      (
        label: 'Photo library',
        icon: MdiIcons.imageOutline,
        enabled: more,
        onTap: () => _pick(ImageSource.gallery),
      ),
      (
        label: 'Take photo',
        icon: MdiIcons.cameraOutline,
        enabled: more,
        onTap: () => _pick(ImageSource.camera),
      ),
      // The server refuses photos together with a GIF.
      if (gifs && _photos.isEmpty)
        (
          label: 'GIF',
          icon: MdiIcons.fileGifBox,
          enabled: true,
          onTap: () => _toggle(_Tray.gif),
        ),
    ]);
  }

  Widget _drafts(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      Spacing.gutter,
      context.ui(Spacing.s3),
      Spacing.gutter,
      0,
    ),
    child: SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        spacing: context.ui(Spacing.s2),
        children: [
          if (_gif case final gif?)
            GifDraft(gif: gif, onRemove: () => setState(() => _gif = null)),
          for (final (i, photo) in _photos.indexed)
            DraftThumbnail(
              key: ObjectKey(photo),
              width: context.ui(64),
              height: context.ui(64),
              color: context.colors.ink,
              removeLabel: 'Remove photo ${i + 1}',
              onRemove: () => setState(
                () => _photos = [
                  for (final other in _photos)
                    if (other != photo) other,
                ],
              ),
              child: Image(
                image: chatPhotoImage(photo),
                fit: BoxFit.cover,
                semanticLabel: 'Photo ${i + 1} to send',
                errorBuilder: (_, _, _) => const SizedBox.expand(),
              ),
            ),
        ],
      ),
    ),
  );

  Widget _inputRow(BuildContext context, {required int maxLines}) {
    final gifs = ref.watch(gifsEnabledProvider) ?? false;
    final gift = _tray == _Tray.gift;
    return ComposerRow(
      children: [
        Builder(
          builder: (anchor) => ComposerButton(
            label: 'More options',
            icon: MdiIcons.paperclip,
            onTap: () => _menu(anchor, gifs: gifs),
          ),
        ),
        ComposerButton(
          label: gift ? 'Close gifts' : 'Send a gift',
          icon: gift ? MdiIcons.keyboardOutline : MdiIcons.giftOutline,
          onTap: () => _toggle(_Tray.gift),
        ),
        Expanded(
          child: ComposerInput(
            controller: _text,
            focusNode: _focus,
            label: 'Message',
            hint: 'Message…',
            maxLines: maxLines,
            emojiOpen: _tray == _Tray.emoji,
            onEmoji: () => _toggle(_Tray.emoji),
            onSubmit: _send,
          ),
        ),
        // Only this button follows the typing.
        ListenableBuilder(
          listenable: _text,
          builder: (context, _) =>
              SendButton(label: 'Send', onTap: _canSend ? _send : null),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final keyboard = MediaQuery.viewInsetsOf(context).bottom > 0;
    final gif = _tray == _Tray.gif;
    return Container(
      padding: EdgeInsets.only(bottom: widget.bottomInset),
      decoration: BoxDecoration(
        color: colors.card,
        border: Border(top: BorderSide(color: colors.border)),
      ),
      child: LayoutBuilder(
        builder: (context, constraints) => Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (gif)
              Flexible(
                child: GifPicker(
                  onPick: (picked) {
                    // Waits above the input; Send posts it with the typed caption.
                    setState(() {
                      _gif = picked;
                      _tray = null;
                    });
                    _focus.requestFocus();
                  },
                  onClose: () => setState(() => _tray = null),
                ),
              ),
            if ((_tray != null && !gif) || _gif != null || _photos.isNotEmpty)
              Flexible(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_tray == _Tray.emoji) EmojiTray(onPick: _addEmoji),
                      if (_tray == _Tray.gift)
                        GiftTray(
                          onGift: (gift) {
                            if (_tray != _Tray.gift) return;
                            setState(() => _tray = null);
                            _chats.sendMessage(widget.matchId, gift: gift);
                          },
                        ),
                      if (_gif != null || _photos.isNotEmpty) _drafts(context),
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
            // While the GIF search has the keyboard, the message input gives up its room.
            Visibility(
              visible: !(gif && keyboard && !_focus.hasFocus),
              maintainState: true,
              child: _inputRow(
                context,
                maxLines: constraints.maxHeight < 260 ? 3 : 5,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
