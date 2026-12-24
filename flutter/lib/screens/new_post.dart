import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../logic/chat_photos.dart';
import '../logic/emojis.dart';
import '../logic/mood.dart';
import '../logic/tiers.dart';
import '../models/message.dart';
import '../state/mood.dart';
import '../state/photos.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/chip.dart';
import '../widgets/composer_tools.dart';
import '../widgets/emoji_tray.dart';
import '../widgets/field_error.dart';
import '../widgets/leave.dart';
import '../widgets/options_menu.dart';
import '../widgets/pressable.dart';
import '../widgets/settings_page.dart';
import '../widgets/text_field.dart';
import '../widgets/toggle_row.dart';

// New post: one photo, a caption and an optional paywall (a coin price and/or a plan).
class NewPostScreen extends ConsumerStatefulWidget {
  const NewPostScreen({super.key});

  @override
  ConsumerState<NewPostScreen> createState() => _NewPostScreenState();
}

class _NewPostScreenState extends ConsumerState<NewPostScreen> {
  final _caption = TextEditingController();
  ChatPhoto? _photo;
  bool _emojiOpen = false;
  bool _paywalled = false;
  bool _coinsOn = true;
  int _price = defaultCoinPrice;
  TierId? _tier;
  bool _busy = false;
  bool _picking = false;
  String _error = '';

  @override
  void dispose() {
    _caption.dispose();
    super.dispose();
  }

  Future<void> _pick(ImageSource source) async {
    if (_picking || _busy) return;
    _picking = true;
    setState(() => _error = '');
    try {
      final picked = await ref.read(chatPhotoPickerProvider)(source, 1);
      if (!mounted) return;
      final fit = fitPhotos(const [], picked);
      setState(() {
        _photo = fit.added.firstOrNull ?? _photo;
        if (fit.tooBig) {
          _error = 'That photo is too large. Try a smaller one.';
        }
      });
    } catch (error) {
      if (mounted) {
        setState(() => _error = userMessage(error, 'Could not add the photo.'));
      }
    } finally {
      _picking = false;
    }
  }

  void _choosePhoto(BuildContext anchor) => showOptionsMenu(anchor, [
    (
      label: 'Photo library',
      icon: MdiIcons.imageOutline,
      enabled: true,
      onTap: () => _pick(ImageSource.gallery),
    ),
    (
      label: 'Take photo',
      icon: MdiIcons.cameraOutline,
      enabled: true,
      onTap: () => _pick(ImageSource.camera),
    ),
  ]);

  Future<void> _publish(
    String caption,
    ({int? coinPrice, TierId? requiredTier}) lock,
  ) async {
    final photo = _photo;
    if (photo == null || _busy) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      await ref
          .read(moodProvider.notifier)
          .createPost(
            photo.bytes!,
            caption: caption,
            coinPrice: lock.coinPrice,
            requiredTier: lock.requiredTier,
          );
      if (!mounted) return;
      setState(() => _busy = false);
      afterRebuild(context, () => popOrAccount(context));
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = userMessage(error, 'Could not publish your post. Try again.');
      });
    }
  }

  Widget _photoArea(BuildContext context) {
    final colors = context.colors;
    final radius = BorderRadius.circular(Radii.bubble);
    final photo = _photo;
    return Builder(
      builder: (anchor) => Pressable(
        label: photo == null ? 'Add a photo' : 'Change the photo',
        borderRadius: radius,
        onTap: _busy ? null : () => _choosePhoto(anchor),
        child: CustomPaint(
          foregroundPainter: _Dashes(colors.primary),
          child: Container(
            height: context.ui(260),
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: colors.card, borderRadius: radius),
            child: photo == null
                ? Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    spacing: context.ui(Spacing.s2),
                    children: [
                      Icon(
                        MdiIcons.imagePlus,
                        size: context.ui(40),
                        color: colors.primary,
                      ),
                      Text(
                        'Tap to add a photo',
                        style: context.metrics.body.copyWith(
                          color: colors.primary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  )
                : Image.memory(
                    photo.bytes!,
                    fit: BoxFit.cover,
                    width: double.infinity,
                    semanticLabel: 'Your photo',
                    errorBuilder: (_, _, _) => const SizedBox.expand(),
                  ),
          ),
        ),
      ),
    );
  }

  Widget _chips(BuildContext context, List<Widget> chips) => Wrap(
    spacing: context.ui(Spacing.s2),
    runSpacing: context.ui(Spacing.s2),
    children: chips,
  );

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    final lock = paywallFields(
      paywalled: _paywalled,
      coinPrice: _coinsOn ? _price : null,
      requiredTier: _tier,
    );
    final noGate =
        _paywalled && lock.coinPrice == null && lock.requiredTier == null;
    return SettingsPage(
      title: 'New post',
      // A failed post must not be lost with the page.
      busy: _busy,
      children: [
        _photoArea(context),
        // Only the caption and what hangs on it follow the typing.
        ListenableBuilder(
          listenable: _caption,
          builder: (context, _) {
            // Counted as stored (emoji as :name: tokens), so the limit is the server's.
            final body = standInsToTokens(_caption.text.trim());
            final error = body.runes.length > maxCaptionLength
                ? 'Captions can be up to $maxCaptionLength characters.'
                : null;
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s1),
              children: [
                BambooTextField(
                  label: 'Caption',
                  controller: _caption,
                  placeholder: 'Say something about it',
                  multiline: true,
                  readOnly: _busy,
                  error: error,
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '${body.runes.length}/$maxCaptionLength',
                      style: metrics.meta.copyWith(color: colors.muted),
                    ),
                    ComposerButton(
                      label: _emojiOpen ? 'Keyboard' : 'Emoji',
                      icon: _emojiOpen
                          ? MdiIcons.keyboardOutline
                          : MdiIcons.emoticonHappyOutline,
                      size: 24,
                      onTap: () {
                        FocusScope.of(context).unfocus();
                        setState(() => _emojiOpen = !_emojiOpen);
                      },
                    ),
                  ],
                ),
                if (_emojiOpen)
                  EmojiTray(
                    onPick: (name) {
                      if (!_busy) _caption.text += emojiStandIns[name]!;
                    },
                  ),
              ],
            );
          },
        ),
        ToggleRow(
          label: 'Paywalled',
          description: 'Charge coins or ask for a plan to see it. You always see your own posts.',
          value: _paywalled,
          onChanged: (value) => setState(() => _paywalled = value),
        ),
        if (_paywalled) ...[
          ToggleRow(
            label: 'Charge coins',
            value: _coinsOn,
            onChanged: (value) => setState(() => _coinsOn = value),
          ),
          if (_coinsOn)
            _chips(context, [
              for (final preset in coinPricePresets)
                BambooChip(
                  role: ChipRole.radio,
                  label: '$preset coins',
                  selected: _price == preset,
                  onPressed: () => setState(() => _price = preset),
                ),
            ]),
          Text(
            'Also open to a plan',
            style: metrics.label.copyWith(color: colors.ink),
          ),
          _chips(context, [
            for (final (tier, label) in [
              (null, 'No plan'),
              (TierId.plus, TierId.plus.label),
              (TierId.premium, TierId.premium.label),
            ])
              BambooChip(
                role: ChipRole.radio,
                label: label,
                selected: _tier == tier,
                onPressed: () => setState(() => _tier = tier),
              ),
          ]),
          if (noGate) const FieldError('Pick a price or a plan.'),
        ],
        if (_error.isNotEmpty) FieldError(_error),
        ListenableBuilder(
          listenable: _caption,
          builder: (context, _) {
            final body = standInsToTokens(_caption.text.trim());
            return Button(
              label: 'Post',
              disabled:
                  _photo == null ||
                  noGate ||
                  body.runes.length > maxCaptionLength,
              loading: _busy,
              onPressed: () => _publish(body, lock),
            );
          },
        ),
      ],
    );
  }
}

// The dashed edge of the photo area.
class _Dashes extends CustomPainter {
  const _Dashes(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final edge = Path()
      ..addRRect(
        RRect.fromRectAndRadius(
          (Offset.zero & size).deflate(1),
          const Radius.circular(Radii.bubble),
        ),
      );
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;
    for (final metric in edge.computeMetrics()) {
      for (var at = 0.0; at < metric.length; at += 10) {
        canvas.drawPath(metric.extractPath(at, at + 6), paint);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => old.color != color;
}
