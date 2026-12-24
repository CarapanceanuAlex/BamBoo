import 'dart:convert';

// Same shape check as the backend: one @, no spaces, a dot in the domain.
final _email = RegExp(r'^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$');

// The backend counts bytes here.
bool isValidEmail(String email) =>
    utf8.encode(email).length <= 254 && _email.hasMatch(email);

const _providers = {
  'google-oauth2': 'Google',
  'facebook': 'Facebook',
  'apple': 'Apple',
  'github': 'GitHub',
  'twitter': 'X',
  'linkedin': 'LinkedIn',
  'windowslive': 'Microsoft',
  'microsoft-account': 'Microsoft',
};

// Auth0 ids look like `<connection>|<id>`; only the database connection (`auth0`) has a password
// to change. Null for that one, else the name of the social provider.
String? socialProvider(String userId) {
  final connection = userId.split('|').first;
  if (connection == 'auth0') return null;
  if (connection.isEmpty) return 'your provider';
  return _providers[connection] ??
      '${connection[0].toUpperCase()}${connection.substring(1)}';
}
