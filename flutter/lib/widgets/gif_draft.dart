import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/gifs_klipy.dart';
import '../theme/theme.dart';
import 'draft_thumbnail.dart';

// The GIF waiting in the composer: a small preview with an X, like a photo about to be sent.
class GifDraft extends StatelessWidget {
  const GifDraft({super.key, required this.gif, required this.onRemove});

  final Gif gif;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final height = context.ui(64);
    return DraftThumbnail(
      width: max(minTouchTarget, height * gif.width / gif.height),
      height: max(minTouchTarget, height),
      color: context.colors.secondary,
      removeLabel: 'Remove the GIF',
      onRemove: onRemove,
      child: Image.network(
        gif.previewUrl,
        fit: BoxFit.cover,
        semanticLabel: gif.title == null
            ? 'GIF to send'
            : 'GIF to send: ${gif.title}',
        errorBuilder: (_, _, _) => const SizedBox.expand(),
      ),
    );
  }
}
