import 'package:auth0_flutter/auth0_flutter.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../config.dart';

// The stored login can no longer be renewed; the user has to log in again.
class LoginExpired implements Exception {
  const LoginExpired();
}

// The part of Auth0 the session needs, so tests can fake it.
abstract interface class AuthClient {
  // The stored session's user id, or null when signed out.
  Future<String?> restore();
  // The user id, or null when the user cancelled.
  Future<String?> logIn({required bool signUp});
  // False when the user cancelled.
  Future<bool> logOut();
  // Drops the stored login, without the browser.
  Future<void> forget();
  // Replaces the stored login with a fresh one; answers the address it carries.
  Future<String?> renewEmail();
  // Asks Auth0 to email a link for choosing a new password.
  Future<void> resetPassword(String email);
  // Throws LoginExpired when only a new login helps.
  Future<String> accessToken();
}

// Must match the auth0Scheme in android/app/build.gradle.kts.
const _scheme = 'bamboo';
const _scopes = {'openid', 'profile', 'email', 'offline_access'};

class Auth0Client implements AuthClient {
  Auth0Client(String domain, String clientId, this._audience)
    : _auth0 = Auth0(domain, clientId);

  final Auth0 _auth0;
  final String _audience;

  @override
  Future<String?> restore() async =>
      (await _auth0.credentialsManager.user())?.sub;

  @override
  Future<String?> logIn({required bool signUp}) async {
    try {
      final credentials = await _auth0
          .webAuthentication(scheme: _scheme)
          .login(
            audience: _audience.isEmpty ? null : _audience,
            scopes: _scopes,
            // Universal Login opens on the sign-up tab.
            parameters: signUp ? const {'screen_hint': 'signup'} : const {},
          );
      return credentials.user.sub;
    } on WebAuthenticationException catch (error) {
      if (error.isUserCancelledException) return null;
      rethrow;
    }
  }

  @override
  Future<bool> logOut() async {
    try {
      await _auth0.webAuthentication(scheme: _scheme).logout();
      return true;
    } on WebAuthenticationException catch (error) {
      if (error.isUserCancelledException) return false;
      rethrow;
    }
  }

  @override
  Future<void> forget() => _auth0.credentialsManager.clearCredentials();

  @override
  Future<String?> renewEmail() async =>
      (await _auth0.credentialsManager.renewCredentials()).user.email;

  @override
  Future<void> resetPassword(String email) =>
      _auth0.api.resetPassword(email: email, connection: auth0DbConnection);

  @override
  Future<String> accessToken() async {
    if (_audience.isEmpty) {
      throw const ApiError(
        'The Auth0 API audience is not configured.',
        status: 503,
      );
    }
    // The login asked for this audience, so the stored (and renewed) token is made for the API.
    try {
      return (await _auth0.credentialsManager.credentials()).accessToken;
    } on CredentialsManagerException catch (error) {
      if (error.isNoCredentialsFound ||
          error.isNoRefreshTokenFound ||
          error.isSessionExpired ||
          (error.isTokenRenewFailed && !error.isRetryable)) {
        throw const LoginExpired();
      }
      rethrow;
    }
  }
}

// Null when the build has no Auth0 domain or client id.
final authClientProvider = Provider<AuthClient?>(
  (ref) => auth0Domain.isEmpty || auth0ClientId.isEmpty
      ? null
      : Auth0Client(auth0Domain, auth0ClientId, auth0Audience),
);
