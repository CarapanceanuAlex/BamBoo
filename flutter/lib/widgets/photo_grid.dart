import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../logic/profile.dart';
import '../models/photo.dart';
import '../state/photos.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'app_modal.dart';
import 'field_error.dart';
import 'photo_image.dart';
import 'pressable.dart';

// Draft ids stay unique until Save, when the server's ids replace them.
int _drafts = 0;

// Up to six photos in a 3 x 2 grid; the first is the main photo. Add from library or camera,
// delete, or set as main.
class PhotoGrid extends ConsumerStatefulWidget {
  const PhotoGrid({
    super.key,
    required this.photos,
    required this.onChanged,
    this.error,
  });

  final List<Photo> photos;
  // Updates the latest list, which may have changed while the picker was open.
  final void Function(List<Photo> Function(List<Photo>) update) onChanged;
  final String? error;

  @override
  ConsumerState<PhotoGrid> createState() => _PhotoGridState();
}

class _PhotoGridState extends ConsumerState<PhotoGrid> {
  bool _picking = false;
  String _actionError = '';

  Future<void> _add() async {
    final source = await showAppModal<ImageSource>(context, (context) {
      void choose([ImageSource? source]) => Navigator.of(context).pop(source);
      return AppModal(
        title: 'Add a photo',
        primaryAction: ModalAction(
          label: 'Choose from library',
          onPressed: () => choose(ImageSource.gallery),
        ),
        secondaryActions: [
          ModalAction(
            label: 'Take a photo',
            onPressed: () => choose(ImageSource.camera),
          ),
          ModalAction(label: 'Cancel', onPressed: choose),
        ],
      );
    });
    if (source == null || !mounted || _picking) return;
    if (widget.photos.length >= maxPhotos) return;
    final onChanged = widget.onChanged;
    setState(() {
      _picking = true;
      _actionError = '';
    });
    try {
      final path = await ref.read(photoPickerProvider)(source);
      if (path == null) return;
      final photo = Photo(
        id: 'draft-photo-${DateTime.now().millisecondsSinceEpoch}-${_drafts++}',
        url: path,
        thumbUrl: path,
        alt: 'Your photo',
      );
      onChanged(
        (photos) => photos.length >= maxPhotos ? photos : [...photos, photo],
      );
    } catch (error) {
      if (mounted) {
        setState(
          () => _actionError = userMessage(error, 'Could not add the photo.'),
        );
      }
    } finally {
      if (mounted) setState(() => _picking = false);
    }
  }

  Future<void> _delete(Photo target) async {
    final onChanged = widget.onChanged;
    final confirmed = await showConfirm(
      context,
      title: 'Delete this photo?',
      message: 'It will be removed from your profile.',
      confirmLabel: 'Delete',
    );
    if (!confirmed) return;
    onChanged((photos) => [...photos.where((photo) => photo.id != target.id)]);
  }

  void _setMain(Photo main) => widget.onChanged(
    (photos) => [main, ...photos.where((photo) => photo.id != main.id)],
  );

  @override
  Widget build(BuildContext context) {
    final error = widget.error ?? _actionError;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s2),
      children: [
        LayoutBuilder(
          builder: (context, box) {
            final width = (box.maxWidth * 0.31).floorToDouble();
            return Wrap(
              spacing: (box.maxWidth - width * 3) / 2,
              runSpacing: context.ui(Spacing.s2),
              children: [
                for (var i = 0; i < maxPhotos; i++)
                  SizedBox(
                    width: width,
                    height: width * 4 / 3,
                    child: _cell(context, i),
                  ),
              ],
            );
          },
        ),
        Text(
          '${widget.photos.length}/$maxPhotos photos. The main photo shows first.',
          style: context.metrics.caption.copyWith(color: context.colors.muted),
        ),
        if (error.isNotEmpty) FieldError(error),
      ],
    );
  }

  Widget _cell(BuildContext context, int index) {
    final colors = context.colors;
    final radius = BorderRadius.circular(Radii.md);
    if (index > widget.photos.length) {
      return DecoratedBox(
        decoration: BoxDecoration(
          border: Border.all(color: colors.border),
          borderRadius: radius,
        ),
      );
    }
    if (index == widget.photos.length) {
      return Opacity(
        opacity: _picking ? 0.5 : 1,
        child: Pressable(
          label: 'Add a photo',
          onTap: _picking ? null : _add,
          borderRadius: radius,
          child: Container(
            decoration: BoxDecoration(
              color: colors.card,
              border: Border.all(color: colors.primary, width: 2),
              borderRadius: radius,
            ),
            child: Icon(
              MdiIcons.cameraPlusOutline,
              size: context.ui(28),
              color: colors.primary,
            ),
          ),
        ),
      );
    }
    final photo = widget.photos[index];
    Widget pill(String text, {required bool filled}) => Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: filled ? colors.primary : colors.card,
        border: Border.all(color: colors.primary),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Text(
          text,
          style: context.metrics.meta.copyWith(
            color: filled ? colors.onPrimary : colors.primary,
          ),
        ),
      ),
    );
    return Container(
      key: ValueKey(photo.id),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(color: colors.ink, borderRadius: radius),
      child: Stack(
        fit: StackFit.expand,
        children: [
          PhotoImage(
            photo.thumbUrl,
            label: index == 0 ? 'Main photo' : 'Photo ${index + 1}',
          ),
          if (index == 0)
            Positioned(top: 4, left: 4, child: pill('Main', filled: true))
          else
            Positioned(
              left: 4,
              right: 4,
              bottom: 0,
              child: Pressable(
                label: 'Set photo ${index + 1} as main',
                onTap: () => _setMain(photo),
                child: SizedBox(
                  height: minTouchTarget,
                  child: Center(child: pill('Set as main', filled: false)),
                ),
              ),
            ),
          if (widget.photos.length > 1)
            Positioned(
              top: 0,
              right: 0,
              child: Pressable(
                label: 'Delete photo ${index + 1}',
                onTap: () => _delete(photo),
                child: SizedBox.square(
                  dimension: minTouchTarget,
                  child: Align(
                    alignment: Alignment.topRight,
                    child: Container(
                      margin: const EdgeInsets.all(4),
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: colors.card,
                        shape: BoxShape.circle,
                        border: Border.all(color: colors.primary),
                      ),
                      child: Icon(
                        MdiIcons.close,
                        size: 16,
                        color: colors.primary,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
