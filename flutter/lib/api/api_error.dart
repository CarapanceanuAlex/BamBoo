import '../logic/tiers.dart';

// Thrown for expected failures; the message is safe to show to the user. status mirrors an HTTP status.
// A paid-tier limit adds code ("limit_reached" or "upgrade_required") and the perk to show on the paywall.
class ApiError implements Exception {
  const ApiError(this.message, {this.status, this.code, this.perk});

  final String message;
  final int? status;
  final String? code;
  final Perk? perk;

  @override
  String toString() => 'ApiError($status): $message';
}

// Only ApiError text is meant for users; anything else gets the generic message.
String userMessage(
  Object error, [
  String fallback = 'Something went wrong. Try again.',
]) => error is ApiError ? error.message : fallback;

// The perk a paywall should highlight when this error is a plan limit.
Perk? limitPerk(Object error) =>
    error is ApiError && error.code != null ? error.perk : null;
