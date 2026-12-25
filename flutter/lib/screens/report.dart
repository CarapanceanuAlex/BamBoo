import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/reports.dart';
import '../router.dart';
import '../state/matches.dart';
import '../state/pandas.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/card.dart';
import '../widgets/chat_options_modal.dart';
import '../widgets/empty_state.dart';
import '../widgets/field_error.dart';
import '../widgets/pressable.dart';
import '../widgets/screen_header.dart';
import '../widgets/text_field.dart';
import '../widgets/text_link.dart';

const _stepLabels = ['Reason', 'Details', 'Submit'];
const _titles = [
  'What would you like to report?',
  'What best describes it?',
  'Ready to submit?',
];

enum _Result { caught, thanks }

// Reason, Details, Submit. From a profile, `profileFrom` is where that profile was opened.
class ReportScreen extends ConsumerStatefulWidget {
  const ReportScreen({
    super.key,
    required this.pandaId,
    required this.fromChat,
    this.profileFrom,
  });

  final String pandaId;
  final bool fromChat;
  final ProfileSource? profileFrom;

  @override
  ConsumerState<ReportScreen> createState() => _ReportScreenState();
}

class _ReportScreenState extends ConsumerState<ReportScreen> {
  final _details = TextEditingController();
  int _step = 0;
  bool _forward = true;
  ReportCategory? _category;
  String? _picked;
  bool _busy = false;
  String _error = '';
  _Result? _result;

  @override
  void dispose() {
    _details.dispose();
    super.dispose();
  }

  // The impostor category has one fixed reason.
  String? get _reason =>
      _category == ReportCategory.impostor ? impostorReason : _picked;

  void _close() => context.canPop()
      ? context.pop()
      : context.go(widget.fromChat ? Routes.matches : Routes.discover);

  // The chat or profile underneath has lost its panda, so leave past both. A profile opened
  // elsewhere closes with this page, back to where it was opened.
  void _leave() {
    if (widget.fromChat || widget.profileFrom == ProfileSource.chat) {
      context.go(Routes.matches);
      return;
    }
    final router = GoRouter.of(context);
    // A page, its profile and this one; less is a deep link with nothing to return to.
    if (router.routerDelegate.currentConfiguration.matches.length > 2) {
      router.pop();
      router.pop();
    } else {
      router.go(Routes.discover);
    }
  }

  void _go(int step) => setState(() {
    _forward = step > _step;
    _error = '';
    _step = step;
  });

  Future<void> _submit(bool impostor) async {
    final reason = _reason;
    if (reason == null || _busy) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    final details = _details.text.trim();
    final error = await ref
        .read(matchesProvider.notifier)
        .reportPanda(
          widget.pandaId,
          reason,
          details: details.isEmpty ? null : details,
        );
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (error != null) {
        _error = error;
      } else {
        _result = impostor && reason == impostorReason
            ? _Result.caught
            : _Result.thanks;
      }
    });
  }

  Future<void> _blockOnly(String name) async {
    if (!await confirmBlock(context, name) || !mounted) return;
    ref.read(matchesProvider.notifier).blockPanda(widget.pandaId);
    _leave();
  }

  Widget _centered(Widget child) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: Spacing.gutter),
      child: child,
    ),
  );

  @override
  Widget build(BuildContext context) {
    // Looked up whether or not blocked: this page is the one blocking.
    final panda = ref.watch(
      pandasProvider.select((all) => all[widget.pandaId]),
    );
    final result = _result;

    // Once reported, any way back leaves like Done; while the report is in flight, back waits.
    return PopScope(
      canPop: !_busy && result == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop && _result != null) _leave();
      },
      child: switch ((panda, result)) {
        (null, _) => _centered(
          EmptyState(
            emoji: 'confused',
            title: 'Profile not found',
            message: "This panda's profile is not available.",
            action: (label: 'Close', onPressed: _close),
          ),
        ),
        (_, final result?) => _centered(
          EmptyState(
            emoji: result == _Result.caught ? 'surprised' : 'happy',
            title: result == _Result.caught ? 'Impostor caught!' : 'Thanks',
            message: result == _Result.caught
                ? 'Thanks for keeping BamBoo pandas-only.'
                : "Thanks, we'll look into it.",
            action: (label: 'Done', onPressed: _leave),
          ),
        ),
        (final panda?, _) => _form(context, panda.name, panda.impostor),
      },
    );
  }

  Widget _form(BuildContext context, String name, bool impostor) {
    final colors = context.colors;
    final metrics = context.metrics;
    final media = MediaQuery.of(context);
    final keyboard = media.viewInsets.bottom;
    final body = metrics.bodyLeading.copyWith(color: colors.ink);
    final caption = metrics.caption.copyWith(color: colors.muted);
    final notInterested = _category == ReportCategory.notInterested;
    final canNext = _step == 0 ? _category != null : _reason != null;
    const gutter = EdgeInsets.symmetric(horizontal: Spacing.gutter);
    final gap = context.ui(Spacing.s3);

    final intro = switch (_step) {
      0 => 'We care about you and what you have to say. What you share here stays confidential.',
      1 when _category == ReportCategory.impostor =>
        'We will check whether $name is posing as a giant panda.',
      1 => 'Pick the one that fits best.',
      _ => 'Check your report before you send it.',
    };

    final content = <Widget>[
      Semantics(
        header: true,
        child: Text(
          _titles[_step],
          textAlign: TextAlign.center,
          style: metrics.heading.copyWith(color: colors.ink),
        ),
      ),
      Padding(
        padding: EdgeInsets.only(bottom: context.ui(Spacing.s2)),
        child: Text(
          intro,
          textAlign: TextAlign.center,
          style: metrics.bodyLeading.copyWith(color: colors.muted),
        ),
      ),
      if (_step == 0) ...[
        for (final category in ReportCategory.values)
          _OptionRow(
            label: category.label,
            selected: category == _category,
            onTap: () => setState(() {
              _category = category;
              _picked = null;
            }),
          ),
        if (notInterested)
          Text(
            'Blocking is enough: $name will be removed from your matches '
            "and you won't see each other again. Nothing is reported.",
            style: body,
          ),
      ],
      if (_step == 1) ...[
        for (final reason in _category!.reasons)
          _OptionRow(
            label: reason,
            selected: reason == _reason,
            onTap: () => setState(() => _picked = reason),
          ),
        BambooTextField(
          label: 'More details',
          placeholder: 'Tell us more (optional)',
          multiline: true,
          maxLength: maxReportDetails,
          controller: _details,
        ),
        ListenableBuilder(
          listenable: _details,
          builder: (context, _) {
            final length = _details.text.runes.length;
            return Text(
              '$length/$maxReportDetails',
              semanticsLabel: '$length of $maxReportDetails characters',
              textAlign: TextAlign.right,
              style: caption,
            );
          },
        ),
      ],
      if (_step == 2) ...[
        BambooCard(
          padding: EdgeInsets.all(context.ui(Spacing.s5)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: gap,
            children: [
              _summary('About', _category!.label),
              _summary('Reason', _reason!),
              if (_details.text.trim().isNotEmpty)
                _summary('Your note', _details.text.trim()),
            ],
          ),
        ),
        Text(
          "$name will be blocked: you won't see each other again.",
          style: body,
        ),
        Text('What you share here stays confidential.', style: caption),
        if (_error.isNotEmpty) FieldError(_error),
      ],
    ];

    final reduced = reduceMotion(context);
    final side = context.ui(80);

    return Padding(
      padding: EdgeInsets.only(bottom: keyboard),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: gutter.add(EdgeInsets.only(top: gap)),
            child: Row(
              children: [
                SizedBox(
                  width: side,
                  child: _step == 0
                      ? null
                      : Align(
                          alignment: Alignment.centerLeft,
                          child: HeaderButton(
                            label: 'Back',
                            icon: MdiIcons.arrowLeft,
                            onTap: () => _go(_step - 1),
                          ),
                        ),
                ),
                Expanded(
                  child: Icon(
                    MdiIcons.shieldAlertOutline,
                    size: context.ui(26),
                    color: colors.ink,
                  ),
                ),
                SizedBox(
                  width: side,
                  child: Align(
                    alignment: Alignment.centerRight,
                    // A report in flight would block after the page is gone.
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: TextLink(
                        text: 'Cancel',
                        style: metrics.button,
                        onTap: _busy ? null : _close,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: gutter.add(EdgeInsets.only(top: gap)),
            child: Semantics(
              container: true,
              excludeSemantics: true,
              label: 'Step ${_step + 1} of 3: ${_stepLabels[_step]}',
              child: Row(
                spacing: context.ui(Spacing.s2),
                children: [
                  for (final (i, label) in _stepLabels.indexed)
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        spacing: context.ui(Spacing.s1),
                        children: [
                          Container(
                            height: context.ui(6),
                            decoration: BoxDecoration(
                              color: i <= _step
                                  ? colors.primary
                                  : colors.border,
                              borderRadius: BorderRadius.circular(Radii.pill),
                            ),
                          ),
                          Text(
                            label,
                            style: metrics.meta.copyWith(
                              color: i == _step ? colors.ink : colors.muted,
                              fontWeight: i == _step
                                  ? FontWeight.w700
                                  : FontWeight.w400,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ),
          Expanded(
            child: SingleChildScrollView(
              key: ValueKey(_step),
              padding: EdgeInsets.fromLTRB(
                Spacing.gutter,
                context.ui(Spacing.s6),
                Spacing.gutter,
                context.ui(Spacing.s4),
              ),
              // Steps slide in from the side they come from; under reduced motion they fade.
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: 1, end: 0),
                duration: Duration(milliseconds: reduced ? 120 : 220),
                builder: (_, t, child) => reduced
                    ? Opacity(opacity: 1 - t, child: child)
                    : FractionalTranslation(
                        translation: Offset(_forward ? t : -t, 0),
                        child: child,
                      ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: gap,
                  children: content,
                ),
              ),
            ),
          ),
          Padding(
            padding: EdgeInsets.fromLTRB(
              Spacing.gutter,
              context.ui(Spacing.s2),
              Spacing.gutter,
              (keyboard > 0 ? 0 : media.padding.bottom) +
                  context.ui(Spacing.s4),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: gap,
              children: [
                if (_step == 0)
                  Text(
                    "We won't tell $name you reported them.",
                    textAlign: TextAlign.center,
                    style: caption,
                  ),
                if (_step == 2)
                  Button(
                    label: 'Report and block',
                    icon: MdiIcons.shieldAlertOutline,
                    variant: ButtonVariant.danger,
                    loading: _busy,
                    onPressed: () => _submit(impostor),
                  )
                else
                  Button(
                    label: notInterested ? 'Block $name' : 'Next',
                    disabled: !canNext,
                    onPressed: () =>
                        notInterested ? _blockOnly(name) : _go(_step + 1),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _summary(String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: context.ui(Spacing.s1),
    children: [
      Text(
        label,
        style: context.metrics.meta.copyWith(color: context.colors.muted),
      ),
      Text(
        value,
        style: context.metrics.bodyLeading.copyWith(color: context.colors.ink),
      ),
    ],
  );
}

// Outlined selectable row; the radio icon says "selected" besides the colors.
class _OptionRow extends StatelessWidget {
  const _OptionRow({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final radius = BorderRadius.circular(Radii.card);
    return Pressable(
      label: label,
      checked: selected,
      radio: true,
      onTap: onTap,
      borderRadius: radius,
      child: Container(
        constraints: const BoxConstraints(minHeight: 56),
        padding: EdgeInsets.symmetric(
          horizontal: context.ui(Spacing.s4),
          vertical: context.ui(Spacing.s3),
        ),
        decoration: BoxDecoration(
          color: selected ? colors.secondary : colors.card,
          border: Border.all(
            color: selected ? colors.primary : colors.borderStrong,
            width: 2,
          ),
          borderRadius: radius,
        ),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            Expanded(
              child: Text(
                label,
                style: context.metrics.button.copyWith(color: colors.ink),
              ),
            ),
            Icon(
              selected ? MdiIcons.radioboxMarked : MdiIcons.radioboxBlank,
              size: context.ui(24),
              color: selected ? colors.primary : colors.muted,
            ),
          ],
        ),
      ),
    );
  }
}
