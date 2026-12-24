import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../storage/preferences.dart';

// Whether the intro slides were seen; they show once per device.
class OnboardingNotifier extends Notifier<bool> {
  @override
  bool build() => loadOnboardingSeen(ref.watch(preferencesProvider));

  void markSeen() {
    state = true;
    saveOnboardingSeen(ref.read(preferencesProvider));
  }
}

final onboardingProvider = NotifierProvider<OnboardingNotifier, bool>(
  OnboardingNotifier.new,
);
