import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../api/api_error.dart';
import '../models/message.dart';

export 'package:image_picker/image_picker.dart' show ImageSource, XFile;

// The picked file's path, or null when the user cancelled. Throws ApiError with text for the user.
typedef PhotoPicker = Future<String?> Function(ImageSource source);

Future<String?> _pick(ImageSource source) async {
  try {
    final file = await ImagePicker().pickImage(
      source: source,
      // Resizing also makes the picker hand over JPEG (or PNG) instead of HEIC, within the 10 MB limit.
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 70,
      // Full metadata would ask iOS for library access the picker does not need.
      requestFullMetadata: false,
    );
    return file?.path;
  } on PlatformException catch (error) {
    throw _pickError(error);
  }
}

ApiError _pickError(PlatformException error) => ApiError(switch (error.code) {
  'camera_access_denied' =>
    'Allow camera access in your settings to take a photo.',
  'photo_access_denied' =>
    'Allow photo access in your settings to pick a photo.',
  _ => 'Could not add the photo.',
});

final photoPickerProvider = Provider<PhotoPicker>((ref) => _pick);

// Photos picked for a chat message, at most `room`; empty when cancelled. Throws ApiError for the user.
typedef ChatPhotoPicker = Future<List<ChatPhoto>> Function(
  ImageSource source,
  int room,
);

Future<List<ChatPhoto>> _pickForChat(ImageSource source, int room) async {
  final picker = ImagePicker();
  try {
    // Resizing also turns HEIC into JPEG and keeps each photo well under the limit.
    const side = 1600.0;
    const quality = 50;
    final List<XFile> files;
    if (source == ImageSource.camera || room < 2) {
      final file = await picker.pickImage(
        source: source,
        maxWidth: side,
        maxHeight: side,
        imageQuality: quality,
        requestFullMetadata: false,
      );
      files = [?file];
    } else {
      files = await picker.pickMultiImage(
        maxWidth: side,
        maxHeight: side,
        imageQuality: quality,
        limit: room,
        requestFullMetadata: false,
      );
    }
    return await Future.wait(files.take(room).map(_readPhoto));
  } on PlatformException catch (error) {
    throw _pickError(error);
  } catch (_) {
    throw const ApiError('Could not add the photo.');
  }
}

Future<ChatPhoto> _readPhoto(XFile file) async {
  final bytes = await file.readAsBytes();
  final buffer = await ImmutableBuffer.fromUint8List(bytes);
  final image = await ImageDescriptor.encoded(buffer);
  final photo = ChatPhoto(
    url: '',
    width: image.width,
    height: image.height,
    bytes: bytes,
  );
  image.dispose();
  buffer.dispose();
  return photo;
}

final chatPhotoPickerProvider = Provider<ChatPhotoPicker>(
  (ref) => _pickForChat,
);
