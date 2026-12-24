// Text size and UI size steps. Text size multiplies the named font sizes; UI size multiplies spacing and sizes.
const scaleSteps = [
  (value: 0.875, label: 'Small'),
  (value: 1.0, label: 'Medium'),
  (value: 1.125, label: 'Large'),
  (value: 1.25, label: 'Extra large'),
];

const defaultScale = 0.875;

bool isScaleValue(Object? value) =>
    scaleSteps.any((step) => step.value == value);

// Rounds to whole pixels so scaled icons and avatars stay crisp.
double scaled(double px, double scale) => (px * scale).roundToDouble();
