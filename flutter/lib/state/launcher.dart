import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

typedef LinkOpener = Future<bool> Function(Uri url);

// Opens a page in the browser. A provider, so tests never open anything.
final launcherProvider = Provider<LinkOpener>(
  (ref) =>
      (url) => launchUrl(url, mode: LaunchMode.externalApplication),
);

// False when the link could not be opened, or is not https.
Future<bool> openWebLink(LinkOpener open, String? link) async {
  final url = Uri.tryParse(link ?? '');
  if (url == null || !url.isScheme('https') || url.host.isEmpty) return false;
  try {
    return await open(url);
  } catch (error) {
    // Only the type: the message can hold the link.
    debugPrint('Could not open a link: ${error.runtimeType}');
    return false;
  }
}
