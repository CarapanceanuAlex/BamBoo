import 'package:flutter/material.dart';

import '../models/message.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

const _closeDistance = 100.0;

ImageProvider chatPhotoImage(ChatPhoto photo) => switch (photo.bytes) {
  final bytes? => MemoryImage(bytes),
  null => NetworkImage(photo.url),
};

// Full screen: page sideways; tap, the close button or a swipe down closes.
Future<void> showPhotoViewer(
  BuildContext context,
  List<ChatPhoto> photos,
  int start,
) {
  final reduced = reduceMotion(context);
  return showGeneralDialog<void>(
    context: context,
    transitionDuration: reduced
        ? Duration.zero
        : const Duration(milliseconds: 200),
    pageBuilder: (_, _, _) => _Viewer(photos: photos, start: start),
  );
}

class _Viewer extends StatefulWidget {
  const _Viewer({required this.photos, required this.start});

  final List<ChatPhoto> photos;
  final int start;

  @override
  State<_Viewer> createState() => _ViewerState();
}

class _ViewerState extends State<_Viewer> {
  late final _pages = PageController(initialPage: widget.start);
  late int _index = widget.start;
  double _drag = 0;
  bool _dragging = false;

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  void _close() => Navigator.of(context).pop();

  void _release() {
    if (_drag > _closeDistance) {
      _close();
    } else {
      setState(() {
        _drag = 0;
        _dragging = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    // Near-black in both themes (ink is light in dark mode), so the cream text stays readable.
    final dark = Theme.of(context).brightness == Brightness.dark;
    final reduced = reduceMotion(context);
    final count = widget.photos.length;
    return Material(
      color: dark ? colors.background : colors.ink,
      child: GestureDetector(
        onVerticalDragUpdate: (d) => setState(() {
          _dragging = true;
          _drag = (_drag + d.delta.dy).clamp(0, double.infinity);
        }),
        onVerticalDragEnd: (_) => _release(),
        child: Stack(
          fit: StackFit.expand,
          children: [
            TweenAnimationBuilder<double>(
              tween: Tween(end: reduced ? 0 : _drag),
              duration: _dragging || reduced
                  ? Duration.zero
                  : const Duration(milliseconds: 200),
              builder: (_, y, child) =>
                  Transform.translate(offset: Offset(0, y), child: child),
              child: PageView.builder(
                controller: _pages,
                onPageChanged: (i) => setState(() => _index = i),
                itemCount: count,
                itemBuilder: (_, i) => Semantics(
                  button: true,
                  label: 'Photo ${i + 1} of $count',
                  hint: 'Closes the viewer',
                  child: GestureDetector(
                    onTap: _close,
                    child: Image(
                      image: chatPhotoImage(widget.photos[i]),
                      fit: BoxFit.contain,
                      errorBuilder: (_, _, _) => const SizedBox.expand(),
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              top: MediaQuery.paddingOf(context).top + 8,
              left: Spacing.gutter,
              right: Spacing.gutter,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      count > 1 ? '${_index + 1} / $count' : '',
                      style: context.metrics.button.copyWith(
                        color: colors.lanternGlyph,
                      ),
                    ),
                  ),
                  Pressable(
                    label: 'Close photo',
                    onTap: _close,
                    child: SizedBox.square(
                      dimension: minTouchTarget,
                      child: Icon(
                        MdiIcons.close,
                        size: context.ui(28),
                        color: colors.lanternGlyph,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
