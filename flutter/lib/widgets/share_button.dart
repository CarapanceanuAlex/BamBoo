import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';
import 'rail_pill.dart';

const _copiedFor = Duration(milliseconds: 1500);

// Copies the share text and shows a check for a moment. The one place a share package would go.
class ShareButton extends StatefulWidget {
  const ShareButton({
    super.key,
    required this.name,
    required this.onFailed,
    this.tight = false,
  });

  final bool tight;

  // The creator's.
  final String name;
  final ValueChanged<bool> onFailed;

  @override
  State<ShareButton> createState() => _ShareButtonState();
}

class _ShareButtonState extends State<ShareButton> {
  Timer? _timer;
  bool _copied = false;

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _share() async {
    widget.onFailed(false);
    final view = View.of(context);
    final direction = Directionality.of(context);
    try {
      await Clipboard.setData(
        ClipboardData(text: 'Check out ${widget.name} on BamBOOning'),
      );
    } catch (error) {
      debugPrint('Could not copy: ${error.runtimeType}');
      if (mounted) widget.onFailed(true);
      return;
    }
    if (!mounted) return;
    SemanticsService.sendAnnouncement(view, 'Copied', direction);
    _timer?.cancel();
    _timer = Timer(_copiedFor, () => setState(() => _copied = false));
    setState(() => _copied = true);
  }

  @override
  Widget build(BuildContext context) => Pressable(
    label: _copied ? 'Copied' : "Share ${widget.name}'s post",
    onTap: _share,
    borderRadius: BorderRadius.circular(Radii.pill),
    child: RailPill(
      tight: widget.tight,
      children: [
        Icon(
          _copied ? MdiIcons.check : MdiIcons.shareVariantOutline,
          size: context.ui(24),
          color: _copied ? context.colors.primary : context.colors.ink,
        ),
      ],
    ),
  );
}
