import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/gifs_klipy.dart';
import '../theme/theme.dart';

const _maxWidth = 200.0;

// A sent GIF at its own shape, at most 200 wide (scaled with UI size).
class GifImage extends StatelessWidget {
  const GifImage({super.key, required this.gif});

  final SentGif gif;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: BoxConstraints(
      maxWidth: context.ui(min(_maxWidth, gif.width.toDouble())),
    ),
    child: AspectRatio(
      aspectRatio: gif.width / gif.height,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(context.ui(8)),
        child: ColoredBox(
          color: context.colors.secondary,
          child: Image.network(
            gif.url,
            fit: BoxFit.contain,
            excludeFromSemantics: true,
            errorBuilder: (_, _, _) => const SizedBox.expand(),
          ),
        ),
      ),
    ),
  );
}
