import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/video.dart';
import '../models/mood.dart';
import '../state/launcher.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';
import 'pressable.dart';

// The video's picture, filling its box; plain dark green with a panda when there is none.
class VideoThumbnail extends StatelessWidget {
  const VideoThumbnail(this.video, {super.key});

  final PostVideo video;

  Widget _picture(String url, Widget Function() otherwise) => Image.network(
    url,
    fit: BoxFit.cover,
    width: double.infinity,
    height: double.infinity,
    excludeFromSemantics: true,
    errorBuilder: (_, _, _) => otherwise(),
  );

  @override
  Widget build(BuildContext context) {
    final url = thumbnailUrl(video);
    if (url == null) {
      return ColoredBox(
        color: context.colors.primaryDark,
        child: Center(
          child: Icon(
            MdiIcons.panda,
            size: context.ui(96),
            color: context.colors.onPrimary.withValues(alpha: 0.25),
          ),
        ),
      );
    }
    // hq720 is missing for some videos; the medium picture then stands in.
    return _picture(
      url,
      () => _picture(thumbnailFallbackUrl(video)!, SizedBox.expand),
    );
  }
}

// A video post: its picture and a button that opens it outside the app. The one place a player
// package would go.
class VideoPost extends ConsumerStatefulWidget {
  const VideoPost({super.key, required this.video, required this.title});

  final PostVideo video;
  final String title;

  @override
  ConsumerState<VideoPost> createState() => _VideoPostState();
}

class _VideoPostState extends ConsumerState<VideoPost> {
  bool _failed = false;

  Future<void> _open() async {
    setState(() => _failed = false);
    final opened = await openWebLink(
      ref.read(launcherProvider),
      watchUrl(widget.video),
    );
    if (mounted && !opened) setState(() => _failed = true);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final title = widget.title;
    return Stack(
      fit: StackFit.expand,
      children: [
        VideoThumbnail(widget.video),
        Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            spacing: context.ui(Spacing.s3),
            children: [
              switch (widget.video) {
                YouTubeVideo() => Pressable(
                  label: 'Play video: $title',
                  onTap: _open,
                  borderRadius: BorderRadius.circular(Radii.pill),
                  child: Container(
                    width: context.ui(60),
                    height: context.ui(60),
                    decoration: BoxDecoration(
                      color: colors.ink.withValues(alpha: 0.9),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      MdiIcons.play,
                      size: context.ui(36),
                      color: colors.background,
                    ),
                  ),
                ),
                FacebookVideo() => Button(
                  icon: MdiIcons.volumeHigh,
                  label: 'Watch with sound',
                  semanticLabel: 'Watch video with sound: $title',
                  small: true,
                  onPressed: _open,
                ),
              },
              if (_failed)
                ColoredBox(
                  color: colors.cardOverlay,
                  child: Padding(
                    padding: EdgeInsets.all(context.ui(Spacing.s2)),
                    child: const FieldError('Could not open the video.'),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}
