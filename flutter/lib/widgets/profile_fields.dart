import 'package:flutter/material.dart';

import '../logic/interests.dart';
import '../logic/profile.dart';
import '../state/profile_draft.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';
import 'interest_picker.dart';
import 'photo_grid.dart';
import 'text_field.dart';

Widget _labelled(BuildContext context, String label, List<Widget> children) =>
    Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s2),
      children: [
        Text(
          label,
          style: context.metrics.label.copyWith(color: context.colors.ink),
        ),
        ...children,
      ],
    );

class NameAgeFields extends StatelessWidget {
  const NameAgeFields(this.draft, {super.key});

  final ProfileDraft draft;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: context.ui(Spacing.s4),
    children: [
      BambooTextField(
        label: 'Name',
        controller: draft.name,
        maxLength: nameMaxLength,
        textCapitalization: TextCapitalization.words,
        error: draft.error(ProfileField.name),
      ),
      BambooTextField(
        label: 'Age',
        controller: draft.age,
        keyboardType: TextInputType.number,
        maxLength: 2,
        error: draft.error(ProfileField.age),
      ),
    ],
  );
}

class PhotosField extends StatelessWidget {
  const PhotosField(this.draft, {super.key});

  final ProfileDraft draft;

  @override
  Widget build(BuildContext context) => _labelled(context, 'Photos', [
    PhotoGrid(
      photos: draft.photos,
      onChanged: draft.updatePhotos,
      error: draft.error(ProfileField.photos),
    ),
  ]);
}

class BioField extends StatelessWidget {
  const BioField(this.draft, {super.key});

  final ProfileDraft draft;

  @override
  Widget build(BuildContext context) => BambooTextField(
    label: 'Bio',
    controller: draft.bio,
    maxLength: bioMaxLength,
    multiline: true,
    error: draft.error(ProfileField.bio),
  );
}

class InterestsField extends StatelessWidget {
  const InterestsField(this.draft, {super.key});

  final ProfileDraft draft;

  @override
  Widget build(BuildContext context) => _labelled(context, 'Interests', [
    InterestPicker(
      selected: draft.interests,
      onChanged: (value) => draft.interests = value,
      max: maxInterests,
    ),
    if (draft.error(ProfileField.interests) case final error?)
      FieldError(error),
  ]);
}

class LocationField extends StatelessWidget {
  const LocationField(this.draft, {super.key});

  final ProfileDraft draft;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: context.ui(Spacing.s4),
    children: [
      BambooTextField(
        label: 'Location',
        controller: draft.location,
        maxLength: locationMaxLength,
        textCapitalization: TextCapitalization.words,
        onChanged: (_) => draft.cityTyped(),
        error: draft.error(ProfileField.location),
      ),
      Button(
        variant: ButtonVariant.secondary,
        icon: MdiIcons.crosshairsGps,
        label: draft.locating ? 'Locating…' : 'Use my location',
        loading: draft.locating,
        onPressed: () => draft.locate(auto: false),
      ),
      if (draft.locationNote.isNotEmpty)
        Text(
          draft.locationNote,
          style: context.metrics.caption.copyWith(color: context.colors.muted),
        ),
    ],
  );
}
