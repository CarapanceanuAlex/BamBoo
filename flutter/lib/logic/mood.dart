import 'tiers.dart';

// The same limits as expo/src/moodPosts.ts and the backend.
const maxCommentLength = 300;
const maxCaptionLength = 300;
// Coin prices a creator can pick for a paywalled post.
const coinPricePresets = [5, 15, 30, 50, 100];
const defaultCoinPrice = 15;

// The lock fields to send: nothing unless paywalled; a price and/or a plan.
({int? coinPrice, TierId? requiredTier}) paywallFields({
  required bool paywalled,
  int? coinPrice,
  TierId? requiredTier,
}) => paywalled
    ? (coinPrice: coinPrice, requiredTier: requiredTier)
    : (coinPrice: null, requiredTier: null);

// What the creator sees on their own post, null for a free one.
String? paywallLabel({int? coinPrice, TierId? requiredTier}) {
  final parts = [
    ?requiredTier?.label,
    if (coinPrice != null) '$coinPrice coins',
  ];
  return parts.isEmpty ? null : 'Paywalled · ${parts.join(' or ')}';
}
