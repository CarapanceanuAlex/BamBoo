import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../models/user.dart';
import 'auth_client.dart';
import 'photos.dart';

// loading: Auth0 restores the session and the profile loads; error: that profile load failed.
enum SessionStatus { loading, signedOut, signedIn, error }

@immutable
class Session {
  const Session(this.status, [this.user, this.notice]);

  final SessionStatus status;
  final User? user;
  // Shown on the welcome screen: something went wrong while signing out.
  final String? notice;

  bool get signedIn => status == SessionStatus.signedIn;
  // Signed in with a finished profile: may use the app.
  bool get ready => signedIn && user?.profile != null;
}

// The keystore or a token renewal can stall; the app must not sit on the spinner.
const _authTimeout = Duration(seconds: 20);

// Auth0 owns who the user is; the profile comes from the backend, identified by the Auth0 `sub`.
class SessionNotifier extends Notifier<Session> {
  // Bumped on login, retry and logout, so late results of an earlier one are dropped.
  int _run = 0;
  String? _sub;
  // The address this app just saved; the access token still carries the old one until renewed.
  String? _newEmail;
  Future<void>? _deleting;

  @override
  Session build() {
    final auth = ref.watch(authClientProvider);
    if (auth == null) return const Session(SessionStatus.signedOut);
    unawaited(_restore(auth, _run));
    return const Session(SessionStatus.loading);
  }

  Future<void> _restore(AuthClient auth, int run) async {
    String? sub;
    try {
      sub = await auth.restore().timeout(_authTimeout);
    } catch (error) {
      debugPrint('Could not restore the session: $error');
    }
    if (!ref.mounted || run != _run) return;
    if (sub == null) {
      state = const Session(SessionStatus.signedOut);
      return;
    }
    _sub = sub;
    await _load(run);
  }

  Future<void> _load(int run) async {
    state = const Session(SessionStatus.loading);
    Session next;
    try {
      final sub = _sub!;
      final token = await getApiAccessToken();
      final user = await ref.read(apiClientProvider).getMe(token, sub);
      next = Session(SessionStatus.signedIn, user);
    } on LoginExpired {
      next = const Session(SessionStatus.signedOut);
    } catch (error) {
      debugPrint('Could not load user data: $error');
      next = const Session(SessionStatus.error);
    }
    if (ref.mounted && run == _run) state = next;
  }

  // Loads the profile again after an error.
  Future<void> retry() async {
    if (_sub != null) await _load(++_run);
  }

  // Opens Universal Login. False when the user cancelled.
  Future<bool> logIn({bool signUp = false}) async {
    final String? sub;
    try {
      sub = await ref.read(authClientProvider)!.logIn(signUp: signUp);
    } catch (error) {
      debugPrint('Auth0 login failed: $error');
      throw const ApiError('Could not log in. Try again.');
    }
    if (sub == null) return false;
    _sub = sub;
    _newEmail = null;
    unawaited(_load(++_run));
    return true;
  }

  Future<void> logOut() async {
    try {
      if (!await ref.read(authClientProvider)!.logOut()) return;
    } catch (error) {
      debugPrint('Auth0 logout failed: $error');
      throw const ApiError('Could not log out. Try again.');
    }
    _run++;
    _sub = null;
    _newEmail = null;
    state = const Session(SessionStatus.signedOut);
  }

  // A second tap while this runs gets the same call: the account is deleted once.
  Future<void> deleteAccount() =>
      _deleting ??= _delete().whenComplete(() => _deleting = null);

  // Throws while the account still exists; afterwards the local session always ends.
  Future<void> _delete() async {
    final run = _run;
    await ref.read(apiClientProvider).deleteAccount(await getApiAccessToken());
    if (!ref.mounted || run != _run) return;
    // No more calls with this login: the backend would create the account again.
    _run++;
    _sub = null;
    _newEmail = null;
    final auth = ref.read(authClientProvider)!;
    String? notice;
    // Before the browser: an app killed there must not come back signed in.
    try {
      await auth.forget();
    } catch (error) {
      debugPrint('Could not drop the stored login: $error');
    }
    try {
      await auth.logOut();
    } catch (error) {
      debugPrint('Auth0 logout failed: $error');
      notice = 'Your account was deleted, but signing out of Auth0 failed.';
    }
    if (ref.mounted) {
      state = Session(SessionStatus.signedOut, null, notice);
    }
  }

  Future<void> updateEmail(String email) async {
    final run = _run;
    final saved = await ref
        .read(apiClientProvider)
        .updateEmail(email, await getApiAccessToken());
    if (!ref.mounted || run != _run) return;
    _showEmail(saved.email);
    // The stored token still carries the old address, also after a restart.
    try {
      final email = await ref
          .read(authClientProvider)!
          .renewEmail()
          .timeout(_authTimeout);
      if (!ref.mounted || run != _run) return;
      if (email != null && email.isNotEmpty) _showEmail(email);
    } catch (error) {
      // The change itself succeeded.
      debugPrint('Could not renew the login: ${error.runtimeType}');
    }
  }

  void _showEmail(String email) {
    _newEmail = email;
    final user = state.user!;
    state = Session(
      SessionStatus.signedIn,
      User(id: user.id, email: email, profile: user.profile),
    );
  }

  // Password logins only; the link goes to the address Auth0 has.
  Future<void> requestPasswordReset() async {
    const failed = ApiError('Could not send the email. Try again.');
    final email = state.user?.email ?? '';
    if (email.isEmpty) throw failed;
    try {
      await ref
          .read(authClientProvider)!
          .resetPassword(email)
          .timeout(_authTimeout);
    } catch (error) {
      debugPrint('Password reset failed: ${error.runtimeType}');
      throw failed;
    }
  }

  // Uploads the new photos, then saves fields and photo order together. The server removes replaced ones.
  Future<void> saveProfile(UserProfile profile) async {
    final run = _run;
    final saved = {
      for (final photo in state.user?.profile?.photos ?? const <Photo>[])
        photo.id,
    };
    final api = ref.read(apiClientProvider);
    final token = await getApiAccessToken();
    final uploaded = <Photo>[];
    final photos = <Photo>[];

    Future<void> cleanUp() => Future.wait([
      for (final photo in uploaded)
        api.deletePhoto(photo.id, token).catchError((Object error) {
          debugPrint('Could not clean up uploaded photo: $error');
        }),
    ]);

    try {
      for (final photo in profile.photos) {
        if (saved.contains(photo.id)) {
          photos.add(photo);
          continue;
        }
        final Uint8List bytes;
        try {
          bytes = await XFile(photo.url).readAsBytes();
        } catch (_) {
          throw const ApiError('Could not read the selected photo.');
        }
        final result = await api.uploadPhoto(bytes, token);
        uploaded.add(result);
        photos.add(result);
      }
    } catch (_) {
      await cleanUp();
      rethrow;
    }
    final User user;
    try {
      user = await api.updateProfile(profile.copyWith(photos: photos), token);
    } on ApiError catch (error) {
      // After a 500 or a lost connection the profile may be saved and use these photos.
      final status = error.status;
      if (status != null && (status < 500 || status == 502)) await cleanUp();
      rethrow;
    }
    // Logged out or switched user meanwhile.
    if (ref.mounted && run == _run) {
      state = Session(
        SessionStatus.signedIn,
        User(
          id: user.id,
          email: _newEmail ?? user.email,
          profile: user.profile,
        ),
      );
    }
  }

  // A live API token; throws when signed out or not configured.
  Future<String> getApiAccessToken() async {
    if (!ref.read(apiClientProvider).configured) {
      throw const ApiError('The backend URL is not configured.', status: 503);
    }
    const signedOut = ApiError('You are not logged in.', status: 401);
    final sub = _sub;
    if (sub == null) throw signedOut;
    final token = await ref
        .read(authClientProvider)!
        .accessToken()
        .timeout(_authTimeout);
    // The user logged out or changed while the token was on its way.
    if (sub != _sub) throw signedOut;
    return token;
  }
}

final sessionProvider = NotifierProvider<SessionNotifier, Session>(
  SessionNotifier.new,
);
