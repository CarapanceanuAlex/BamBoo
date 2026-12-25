import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/text.dart';
import '../models/photo.dart';
import '../state/launcher.dart';
import '../theme/theme.dart';
import 'field_error.dart';
import 'text_link.dart';

// Fills its box. A photo still waiting to be uploaded is a file on this device.
class PhotoImage extends StatelessWidget {
  const PhotoImage(
    this.url, {
    super.key,
    this.label,
    this.cacheWidth,
    this.failed,
  });

  final String url;
  // Null for decorative photos.
  final String? label;
  // Decodes a thumbnail no wider than this.
  final int? cacheWidth;
  // Shown when it cannot be loaded; by default the ink ground.
  final Widget? failed;

  @override
  Widget build(BuildContext context) => Image(
    image: ResizeImage.resizeIfNeeded(
      cacheWidth,
      null,
      url.startsWith('http') ? NetworkImage(url) : FileImage(File(url)),
    ),
    fit: BoxFit.cover,
    // A re-signed link shows the old picture until the new one is in.
    gaplessPlayback: true,
    width: double.infinity,
    height: double.infinity,
    semanticLabel: label,
    excludeFromSemantics: label == null,
    errorBuilder: (_, _, _) => failed ?? const SizedBox.expand(),
  );
}

// Unsplash photos always keep their credit. With `links` the author and Unsplash open in the browser;
// swipe cards leave it off, so nothing tappable fights the drag.
class PhotoCredit extends ConsumerStatefulWidget {
  const PhotoCredit(this.photo, {super.key, this.links = false});

  final Photo photo;
  final bool links;

  @override
  ConsumerState<PhotoCredit> createState() => _PhotoCreditState();
}

class _PhotoCreditState extends ConsumerState<PhotoCredit> {
  bool _failed = false;

  Future<void> _open(String link) async {
    setState(() => _failed = false);
    final opened = await openWebLink(ref.read(launcherProvider), link);
    if (mounted && !opened) setState(() => _failed = true);
  }

  @override
  Widget build(BuildContext context) {
    final photo = widget.photo;
    if (photo.uploaded) return const SizedBox.shrink();
    final style = context.metrics.meta.copyWith(
      color: context.colors.muted,
      fontWeight: FontWeight.w400,
    );
    final author = photo.authorUrl;
    final unsplash = photo.unsplashUrl;
    if (!widget.links || author == null || unsplash == null) {
      return Text('Photo by ${photo.author} on Unsplash', style: style);
    }
    Widget link(String text, String url) => TextLink(
      text: text,
      link: true,
      color: context.colors.muted,
      style: style.copyWith(decoration: TextDecoration.underline),
      onTap: () => _open(url),
    );
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: context.ui(Spacing.s1),
          children: [
            Text('Photo by', style: style),
            link(photo.author!, author),
            Text('on', style: style),
            link('Unsplash', unsplash),
          ],
        ),
        if (_failed) const FieldError('Could not open the link.'),
      ],
    );
  }
}

// Round avatar; the ink initial stands in for a missing photo. Decorative: the name is read next to it.
class PandaAvatar extends StatelessWidget {
  const PandaAvatar({
    super.key,
    required this.name,
    required this.photos,
    this.size = 36,
  });

  final String name;
  final List<Photo> photos;
  final double size;

  @override
  Widget build(BuildContext context) {
    final side = context.ui(size);
    final colors = context.colors;
    return ExcludeSemantics(
      child: Container(
        width: side,
        height: side,
        alignment: Alignment.center,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: colors.ink, shape: BoxShape.circle),
        child: photos.isEmpty
            ? Text(
                initial(name),
                style: TextStyle(
                  fontSize: side / 2,
                  fontWeight: FontWeight.w800,
                  color: colors.card,
                ),
              )
            : PhotoImage(photos.first.thumbUrl),
      ),
    );
  }
}
