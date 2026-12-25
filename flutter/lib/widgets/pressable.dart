import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

// A tappable with its semantics and the design system's press feedback (80% opacity).
class Pressable extends StatefulWidget {
  const Pressable({
    super.key,
    required this.label,
    required this.onTap,
    required this.child,
    this.borderRadius,
    this.link = false,
    this.selected,
    this.checked,
    this.radio = false,
    this.tab = false,
    this.onHighlight,
  });

  final String label;
  // Null disables it.
  final VoidCallback? onTap;
  final Widget child;
  // Shapes the keyboard focus highlight.
  final BorderRadius? borderRadius;
  final bool link;
  final bool? selected;
  final bool? checked;
  final bool radio;
  // Needs a parent with the tabBar role.
  final bool tab;
  // Set by a child with press feedback of its own, which replaces the dimming.
  final ValueChanged<bool>? onHighlight;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      excludeSemantics: true,
      label: widget.label,
      role: widget.tab ? SemanticsRole.tab : SemanticsRole.none,
      button: !widget.link && !widget.tab && widget.checked == null,
      link: widget.link,
      enabled: widget.onTap != null,
      selected: widget.selected,
      checked: widget.checked,
      inMutuallyExclusiveGroup: widget.radio,
      onTap: widget.onTap,
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          onTap: widget.onTap,
          onHighlightChanged: (value) {
            setState(() => _pressed = value);
            widget.onHighlight?.call(value);
          },
          splashFactory: NoSplash.splashFactory,
          highlightColor: Colors.transparent,
          borderRadius: widget.borderRadius,
          child: Opacity(
            opacity: _pressed && widget.onHighlight == null ? 0.8 : 1,
            child: widget.child,
          ),
        ),
      ),
    );
  }
}
