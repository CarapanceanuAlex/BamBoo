import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show appBuildName;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_error.dart';
import '../logic/profile.dart';
import '../logic/tiers.dart';
import '../logic/time.dart';
import '../models/panda.dart';
import '../models/user.dart';
import '../router.dart';
import '../scale.dart';
import '../state/session.dart';
import '../state/settings.dart';
import '../state/status.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/bamboo_counter.dart';
import '../widgets/boost_row.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/button.dart';
import '../widgets/card.dart';
import '../widgets/chip.dart';
import '../widgets/decor.dart';
import '../widgets/delete_account_modal.dart';
import '../widgets/emoji_text.dart';
import '../widgets/field_error.dart';
import '../widgets/log_out_button.dart';
import '../widgets/menu_row.dart';
import '../widgets/panda_card.dart';
import '../widgets/photo_image.dart';
import '../widgets/text_field.dart';
import '../widgets/text_link.dart';

class AccountScreen extends ConsumerWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(sessionProvider.select((s) => s.user));
    final profile = user?.profile;
    final plan = ref.watch(planProvider);
    final tier = plan.tier;
    final menu = [
      (MdiIcons.accountCogOutline, 'Account details', Routes.accountDetails),
      (MdiIcons.cashMultiple, 'Creator earnings', Routes.earnings),
      (MdiIcons.tuneVariant, 'Discovery preferences', Routes.preferences),
      (MdiIcons.bellOutline, 'Notifications', Routes.notifications),
      (MdiIcons.shieldLockOutline, 'Privacy & safety', Routes.privacy),
    ];
    final version = appBuildName;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        context.ui(Spacing.s6),
        sceneTop(context) + context.ui(Spacing.s3),
        context.ui(Spacing.s6),
        // The bottom nav lies under the keyboard, so whichever is taller.
        max(bottomNavHeight(context), MediaQuery.viewInsetsOf(context).bottom) +
            context.ui(Spacing.s6),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(18),
        children: [
          const Align(alignment: Alignment.centerLeft, child: BambooCounter()),
          if (user != null && profile != null) ...[
            _Section(
              title: 'Profile',
              child: _ProfileSummary(user: user, profile: profile, tier: tier),
            ),
            _Section(
              title: 'How others see you',
              bare: true,
              // The card fills its parent, so the preview gets a fixed height.
              child: SizedBox(
                height: context.ui(340),
                child: PandaCard(
                  compact: true,
                  bioLines: 2,
                  panda: _asPanda(profile, tier),
                ),
              ),
            ),
          ],
          const _Section(title: 'Your note', child: _Note()),
          _Section(
            title: 'Settings',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s3),
              children: [
                for (final (icon, label, route) in menu)
                  MenuRow(
                    icon: icon,
                    label: label,
                    onTap: () => context.push(route),
                  ),
              ],
            ),
          ),
          const _Section(title: 'Appearance', child: _Appearance()),
          if (plan.subscription case final subscription?)
            _Section(
              title: 'Bamboo+',
              child: _PlanSummary(tier: tier, boost: subscription.boost),
            ),
          const LogOutButton(small: true),
          // Outlined in red: easy to find, still apart from everyday actions.
          Button(
            variant: ButtonVariant.danger,
            icon: MdiIcons.deleteOutline,
            label: 'Delete account',
            small: true,
            onPressed: () => showDeleteAccount(context),
          ),
          Text(
            ['BamBoo', ?version, '· Flutter edition'].join(' '),
            textAlign: TextAlign.center,
            style: context.metrics.caption.copyWith(
              color: context.colors.muted,
            ),
          ),
        ],
      ),
    );
  }
}

// Your own card, as others get it, but without a distance.
Panda _asPanda(UserProfile profile, TierId tier) => Panda(
  id: 'me',
  kind: PandaKind.user,
  name: profile.name,
  impostor: false,
  age: profile.age,
  bio: profile.bio,
  photos: profile.photos,
  interests: profile.interests,
  location: profile.location,
  tier: tier,
);

// A titled card; `bare` for content that is a card itself.
class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child, this.bare = false});

  final String title;
  final Widget child;
  final bool bare;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: context.ui(Spacing.s2),
    children: [
      Semantics(
        header: true,
        child: Text(
          title,
          style: context.metrics.label.copyWith(color: context.colors.muted),
        ),
      ),
      if (bare)
        child
      else
        BambooCard(
          padding: EdgeInsets.all(context.ui(17)),
          shadow: Shadows.section.of(context.colors.shadow),
          child: child,
        ),
    ],
  );
}

class _ProfileSummary extends StatelessWidget {
  const _ProfileSummary({
    required this.user,
    required this.profile,
    required this.tier,
  });

  final User user;
  final UserProfile profile;
  final TierId tier;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    Widget line(String text) => Text(
      text,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: metrics.caption.copyWith(color: colors.muted),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s3),
      children: [
        Row(
          spacing: context.ui(Spacing.s3),
          children: [
            PandaAvatar(name: profile.name, photos: profile.photos, size: 64),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    spacing: context.ui(Spacing.s2),
                    children: [
                      Flexible(
                        child: Text(
                          '${profile.name}, ${profile.age}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: metrics.lead.copyWith(color: colors.ink),
                        ),
                      ),
                      // Others see this seal next to your name.
                      TierBadge(tier: tier, small: true),
                    ],
                  ),
                  line(profile.location),
                  line(user.email),
                ],
              ),
            ),
          ],
        ),
        Text(
          profile.bio,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
          style: metrics.label.copyWith(
            color: colors.ink,
            fontWeight: FontWeight.w400,
          ),
        ),
        Button(
          variant: ButtonVariant.secondary,
          icon: MdiIcons.pencil,
          label: 'Edit profile',
          small: true,
          onPressed: () => context.push(Routes.editProfile),
        ),
      ],
    );
  }
}

class _Note extends ConsumerStatefulWidget {
  const _Note();

  @override
  ConsumerState<_Note> createState() => _NoteState();
}

class _NoteState extends ConsumerState<_Note> {
  late final _text = TextEditingController(
    text: ref.read(myStatusProvider)?.text ?? '',
  );
  bool _saving = false;
  String _error = '';

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _save(String text) async {
    if (_saving) return;
    setState(() {
      _saving = true;
      _error = '';
    });
    try {
      await ref.read(myStatusProvider.notifier).save(text);
    } catch (error) {
      if (mounted) {
        _error = userMessage(error, 'Could not save your note.');
      }
    }
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    // The note loads late, and a save may trim it: keep the field in step.
    ref.listen(myStatusProvider, (_, status) {
      _text.text = status?.text ?? '';
    });
    final status = ref.watch(myStatusProvider);
    final colors = context.colors;
    final metrics = context.metrics;
    final meta = metrics.meta.copyWith(color: colors.muted);
    return ValueListenableBuilder(
      valueListenable: _text,
      builder: (context, value, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s3),
        children: [
          BambooTextField(
            label: 'Your note',
            showLabel: false,
            controller: _text,
            maxLength: statusMaxLength,
            placeholder: 'Share a thought with your matches…',
          ),
          Text(
            '${value.text.runes.length}/$statusMaxLength',
            textAlign: TextAlign.right,
            style: meta,
          ),
          if (status != null)
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: context.ui(Spacing.s1),
              children: [
                EmojiText(
                  status.text,
                  style: metrics.label.copyWith(
                    color: colors.ink,
                    fontWeight: FontWeight.w400,
                  ),
                ),
                Text(
                  'updated ${timeAgo(status.updatedAt, DateTime.now())}',
                  style: meta,
                ),
              ],
            ),
          if (_error.isNotEmpty) FieldError(_error),
          Row(
            spacing: context.ui(Spacing.s3),
            children: [
              Expanded(
                child: Button(
                  label: 'Save',
                  small: true,
                  disabled: value.text.trim() == (status?.text ?? ''),
                  loading: _saving,
                  onPressed: () => _save(_text.text),
                ),
              ),
              if (status != null)
                TextLink(
                  text: 'Clear',
                  label: 'Clear note',
                  style: metrics.label,
                  padding: EdgeInsets.symmetric(
                    horizontal: context.ui(Spacing.s3),
                  ),
                  onTap: _saving ? null : () => _save(''),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Appearance extends ConsumerWidget {
  const _Appearance();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(settingsProvider);
    final notifier = ref.read(settingsProvider.notifier);
    final themes = [
      (ThemeMode.system, 'System', MdiIcons.themeLightDark),
      (ThemeMode.light, 'Light', MdiIcons.whiteBalanceSunny),
      (ThemeMode.dark, 'Dark', MdiIcons.moonWaningCrescent),
    ];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s3),
      children: [
        Row(
          spacing: context.ui(Spacing.s2),
          children: [
            for (final (mode, label, icon) in themes)
              Expanded(
                child: BambooChip(
                  fill: true,
                  role: ChipRole.radio,
                  label: label,
                  icon: icon,
                  selected: settings.themeMode == mode,
                  onPressed: () => notifier.setThemeMode(mode),
                ),
              ),
          ],
        ),
        _ScalePicker(
          label: 'Text size',
          value: settings.textScale,
          onChanged: notifier.setTextScale,
        ),
        _ScalePicker(
          label: 'UI size',
          value: settings.uiScale,
          onChanged: notifier.setUiScale,
        ),
      ],
    );
  }
}

// Two chips per row, so "Extra large" fits.
class _ScalePicker extends StatelessWidget {
  const _ScalePicker({
    required this.label,
    required this.value,
    required this.onChanged,
  });

  final String label;
  final double value;
  final ValueChanged<double> onChanged;

  @override
  Widget build(BuildContext context) {
    final gap = context.ui(Spacing.s2);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: gap,
      children: [
        Text(
          label,
          style: context.metrics.label.copyWith(color: context.colors.ink),
        ),
        for (var row = 0; row < scaleSteps.length; row += 2)
          Row(
            spacing: gap,
            children: [
              for (final step in scaleSteps.skip(row).take(2))
                Expanded(
                  child: BambooChip(
                    fill: true,
                    role: ChipRole.radio,
                    label: step.label,
                    semanticLabel: '$label: ${step.label}',
                    selected: value == step.value,
                    onPressed: () => onChanged(step.value),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}

class _PlanSummary extends StatelessWidget {
  const _PlanSummary({required this.tier, required this.boost});

  final TierId tier;
  final Boost boost;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    final free = tier == TierId.free;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s3),
      children: [
        // The price drops below the name when both do not fit on one line.
        Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: context.ui(Spacing.s2),
          children: [
            Row(
              mainAxisSize: MainAxisSize.min,
              spacing: context.ui(Spacing.s2),
              children: [
                Flexible(
                  child: Text(
                    tier.label,
                    style: metrics.lead.copyWith(color: colors.ink),
                  ),
                ),
                TierBadge(tier: tier),
              ],
            ),
            Text(
              formatPrice(tier),
              style: metrics.label.copyWith(
                color: colors.muted,
                fontWeight: FontWeight.w400,
              ),
            ),
          ],
        ),
        Text(
          free
              ? 'Unlimited likes, see who liked you and no ads from ${formatPrice(TierId.plus)}. Test mode: no real payment.'
              : 'Thank you for supporting BamBoo. Test mode: no real payment.',
          style: metrics.caption.copyWith(color: colors.muted),
        ),
        Button(
          variant: free ? ButtonVariant.primary : ButtonVariant.secondary,
          icon: MdiIcons.starFourPoints,
          label: free ? 'Upgrade' : 'Manage subscription',
          small: true,
          onPressed: () =>
              context.push(free ? Routes.paywall : Routes.subscription),
        ),
        if (tierHasPerk(tier, Perk.boost)) BoostRow(boost: boost),
      ],
    );
  }
}
