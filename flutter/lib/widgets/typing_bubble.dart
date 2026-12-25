import 'package:flutter/material.dart';

import '../models/panda.dart';
import '../theme/theme.dart';
import 'photo_image.dart';

const _dotMs = 280;
const _staggerMs = 150;
// One cycle: the last dot's delay, up, down and a rest.
const _cycleMs = 2 * _staggerMs + 2 * _dotMs + 300;

// The panda's avatar and three bouncing dots, where its reply will appear.
class TypingBubble extends StatefulWidget {
  const TypingBubble({super.key, required this.name, required this.photos});

  final String name;
  final List<Photo> photos;

  @override
  State<TypingBubble> createState() => _TypingBubbleState();
}

class _TypingBubbleState extends State<TypingBubble>
    with SingleTickerProviderStateMixin {
  late final _wave = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: _cycleMs),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (reduceMotion(context)) {
      _wave
        ..stop()
        ..value = 0;
    } else if (!_wave.isAnimating) {
      _wave.repeat();
    }
  }

  @override
  void dispose() {
    _wave.dispose();
    super.dispose();
  }

  // How far up dot `i` is, 0 to 1.
  double _lift(int i) {
    final t = _wave.value * _cycleMs - i * _staggerMs;
    if (t <= 0 || t >= 2 * _dotMs) return 0;
    return Curves.easeInOut.transform(t < _dotMs ? t / _dotMs : 2 - t / _dotMs);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final size = context.ui(7);
    return Semantics(
      container: true,
      liveRegion: true,
      label: '${widget.name} is typing',
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        spacing: context.ui(Spacing.s2),
        children: [
          PandaAvatar(name: widget.name, photos: widget.photos),
          Container(
            height: context.ui(44),
            padding: EdgeInsets.symmetric(horizontal: context.ui(Spacing.s4)),
            decoration: BoxDecoration(
              color: colors.card,
              border: Border.all(color: colors.border),
              borderRadius: BorderRadius.circular(Radii.bubble),
            ),
            child: AnimatedBuilder(
              animation: _wave,
              builder: (context, _) => Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 6,
                children: [
                  for (var i = 0; i < 3; i++)
                    Transform.translate(
                      offset: Offset(0, -context.ui(4) * _lift(i)),
                      child: Container(
                        width: size,
                        height: size,
                        decoration: BoxDecoration(
                          color: colors.muted.withValues(
                            alpha: 0.4 + 0.6 * _lift(i),
                          ),
                          shape: BoxShape.circle,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
