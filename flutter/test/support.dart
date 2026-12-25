import 'dart:convert';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/app.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/launcher.dart';
import 'package:bamboo/state/location.dart';
import 'package:bamboo/state/mood.dart';
import 'package:bamboo/state/photos.dart';
import 'package:bamboo/storage/preferences.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

const userId = 'auth0|test-user';

class FakeAuth implements AuthClient {
  FakeAuth({this.stored});

  // The restored session's user id.
  String? stored;
  // What the next login returns; null is a cancelled one.
  String? loginResult = userId;
  bool cancelLogOut = false;
  // What only the browser logout throws.
  Object? logOutError;
  Object? resetError;
  // Emails a reset link was asked for.
  final List<String> resets = [];
  int logOuts = 0;
  int forgotten = 0;
  // What was still stored when the browser logout opened.
  String? storedAtLogOut;
  // The token renewal; null answers no address.
  Future<String?> Function()? onRenew;
  bool expired = false;
  Object? error;
  final List<bool> signUps = [];

  @override
  Future<String?> restore() async => stored;

  @override
  Future<String?> logIn({required bool signUp}) async {
    signUps.add(signUp);
    if (error != null) throw error!;
    return loginResult;
  }

  @override
  Future<bool> logOut() async {
    logOuts++;
    storedAtLogOut = stored;
    if (error != null) throw error!;
    if (logOutError != null) throw logOutError!;
    return !cancelLogOut;
  }

  @override
  Future<void> forget() async {
    forgotten++;
    stored = null;
  }

  @override
  Future<String?> renewEmail() async => onRenew?.call();

  @override
  Future<void> resetPassword(String email) async {
    if (resetError != null) throw resetError!;
    resets.add(email);
  }

  @override
  Future<String> accessToken() async {
    if (expired) throw const LoginExpired();
    return 'test-access-token';
  }
}

Map<String, Object?> meBody({bool profile = false, String id = userId}) => {
  'id': id,
  'email': 'panda@example.com',
  'profile': profile
      ? {
          'name': 'Bao',
          'age': 24,
          'bio': 'Here for the bamboo.',
          'photos': [
            {
              'id': 'p1',
              'url': 'https://photos.example/p1',
              'thumbUrl': 'https://photos.example/p1',
              'alt': 'Your photo',
              'source': 'user',
            },
          ],
          'interests': ['tea', 'hiking', 'books'],
          'location': 'Chengdu',
          'species': 'giant',
        }
      : null,
};

// UTF-8 like Go: previews and messages hold emoji.
http.Response jsonResponse(Object? body, [int status = 200]) =>
    http.Response.bytes(utf8.encode(jsonEncode(body)), status);

ApiClient fakeApi(
  Future<http.Response> Function(http.Request) handler, {
  String baseUrl = 'http://localhost:8080',
}) => ApiClient(
  client: MockClient(handler),
  baseUrl: baseUrl,
  // The plugin has no platform side in tests.
  timeZone: () async => 'Europe/Paris',
);

Map<String, Object?> pandaBody(
  String id,
  String name, {
  int age = 25,
  num? distanceKm = 4,
  List<String> interests = const ['tea', 'naps', 'gym'],
  List<Object?> photos = const [],
  String? tier,
}) => {
  'id': id,
  'kind': 'user',
  'name': name,
  'species': 'giant',
  'age': age,
  'bio': 'Bamboo first.',
  'photos': photos,
  'interests': interests,
  'location': 'Chengdu, China',
  'distanceKm': ?distanceKm,
  'tier': ?tier,
};

typedef Handler = Future<http.Response> Function(http.Request request);

// A backend with one user; `on` replaces the answer of one "METHOD /path".
class FakeBackend {
  final requests = <http.Request>[];
  final on = <String, Handler>{};
  bool hasProfile = true;
  List<Map<String, Object?>> pandas = [
    pandaBody('a', 'Ann'),
    pandaBody('b', 'Ben'),
    pandaBody('c', 'Cleo'),
  ];
  Map<String, Object?> preferences = {
    'minAge': 18,
    'maxAge': 99,
    'maxDistanceKm': null,
    'interests': <String>[],
  };
  String tier = 'free';
  int likes = 0;
  int superLikes = 0;
  int undos = 0;
  Duration resetsIn = const Duration(days: 1);
  int _photos = 0;

  // Chat side, with the rules of chat.go, reply.go and safety.go.
  final matches = <Map<String, Object?>>[];
  final messages = <String, List<Map<String, Object?>>>{};
  final blocked = <String>{};
  // Pandas whose like of you makes yours mutual.
  final mutual = <String>{};
  List<Map<String, Object?>> likers = [];
  // Wallet and payments, with the rules of wallet.go, payments.go and subscription.go.
  final wallet = <String, int>{
    'bamboo': 30,
    'coins': 7,
    'lanterns': 0,
    'flutes': 0,
    'extraSuperLikes': 0,
    'extraUndos': 0,
  };
  // Null while today's bamboo can be claimed.
  String? nextDailyClaimAt;
  String? likesUnlockedUntil;
  final _spent = <String>{};
  // Payments by id; a test flips `status` as Mollie would.
  final payments = <String, Map<String, String>>{};
  final _credited = <String>{};
  // The checkout the running plan came from.
  int _planFrom = 0;
  String? status;
  String id = userId;
  // The address in the token, and a change the token does not carry yet.
  String email = 'panda@example.com';
  String? changedEmail;

  // What renewing the token does.
  Future<String?> renewToken() async => email = changedEmail ?? email;
  // The saved profile, once PUT /me/profile replaced the default one.
  Object? profile;
  bool deleted = false;
  final privacy = <String, bool>{
    'showDistance': true,
    'showStatus': true,
    'paused': false,
  };
  final notifications = <String, bool>{
    'newMatches': true,
    'messages': true,
    'superLikes': true,
    'earnings': true,
  };
  String? renewsAt;
  Map<String, Object?> boost = {
    'availableAt': '2026-01-01T00:00:00Z',
    'activeUntil': null,
  };
  bool gifsConfigured = true;
  List<Map<String, Object?>> gifs = [];
  final _uploads = <String>{};
  int _sequence = 0;

  // The notification feed, oldest first.
  final events = <Map<String, Object?>>[];

  Map<String, Object?> addEvent(
    String kind, {
    String? pandaId,
    String? matchId,
    int? coins,
  }) {
    final event = <String, Object?>{
      'id': '${++_sequence}',
      'kind': kind,
      'createdAt': _now(),
      'pandaId': ?pandaId,
      'matchId': ?matchId,
      'coins': ?coins,
    };
    events.add(event);
    return event;
  }

  // Bamboon, with the rules of mood.go.
  final posts = <Map<String, Object?>>[];
  final comments = <String, List<Map<String, Object?>>>{};
  final unlocked = <String>{};
  final _commentLikes = <String>{};

  // Newest first, as the server lists them.
  Map<String, Object?> addPost(
    String id, {
    String creator = 'a',
    String caption = 'Bamboo lunch :happy:',
    int? coinPrice,
    String? requiredTier,
    Map<String, Object?>? video,
  }) {
    final post = <String, Object?>{
      'id': id,
      'creator': creator,
      'caption': caption,
      'video': ?video,
      'postedAt': '2026-12-24T08:00:00Z',
      'likes': <String>{},
      'coinPrice': ?coinPrice,
      'requiredTier': ?requiredTier,
    };
    posts.add(post);
    comments[id] = [];
    return post;
  }

  // A comment as if someone else had written it.
  Map<String, Object?> addComment(
    String postId,
    String text, {
    String author = 'b',
    String? parentId,
    String? replyTo,
    Map<String, Object?> extra = const {},
  }) {
    final comment = <String, Object?>{
      'id': 'c${++_sequence}',
      'postId': postId,
      'authorId': author,
      'text': text,
      'parentId': ?parentId,
      'replyToAuthorId': ?replyTo,
      'createdAt': _now(),
      ...extra,
    };
    comments[postId]!.insert(0, comment);
    return comment;
  }

  static const _ranks = {'free': 0, 'plus': 1, 'premium': 2};

  bool _locked(Map<String, Object?> post) {
    final required = post['requiredTier'] as String?;
    final price = post['coinPrice'] as int?;
    if (post['creator'] == 'me' ||
        unlocked.contains(post['id']) ||
        (required == null && price == null)) {
      return false;
    }
    return required == null || _ranks[tier]! < _ranks[required]!;
  }

  List<Map<String, Object?>> _visibleComments(String postId) {
    final all = comments[postId] ?? const <Map<String, Object?>>[];
    final byId = {for (final c in all) c['id']: c};
    return [
      for (final c in all)
        if (!blocked.contains(c['authorId']) &&
            (c['parentId'] == null ||
                !blocked.contains(byId[c['parentId']]?['authorId'])))
          c,
    ];
  }

  Map<String, Object?> _commentBody(Map<String, Object?> c) => {
    for (final entry in c.entries)
      if (entry.key != 'clientId') entry.key: entry.value,
    'likeCount': _commentLikes.contains(c['id']) ? 1 : 0,
    'likedByMe': _commentLikes.contains(c['id']),
    'author': ?_panda(c['authorId'] as String),
  };

  Map<String, Object?> postBody(Map<String, Object?> post) {
    final id = post['id'] as String;
    final locked = _locked(post);
    final url = locked ? '' : 'https://photos.example/$id';
    final likes = post['likes'] as Set<String>;
    return {
      'id': id,
      'pandaId': post['creator'],
      'caption': post['caption'],
      'media': post['video'] != null
          ? {'kind': 'video', 'video': post['video']}
          : {
              'kind': 'photo',
              'photo': {
                'id': 'ph-$id',
                'url': url,
                'thumbUrl': url,
                'alt': 'A post photo',
                'source': 'user',
              },
            },
      'postedAt': post['postedAt'],
      'likeCount': likes.length,
      'likedByMe': likes.contains(userId),
      'commentCount': _visibleComments(id).length,
      'locked': locked,
      'requiredTier': ?post['requiredTier'],
      'coinPrice': ?post['coinPrice'],
      'panda': ?_panda(post['creator'] as String),
    };
  }

  http.Response _createPost(http.Request request) {
    final body = utf8.decode(request.bodyBytes, allowMalformed: true);
    String field(String name) =>
        RegExp(
          'name="$name"\r\n(?:[^\r\n]+\r\n)*\r\n(.*?)\r\n--',
          dotAll: true,
        ).firstMatch(body)?[1] ??
        '';
    final caption = field('caption').trim();
    final price = field('coinPrice');
    final required = field('requiredTier');
    if (caption.runes.length > 300) {
      return _bad('Captions can be up to 300 characters.');
    }
    final coins = int.tryParse(price);
    if (price.isNotEmpty &&
        (coins == null || coins < 5 || coins > 100 || coins % 5 != 0)) {
      return _bad('A price is 5 to 100 coins, in steps of 5.');
    }
    if (required.isNotEmpty && required != 'plus' && required != 'premium') {
      return _bad('That plan cannot unlock a post.');
    }
    if (!body.contains('name="photo"')) return _bad('Add a photo.');
    final post = addPost(
      'new${++_sequence}',
      creator: 'me',
      caption: caption,
      coinPrice: coins,
      requiredTier: required.isEmpty ? null : required,
    );
    posts
      ..remove(post)
      ..insert(0, post);
    return jsonResponse(postBody(post), 201);
  }

  http.Response _comment(Map<String, Object?> post, http.Request request) {
    final id = post['id'] as String;
    final input = jsonDecode(request.body) as Map<String, dynamic>;
    final clientId = input['clientId'] as String? ?? '';
    final stored = comments[id]!
        .where((c) => c['authorId'] == 'me' && c['clientId'] == clientId)
        .firstOrNull;
    if (stored != null) return jsonResponse(_commentBody(stored));
    if (_locked(post)) {
      return jsonResponse({'error': 'Unlock this post to comment.'}, 403);
    }
    final text = (input['text'] as String? ?? '').trim();
    final gif = input['gif'] as Map<String, dynamic>?;
    final gift = input['gift'] as Map<String, dynamic>?;
    if (clientId.trim().isEmpty || clientId.length > 100) {
      return _bad('A client id is required.');
    }
    if (gif != null &&
        !(gif['url'] as String).startsWith('https://static.klipy.com/')) {
      return _bad('That GIF cannot be used.');
    }
    if (text.isEmpty && gif == null && gift == null) {
      return _bad('Write a comment first.');
    }
    if (text.runes.length > 300) {
      return _bad('Keep comments under 300 characters.');
    }
    final target = input['replyTo'] == null
        ? null
        : _visibleComments(id)
              .where((c) => c['id'] == input['replyTo'])
              .firstOrNull;
    if (input['replyTo'] != null && target == null) {
      return jsonResponse({'error': 'That comment is gone.'}, 404);
    }
    if (gift != null) {
      final count = gift['count'] as int;
      final (column, name) = switch (gift['kind']) {
        'lantern' => ('lanterns', 'lanterns'),
        'flute' => ('flutes', 'flutes'),
        _ => ('bamboo', 'bamboo'),
      };
      if (count < 1 || count > 99) {
        return _bad('Choose a gift count from 1 to 99.');
      }
      final owned = wallet[column]!;
      if (owned < count) {
        return _bad(
          owned == 0
              ? "You don't have any $name left."
              : 'You only have $owned $name.',
        );
      }
      // A tip on my own post stays with me.
      if (post['creator'] != 'me') wallet[column] = owned - count;
    }
    final saved = addComment(
      id,
      text,
      author: 'me',
      parentId: (target?['parentId'] ?? target?['id']) as String?,
      replyTo: target?['authorId'] as String?,
      extra: {'clientId': clientId, 'gif': ?gif, 'gift': ?gift},
    );
    return jsonResponse(_commentBody(saved), 201);
  }

  http.Response? _mood(http.Request request, String key) {
    final path = key.split(' ').last.split('/');
    Map<String, Object?>? post(String id) => posts
        .where((p) => p['id'] == id && !blocked.contains(p['creator']))
        .firstOrNull;
    http.Response gone() => jsonResponse({'error': 'Post not found.'}, 404);
    bool liked() => (jsonDecode(request.body) as Map)['liked'] as bool;
    switch ((request.method, path)) {
      case ('GET', ['', 'mood', 'posts']):
        return jsonResponse([
          for (final p in posts)
            if (!blocked.contains(p['creator'])) postBody(p),
        ]);
      case ('POST', ['', 'mood', 'posts']):
        return _createPost(request);
      case ('DELETE', ['', 'mood', 'posts', final id]):
        final found = post(id);
        if (found == null) return gone();
        if (found['creator'] != 'me') {
          return jsonResponse({
            'error': 'You can only delete your own posts.',
          }, 403);
        }
        posts.remove(found);
        return http.Response('', 204);
      case ('PUT', ['', 'mood', 'posts', final id, 'like']):
        final found = post(id);
        if (found == null) return gone();
        final likes = found['likes'] as Set<String>;
        liked() ? likes.add(userId) : likes.remove(userId);
        return jsonResponse(postBody(found));
      case ('POST', ['', 'mood', 'posts', final id, 'unlock']):
        final found = post(id);
        if (found == null) return gone();
        if (!_locked(found)) return jsonResponse(_walletBody());
        final price = found['coinPrice'] as int?;
        if (price == null) {
          return _bad('This post cannot be unlocked with coins.');
        }
        if (wallet['coins']! < price) return _bad('Not enough coins.');
        wallet['coins'] = wallet['coins']! - price;
        unlocked.add(id);
        return jsonResponse(_walletBody());
      case ('GET', ['', 'mood', 'posts', final id, 'comments']):
        final found = post(id);
        if (found == null) return gone();
        if (_locked(found)) {
          return jsonResponse({
            'error': 'Unlock this post to see its comments.',
          }, 403);
        }
        return jsonResponse([
          for (final c in _visibleComments(id)) _commentBody(c),
        ]);
      case ('POST', ['', 'mood', 'posts', final id, 'comments']):
        final found = post(id);
        return found == null ? gone() : _comment(found, request);
      case ('PUT', ['', 'mood', 'comments', final id, 'like']):
        final visible = posts.any(
          (p) => _visibleComments(p['id'] as String).any((c) => c['id'] == id),
        );
        if (!visible) {
          return jsonResponse({'error': 'Comment not found.'}, 404);
        }
        liked() ? _commentLikes.add(id) : _commentLikes.remove(id);
        return http.Response('', 204);
      case ('GET', ['', 'me', 'earnings']):
        final mine = [
          for (final p in posts)
            if (p['creator'] == 'me' && p['coinPrice'] != null) p,
        ];
        return jsonResponse({
          'sharePercent': 80,
          'totalCoins': earned,
          'posts': [
            for (final p in mine)
              {
                'postId': p['id'],
                'caption': p['caption'],
                'photoUrl': 'https://photos.example/${p['id']}',
                'coinPrice': p['coinPrice'],
                'unlocks': earned == 0 ? 0 : 1,
                'coins': earned,
              },
          ],
        });
    }
    return null;
  }

  int earned = 0;

  String _now() => DateTime.utc(
    2026,
    12,
    24,
    9,
  ).add(Duration(seconds: ++_sequence)).toIso8601String();

  Map<String, Object?> addMatch(String pandaId, {bool superLike = false}) {
    final match = {
      'id': 'm-$pandaId',
      'pandaId': pandaId,
      'matchedAt': _now(),
      'unreadCount': 0,
      'superLike': superLike,
    };
    matches.add(match);
    messages['m-$pandaId'] = [];
    return match;
  }

  // A message as if the other side (or you, from another device) had sent it.
  Map<String, Object?> addMessage(
    String matchId,
    String text, {
    String? sender,
    Map<String, Object?> extra = const {},
  }) {
    final message = <String, Object?>{
      'id': 's${++_sequence}',
      'matchId': matchId,
      'sender': sender ?? matchId.substring(2),
      'text': text,
      'sentAt': _now(),
      'read': false,
      ...extra,
    };
    messages[matchId]!.add(message);
    return message;
  }

  Map<String, Object?>? _panda(String id) =>
      [...pandas, ...likers].where((p) => p['id'] == id).firstOrNull;

  String _preview(Map<String, Object?> m) {
    final text = m['text'] as String;
    final photos = m['photos'] as List?;
    final gift = m['gift'] as Map?;
    if (gift != null) {
      final kind = gift['kind'] as String;
      return '🎁 ${kind[0].toUpperCase()}${kind.substring(1)}';
    }
    if (m['gif'] != null) return text.isEmpty ? 'GIF' : 'GIF: $text';
    if (photos == null || photos.isEmpty) return text;
    if (text.isNotEmpty) return '📷 $text';
    return photos.length == 1 ? '📷 Photo' : '📷 ${photos.length} photos';
  }

  Map<String, Object?> _listed(Map<String, Object?> match) {
    final thread = messages[match['id']] ?? const [];
    return {
      ...match,
      'unreadCount': thread
          .where((m) => m['sender'] != userId && m['read'] == false)
          .length,
      if (thread.isNotEmpty) 'lastMessage': _preview(thread.last),
      if (thread.isNotEmpty) 'lastMessageAt': thread.last['sentAt'],
      'panda': ?_panda(match['pandaId'] as String),
    };
  }

  static final _gone = {'error': 'This chat no longer exists.'};

  http.Response _send(String matchId, Map<String, dynamic> body) {
    http.Response bad(String error) => jsonResponse({'error': error}, 400);
    final clientId = body['clientId'] as String? ?? '';
    final text = (body['text'] as String? ?? '').trim();
    final photos = body['photos'] as List? ?? const [];
    final gift = body['gift'] as Map<String, dynamic>?;
    final gif = body['gif'] as Map<String, dynamic>?;
    if (clientId.isEmpty) return bad('A client id is required.');
    if (text.runes.length > 1000) {
      return bad('Keep messages under 1000 characters.');
    }
    if (photos.length > 4) return bad('Send at most 4 photos.');
    if (gift != null && (text.isNotEmpty || photos.isNotEmpty || gif != null)) {
      return bad('A gift cannot go with text or photos.');
    }
    if (gif != null && photos.isNotEmpty) {
      return bad('A message cannot have photos and a GIF.');
    }
    if (gif != null &&
        !(gif['url'] as String).startsWith('https://static.klipy.com/')) {
      return bad('That GIF cannot be used.');
    }
    if (text.isEmpty && photos.isEmpty && gift == null && gif == null) {
      return bad('Write a message, add a photo, GIF or gift.');
    }
    final thread = messages[matchId];
    if (thread == null) return jsonResponse(_gone, 404);
    final stored = thread.where((m) => m['clientId'] == clientId).firstOrNull;
    if (stored != null) return jsonResponse(stored);
    if (gift != null) {
      final item = switch (gift['kind']) {
        'lantern' => 'lanterns',
        'flute' => 'flutes',
        _ => 'bamboo',
      };
      final have = wallet[item]!;
      final count = gift['count'] as int;
      if (count < 1 || count > 99) {
        return bad('Choose a gift count from 1 to 99.');
      }
      if (have < count) {
        return bad(
          have == 0
              ? "You don't have any $item left."
              : 'You only have $have $item.',
        );
      }
      wallet[item] = have - count;
    }
    if (photos.any((p) => !_uploads.contains((p as Map)['url']))) {
      return bad('Upload photos to this chat first.');
    }
    final message = addMessage(
      matchId,
      text,
      sender: userId,
      extra: {
        'clientId': clientId,
        if (photos.isNotEmpty) 'photos': photos,
        'gift': ?gift,
        'gif': ?gif,
      },
    );
    return jsonResponse(message, 201);
  }

  http.Response _reply(String matchId) {
    final thread = messages[matchId];
    if (thread == null) return jsonResponse(_gone, 404);
    final bot = matchId.substring(2);
    if (_panda(bot)?['kind'] != 'ai') {
      return jsonResponse({'error': 'This panda answers for themselves.'}, 400);
    }
    if (thread.isEmpty) {
      return jsonResponse({'error': 'Send a message first.'}, 400);
    }
    if (thread.last['sender'] == bot) return jsonResponse(thread.last);
    for (final message in thread) {
      message['read'] = true;
    }
    return jsonResponse(addMessage(matchId, 'Munch :happy:'), 201);
  }

  void _removePair(String pandaId) {
    matches.removeWhere((m) => m['pandaId'] == pandaId);
    messages.remove('m-$pandaId');
  }

  static http.Response _bad(String error) =>
      jsonResponse({'error': error}, 400);

  Map<String, Object?> _me(String address) => {
    'id': id,
    'email': address,
    'profile': hasProfile ? profile ?? meBody(profile: true)['profile'] : null,
  };

  // All fields, only booleans, nothing else: settings.go.
  http.Response _toggles(
    http.Request request,
    Map<String, bool> saved,
    String missing,
  ) {
    if (request.method == 'GET') return jsonResponse(saved);
    final body = jsonDecode(request.body) as Map<String, dynamic>;
    if (body.keys.any((key) => !saved.containsKey(key)) ||
        body.values.any((value) => value is! bool?)) {
      return _bad('Invalid request data.');
    }
    if (saved.keys.any((key) => body[key] == null)) return _bad(missing);
    saved.addAll(body.cast<String, bool>());
    return jsonResponse(saved);
  }

  // status.go: trimmed, at most 60 code points, one line; empty clears.
  http.Response _status(http.Request request) {
    if (request.method == 'PUT') {
      final text = (jsonDecode(request.body) as Map)['text'];
      if (text is! String) return _bad('Send the note text.');
      final clean = text.trim();
      if (clean.runes.length > 60) {
        return _bad('Keep your note to 60 characters.');
      }
      if (clean.runes.any((r) => r < 32 || (r >= 127 && r < 160))) {
        return _bad('Keep your note on one line.');
      }
      status = clean.isEmpty ? null : clean;
    }
    return jsonResponse({
      'status': status == null
          ? null
          : {'text': status, 'updatedAt': '2026-12-24T08:00:00Z'},
    });
  }

  http.Response _saveEmail(http.Request request) {
    final next = ((jsonDecode(request.body) as Map)['email'] as String).trim();
    if (utf8.encode(next).length > 254 ||
        !RegExp(r'^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$').hasMatch(next)) {
      return _bad('Enter a valid email.');
    }
    changedEmail = next;
    return jsonResponse(_me(next));
  }

  // profile.go. The answer carries the token's email, which an email change does not update.
  http.Response _saveProfile(http.Request request) {
    final body = jsonDecode(request.body) as Map<String, dynamic>;
    bool text(String key, int max) {
      final length = (body[key] as String).trim().runes.length;
      return length > 0 && length <= max;
    }

    final age = body['age'] as int;
    final interests = body['interests'] as List;
    final photos = body['photos'] as List;
    if (!text('name', 30)) {
      return _bad('Enter a name of 1 to 30 characters.');
    }
    if (age < 18 || age > 99) return _bad('Enter an age from 18 to 99.');
    if (!text('bio', 200)) return _bad('Write a bio of 1 to 200 characters.');
    if (!text('location', 120)) {
      return _bad('Enter a location of 1 to 120 characters.');
    }
    if (interests.length < 3 ||
        interests.length > 5 ||
        interests.toSet().length != interests.length) {
      return _bad('Pick 3 to 5 interests.');
    }
    if (photos.isEmpty ||
        photos.length > 6 ||
        photos.any((p) => (p as Map)['source'] != 'user')) {
      return _bad('Add 1 to 6 photos.');
    }
    hasProfile = true;
    profile = {...body, 'species': 'giant'};
    return jsonResponse(_me(email));
  }

  http.Response? _chat(http.Request request, String key) {
    final path = key.split(' ').last.split('/');
    Map<String, dynamic> body() =>
        jsonDecode(request.body) as Map<String, dynamic>;
    switch ((request.method, path)) {
      case ('GET', ['', 'matches']):
        return jsonResponse([for (final match in matches) _listed(match)]);
      case ('DELETE', ['', 'matches', final id]):
        if (!messages.containsKey(id)) return jsonResponse(_gone, 404);
        _removePair(id.substring(2));
        return http.Response('', 204);
      case ('GET', ['', 'matches', final id, 'messages']):
        final thread = messages[id];
        if (thread == null) return jsonResponse(_gone, 404);
        final since = request.url.queryParameters['since'];
        return jsonResponse([
          for (final message in thread)
            if (since == null ||
                DateTime.parse(message['sentAt'] as String)
                    .isAfter(DateTime.parse(since)))
              message,
        ]);
      case ('POST', ['', 'matches', final id, 'messages']):
        return _send(id, body());
      case ('POST', ['', 'matches', final id, 'messages', 'photos']):
        if (!messages.containsKey(id)) return jsonResponse(_gone, 404);
        final url = 'https://photos.example/chat${++_sequence}';
        _uploads.add(url);
        return jsonResponse({'url': url, 'width': 4, 'height': 3}, 201);
      case ('POST', ['', 'matches', final id, 'read']):
        for (final message in messages[id] ?? const []) {
          if (message['sender'] != userId) message['read'] = true;
        }
        return http.Response('', 204);
      case ('POST', ['', 'matches', final id, 'reply']):
        return _reply(id);
      case ('GET', ['', 'blocks']):
        return jsonResponse([
          for (final id in blocked)
            {
              'pandaId': id,
              'blockedAt': '2026-12-24T08:00:00Z',
              'panda': ?_panda(id),
            },
        ]);
      case ('POST', ['', 'blocks']):
        final id = body()['pandaId'] as String;
        blocked.add(id);
        _removePair(id);
        return http.Response('', 204);
      case ('DELETE', ['', 'blocks', final id]):
        blocked.remove(id);
        return http.Response('', 204);
      case ('POST', ['', 'reports']):
        final input = body();
        const reasons = {
          'Impostor (not a giant panda)',
          'Fake profile',
          'Inappropriate photos',
          'Harassment',
          'Spam or scams',
          'Inappropriate messages',
          'Safety concern',
          'Other',
        };
        if (!reasons.contains(input['reason'])) {
          return jsonResponse({'error': 'Choose a valid report reason.'}, 400);
        }
        if ((input['details'] as String? ?? '').runes.length > 500) {
          return jsonResponse({
            'error': 'Keep report details under 500 characters.',
          }, 400);
        }
        blocked.add(input['pandaId'] as String);
        _removePair(input['pandaId'] as String);
        return http.Response('', 204);
      case ('GET', ['', 'me', 'likes-received']):
        final waiting = [
          for (final panda in likers)
            if (!blocked.contains(panda['id']) &&
                !matches.any((m) => m['pandaId'] == panda['id']))
              panda,
        ];
        return jsonResponse({
          'count': waiting.length,
          'pandas': tier == 'free' ? [] : waiting,
        });
      case ('GET' || 'PUT', ['', 'me', 'status']):
        return _status(request);
      case ('GET' || 'PUT', ['', 'me', 'privacy']):
        return _toggles(request, privacy, 'Send all privacy settings.');
      case ('GET' || 'PUT', ['', 'me', 'notification-settings']):
        return _toggles(
          request,
          notifications,
          'Send all notification settings.',
        );
      case ('PUT', ['', 'me', 'email']):
        return _saveEmail(request);
      case ('DELETE', ['', 'me']):
        deleted = true;
        return http.Response('', 204);
      case ('GET', ['', 'gifs']):
        if (!request.url.queryParameters.containsKey('q')) {
          return jsonResponse({'enabled': gifsConfigured});
        }
        return gifsConfigured
            ? jsonResponse({'gifs': gifs})
            : jsonResponse({'error': 'GIFs are not configured.'}, 503);
      case ('POST', ['', 'discover', final id, 'like'])
          when mutual.contains(id):
        return jsonResponse({'match': addMatch(id)});
      case ('POST', ['', 'discover', final id, 'undo']):
        if (messages['m-$id']?.isNotEmpty ?? false) {
          return jsonResponse({
            'error': 'A match cannot be undone after messages are sent.',
          }, 409);
        }
        _removePair(id);
        return http.Response('', 204);
    }
    return null;
  }

  Map<String, Object?> _walletBody() => {
    ...wallet,
    'likesUnlockedUntil': likesUnlockedUntil,
    'nextDailyClaimAt': nextDailyClaimAt,
  };

  Map<String, Object?> _subscriptionBody() => {
    'tier': tier,
    'renewsAt': renewsAt,
    'usage': {
      'likes': likes,
      'superLikes': superLikes,
      'undos': undos,
      'resetsAt': DateTime.now().add(resetsIn).toUtc().toIso8601String(),
    },
    'boost': boost,
  };

  static String _in(Duration time) =>
      DateTime.now().add(time).toUtc().toIso8601String();

  static bool _running(Object? until) =>
      until is String && DateTime.parse(until).isAfter(DateTime.now());

  static const _spends = {
    'superLike1': ('extraSuperLikes', 1, 15),
    'superLike3': ('extraSuperLikes', 3, 40),
    'undo1': ('extraUndos', 1, 5),
    'undo5': ('extraUndos', 5, 20),
    'bamboo50': ('bamboo', 50, 10),
    'bamboo220': ('bamboo', 220, 40),
    'lantern': ('lanterns', 1, 30),
    'flute': ('flutes', 1, 60),
  };

  // A purchase or exchange; a repeated clientId answers without charging again.
  http.Response _buy(http.Request request, String currency) {
    final body = jsonDecode(request.body) as Map<String, dynamic>;
    final clientId = body['clientId'] as String? ?? '';
    if (clientId.isEmpty || clientId.length > 100) {
      return _bad('Invalid request data.');
    }
    final item = _spends[body['itemId']];
    final exchange = const {
      'bamboo50',
      'bamboo220',
      'lantern',
      'flute',
    }.contains(body['itemId']);
    if (item == null || exchange != (currency == 'coins')) {
      return _bad('Unknown item.');
    }
    if (_spent.contains(clientId)) return jsonResponse(_walletBody());
    final (column, quantity, cost) = item;
    if (wallet[currency]! < cost) return _bad('Not enough $currency.');
    _spent.add(clientId);
    wallet[currency] = wallet[currency]! - cost;
    wallet[column] = wallet[column]! + quantity;
    return jsonResponse(_walletBody());
  }

  http.Response _lightLantern(http.Request request) {
    final clientId = (jsonDecode(request.body) as Map)['clientId'] as String?;
    if (clientId == null || clientId.isEmpty) {
      return _bad('Invalid request data.');
    }
    if (_spent.contains(clientId)) return jsonResponse(_subscriptionBody());
    if (wallet['lanterns']! < 1) return _bad('You have no lanterns.');
    _spent.add(clientId);
    wallet['lanterns'] = wallet['lanterns']! - 1;
    final until = boost['activeUntil'];
    final from = _running(until)
        ? DateTime.parse(until! as String)
        : DateTime.now();
    boost = {
      ...boost,
      'activeUntil': from
          .add(const Duration(minutes: 30))
          .toUtc()
          .toIso8601String(),
    };
    return jsonResponse(_subscriptionBody());
  }

  http.Response? _money(http.Request request, String key) {
    switch (key) {
      case 'GET /me/subscription':
        return jsonResponse(_subscriptionBody());
      case 'DELETE /me/subscription':
        tier = 'free';
        renewsAt = null;
        return jsonResponse(_subscriptionBody());
      case 'GET /me/wallet':
        return jsonResponse(_walletBody());
      case 'POST /me/wallet/daily':
        if (nextDailyClaimAt != null && _running(nextDailyClaimAt)) {
          return jsonResponse({
            'error': 'You already claimed today. Come back tomorrow.',
          }, 409);
        }
        nextDailyClaimAt = _in(const Duration(hours: 5));
        wallet['bamboo'] = wallet['bamboo']! + 5;
        return jsonResponse(_walletBody());
      case 'POST /me/wallet/purchases':
        return _buy(request, 'bamboo');
      case 'POST /me/wallet/exchange':
        return _buy(request, 'coins');
      case 'POST /me/wallet/lantern':
        return _lightLantern(request);
      case 'POST /me/wallet/flute':
        if (wallet['flutes']! < 1) return _bad('You have no flutes.');
        if (_running(likesUnlockedUntil)) {
          return jsonResponse({'error': 'Your flute is already playing.'}, 409);
        }
        wallet['flutes'] = wallet['flutes']! - 1;
        likesUnlockedUntil = _in(const Duration(hours: 24));
        return jsonResponse(_walletBody());
      case 'POST /me/boost':
        Map<String, Object?> refusal(String error, String code) => {
          'error': error,
          'code': code,
          'perk': 'boost',
        };
        if (tier != 'premium') {
          return jsonResponse(
            refusal('Boost is a Bamboo Premium perk.', 'upgrade_required'),
            403,
          );
        }
        if (_running(boost['activeUntil'])) {
          return jsonResponse(
            refusal('Your boost is already running.', 'limit_reached'),
            429,
          );
        }
        if (_running(boost['availableAt'])) {
          return jsonResponse(
            refusal('Your next boost is not ready yet.', 'limit_reached'),
            429,
          );
        }
        boost = {
          'availableAt': _in(const Duration(days: 7)),
          'activeUntil': _in(const Duration(minutes: 30)),
        };
        return jsonResponse(_subscriptionBody());
      case 'POST /payments':
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        final product = body['tier'] ?? body['pack'];
        if (!const {
              'plus',
              'premium',
              'small',
              'medium',
              'large',
            }.contains(product) ||
            !(body['redirectUrl'] as String).startsWith(
              'bamboo://com.bamboo.flutter/',
            )) {
          return _bad('Invalid request data.');
        }
        final id = 'tr_${payments.length + 1}';
        payments[id] = {
          'status': 'open',
          if (body['tier'] != null)
            'tier': product as String
          else
            'pack': product as String,
        };
        return jsonResponse({
          'paymentId': id,
          'checkoutUrl': 'https://pay.example/$id',
        }, 201);
    }
    if (request.method == 'GET' && key.startsWith('GET /payments/')) {
      final id = key.split('/').last;
      final payment = payments[id];
      if (payment == null) {
        return jsonResponse({'error': 'Unknown payment.'}, 404);
      }
      // Looking a paid one up credits it, once.
      if (payment['status'] == 'paid' && _credited.add(id)) {
        final bought = payment['tier'];
        if (bought != null) {
          if (bought != tier) {
            wallet['bamboo'] =
                wallet['bamboo']! + (bought == 'plus' ? 50 : 150);
          }
          final checkout = int.parse(id.split('_').last);
          if (tier == 'free' || checkout > _planFrom) {
            tier = bought;
            _planFrom = checkout;
          }
          renewsAt = _in(const Duration(days: 30));
        } else {
          wallet['coins'] =
              wallet['coins']! +
              const {
                'small': 60,
                'medium': 200,
                'large': 500,
              }[payment['pack']]!;
        }
      }
      return jsonResponse(payment);
    }
    return null;
  }

  // "METHOD /path" of every request so far, without the /api/v1 prefix.
  List<String> get calls => [for (final r in requests) _key(r)];

  http.Request sent(String call) => requests.lastWhere((r) => _key(r) == call);

  String _key(http.Request r) =>
      '${r.method} ${r.url.path.replaceFirst('/api/v1', '')}';

  // The backend's rule: none, or up to five interests.
  http.Response _savePreferences(http.Request request) {
    final interests = (jsonDecode(request.body) as Map)['interests'] as List;
    return interests.length > 5
        ? jsonResponse({'error': 'Pick at most 5 interests.'}, 400)
        : http.Response(request.body, 200);
  }

  Future<http.Response> handle(http.Request request) async {
    requests.add(request);
    final key = _key(request);
    final custom = on[key];
    if (custom != null) return custom(request);
    final chat =
        _mood(request, key) ?? _money(request, key) ?? _chat(request, key);
    if (chat != null) return chat;
    return switch (key) {
      'GET /me' => jsonResponse(_me(email)),
      'PUT /me/profile' => _saveProfile(request),
      'POST /me/photos' => jsonResponse({
        'id': 'up${++_photos}',
        'url': 'https://photos.example/up$_photos',
        'thumbUrl': 'https://photos.example/up$_photos',
        'alt': 'Your photo',
        'source': 'user',
      }),
      'GET /me/notifications' => jsonResponse(
        events
            .skip(
              events.indexWhere(
                    (e) => e['id'] == request.url.queryParameters['after'],
                  ) +
                  1,
            )
            .toList(),
      ),
      'GET /me/preferences' => jsonResponse(preferences),
      'PUT /me/preferences' => _savePreferences(request),
      'GET /discover' => jsonResponse([
        for (final panda in pandas)
          if (!blocked.contains(panda['id'])) panda,
      ]),
      _ when key.endsWith('/like') => jsonResponse({'match': null}),
      _ => http.Response('', 204),
    };
  }
}

Map<String, Object?> matchBody(String pandaId, {bool superLike = false}) => {
  'match': {
    'id': 'm-$pandaId',
    'pandaId': pandaId,
    'matchedAt': '2026-12-24T10:00:00Z',
    'unreadCount': 0,
    'superLike': superLike,
  },
};

// Saved preferences for pumpApp: the theme, and the largest text and UI size.
Map<String, Object> appearance({String theme = 'light', bool large = false}) {
  final scale = large ? 1.25 : 0.875;
  return {
    'bamboo.preferences.v1': jsonEncode({
      'themeMode': theme,
      'textScale': scale,
      'uiScale': scale,
    }),
  };
}

// Every link the app opened; nothing really opens in tests.
final openedLinks = <Uri>[];
// What opening the next link does.
LinkOpener linkOpener = _record;

Future<bool> _record(Uri link) async {
  openedLinks.add(link);
  return true;
}

// Turns animations off: the looping purchase shine would keep pumpAndSettle waiting.
void stillMotion(WidgetTester tester) {
  tester.platformDispatcher.accessibilityFeaturesTestValue =
      const FakeAccessibilityFeatures(disableAnimations: true);
  addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
}

// Pumps the whole app with a fake Auth0 and backend.
Future<ProviderContainer> pumpApp(
  WidgetTester tester, {
  FakeAuth? auth,
  ApiClient? api,
  bool onboardingSeen = true,
  Map<String, Object> preferences = const {},
  PhotoPicker? picker,
  Future<Fix> Function()? locator,
  ChatPhotoPicker? chatPicker,
  DateTime Function()? clock,
}) async {
  tester.view.physicalSize = const Size(390, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  openedLinks.clear();
  addTearDown(() => linkOpener = _record);
  SharedPreferences.setMockInitialValues({
    if (onboardingSeen) 'bamboo.onboardingSeen.v1': '1',
    ...preferences,
  });
  final store = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        preferencesProvider.overrideWithValue(store),
        launcherProvider.overrideWithValue((link) => linkOpener(link)),
        authClientProvider.overrideWithValue(auth ?? FakeAuth()),
        apiClientProvider.overrideWithValue(
          api ?? fakeApi(FakeBackend().handle),
        ),
        if (picker != null) photoPickerProvider.overrideWithValue(picker),
        if (locator != null) locatorProvider.overrideWithValue(locator),
        if (chatPicker != null)
          chatPhotoPickerProvider.overrideWithValue(chatPicker),
        if (clock != null) clockProvider.overrideWithValue(clock),
      ],
      child: const BambooApp(),
    ),
  );
  await tester.pumpAndSettle();
  return ProviderScope.containerOf(tester.element(find.byType(BambooApp)));
}

// A restored session waits on the welcome screen until the user continues.
Future<void> logIn(WidgetTester tester, {bool settle = true}) async {
  await tester.tap(find.text('Log in'));
  if (settle) await tester.pumpAndSettle();
}

Matcher apiError(String message, int status) => throwsA(
  isA<ApiError>()
      .having((e) => e.message, 'message', message)
      .having((e) => e.status, 'status', status),
);
