// How a perk's value animates on the upgrade and downgrade pages: counting between two numbers when there are
// numbers, else a pop (upgrade) or a shake (downgrade) on the final text.

export type PerkTween = {
  // Integer path; empty when nothing counts.
  from: number;
  to: number;
  // Text around the number, e.g. "Back to " + n + " per day".
  render: (n: number) => string;
  // Shown when the count ends (may differ from render(to): "Unlimited").
  final: string;
};

const leadingNumber = (text: string | null) => {
  const match = text?.match(/^(\d+)(.*)$/);
  return match ? { n: Number(match[1]), rest: match[2] } : null;
};

// Upgrade: from the Free value up to the plan's. "Unlimited" races up past the Free number, then shows the word.
export function upgradeTween(
  freeValue: string | null,
  planValue: string,
): PerkTween | null {
  const from = leadingNumber(freeValue);
  const to = leadingNumber(planValue);
  if (from && to && to.n > from.n) {
    return {
      from: from.n,
      to: to.n,
      render: (n) => `${n}${to.rest}`,
      final: planValue,
    };
  }
  if (from && !to) {
    return {
      from: from.n,
      to: from.n * 4,
      render: (n) => `${n}${from.rest}`,
      final: planValue,
    };
  }
  return null;
}

// Downgrade: counts down to the Free value, from the plan's number or (for "Unlimited") from triple the Free one.
export function downgradeTween(
  planValue: string,
  freeValue: string | null,
): PerkTween | null {
  const to = leadingNumber(freeValue);
  if (!to) return null;
  const from = leadingNumber(planValue);
  const start = from ? from.n : to.n * 3;
  if (start <= to.n) return null;
  return {
    from: start,
    to: to.n,
    render: (n) => `Back to ${n}${to.rest}`,
    final: `Back to ${freeValue}`,
  };
}

// Ease-out step between from and to; the last step lands exactly on `to`.
export function tweenValue(
  from: number,
  to: number,
  step: number,
  steps: number,
): number {
  const t = Math.min(1, step / steps);
  return Math.round(from + (to - from) * (1 - (1 - t) ** 3));
}
