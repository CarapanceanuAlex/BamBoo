import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

// The pieces of a composer row, shared by chat and comments.

// The row itself: buttons, the input pill and Send, lined up at the bottom.
class ComposerRow extends StatelessWidget {
  const ComposerRow({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.all(context.ui(Spacing.s3)),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      spacing: context.ui(Spacing.s1),
      children: children,
    ),
  );
}

class ComposerButton extends StatelessWidget {
  const ComposerButton({
    super.key,
    required this.label,
    required this.icon,
    required this.onTap,
    this.size = 26,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final double size;

  @override
  Widget build(BuildContext context) => Pressable(
    label: label,
    onTap: onTap,
    borderRadius: BorderRadius.circular(Radii.pill),
    child: SizedBox(
      width: minTouchTarget,
      height: 48,
      child: Icon(icon, size: context.ui(size), color: context.colors.ink),
    ),
  );
}

// Opens the emoji tray, or goes back to the keyboard.
class EmojiButton extends StatelessWidget {
  const EmojiButton({super.key, required this.open, required this.onTap});

  final bool open;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ComposerButton(
    label: open ? 'Keyboard' : 'Emoji',
    icon: open ? MdiIcons.keyboardOutline : MdiIcons.emoticonHappyOutline,
    size: 24,
    onTap: onTap,
  );
}

// The pill with the text and the emoji button.
class ComposerInput extends StatelessWidget {
  const ComposerInput({
    super.key,
    required this.controller,
    required this.focusNode,
    required this.label,
    required this.hint,
    required this.maxLines,
    required this.emojiOpen,
    required this.onEmoji,
    required this.onSubmit,
    this.inputFormatters,
  });

  final TextEditingController controller;
  final FocusNode focusNode;
  final String label;
  final String hint;
  final int maxLines;
  final bool emojiOpen;
  final VoidCallback onEmoji;
  final VoidCallback onSubmit;
  final List<TextInputFormatter>? inputFormatters;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final style = context.metrics.button.copyWith(
      color: colors.ink,
      fontWeight: FontWeight.w400,
      height: 20 / 16,
    );
    return ListenableBuilder(
      listenable: focusNode,
      builder: (context, child) => Container(
        constraints: const BoxConstraints(minHeight: 48),
        padding: EdgeInsets.only(left: context.ui(Spacing.s4)),
        decoration: BoxDecoration(
          color: colors.background,
          border: Border.all(
            color: focusNode.hasFocus ? colors.primary : colors.borderStrong,
          ),
          borderRadius: BorderRadius.circular(Radii.composer),
        ),
        child: child,
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Expanded(
            child: Padding(
              padding: EdgeInsets.symmetric(vertical: context.ui(Spacing.s3)),
              child: Semantics(
                label: label,
                child: TextField(
                  controller: controller,
                  focusNode: focusNode,
                  minLines: 1,
                  maxLines: maxLines,
                  // Return sends instead of adding a line.
                  keyboardType: TextInputType.text,
                  textInputAction: TextInputAction.send,
                  onEditingComplete: onSubmit,
                  textCapitalization: TextCapitalization.sentences,
                  inputFormatters: inputFormatters,
                  style: style,
                  decoration: InputDecoration.collapsed(
                    hintText: hint,
                    hintStyle: style.copyWith(color: colors.muted),
                  ),
                ),
              ),
            ),
          ),
          EmojiButton(open: emojiOpen, onTap: onEmoji),
        ],
      ),
    );
  }
}

class SendButton extends StatelessWidget {
  const SendButton({super.key, required this.label, required this.onTap});

  final String label;
  // Null dims it.
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Opacity(
      opacity: onTap == null ? 0.4 : 1,
      child: Pressable(
        label: label,
        onTap: onTap,
        borderRadius: BorderRadius.circular(Radii.pill),
        child: Container(
          width: 48,
          height: 48,
          decoration: BoxDecoration(
            color: colors.primary,
            shape: BoxShape.circle,
          ),
          child: Icon(
            MdiIcons.send,
            size: context.ui(20),
            color: colors.onPrimary,
          ),
        ),
      ),
    );
  }
}
