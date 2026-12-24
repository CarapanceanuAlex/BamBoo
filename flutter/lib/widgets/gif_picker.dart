import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../logic/gifs_klipy.dart';
import '../state/session.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'empty_state.dart';
import 'error_state.dart';
import 'loading_state.dart';
import 'pressable.dart';
import 'search_pill.dart';
import 'text_field.dart';

const _searchDelay = Duration(milliseconds: 400);
const _maxQuery = 100;

// Search box and a grid of GIFs from Klipy (trending while the box is empty). Klipy asks for
// "Search KLIPY" as the placeholder and "Powered by KLIPY" under the grid.
class GifPicker extends ConsumerStatefulWidget {
  const GifPicker({super.key, required this.onPick, required this.onClose});

  final ValueChanged<Gif> onPick;
  final VoidCallback onClose;

  @override
  ConsumerState<GifPicker> createState() => _GifPickerState();
}

class _GifPickerState extends ConsumerState<GifPicker> {
  final _query = TextEditingController();
  Timer? _debounce;
  // The newest search; answers of older ones are ignored.
  int _search = 0;
  String _searched = '';
  List<Gif>? _gifs;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  void _changed(String text) {
    final query = text.trim();
    if (query == _searched) return;
    _searched = query;
    _debounce?.cancel();
    _search++;
    setState(() {
      _gifs = null;
      _failed = false;
    });
    _debounce = Timer(query.isEmpty ? Duration.zero : _searchDelay, _load);
  }

  Future<void> _load() async {
    final search = ++_search;
    try {
      final token = await ref
          .read(sessionProvider.notifier)
          .getApiAccessToken();
      final gifs = await ref
          .read(apiClientProvider)
          .searchGifs(_searched, token);
      if (mounted && search == _search) setState(() => _gifs = gifs);
    } catch (error) {
      debugPrint('Could not load GIFs: $error');
      if (mounted && search == _search) setState(() => _failed = true);
    }
  }

  void _retry() {
    setState(() => _failed = false);
    _load();
  }

  Widget _results(BuildContext context) {
    final gifs = _gifs;
    if (_failed) {
      return SingleChildScrollView(
        child: ErrorState(
          message: 'GIFs could not be loaded.',
          onRetry: _retry,
        ),
      );
    }
    if (gifs == null) return const SingleChildScrollView(child: LoadingState());
    if (gifs.isEmpty) {
      return const SingleChildScrollView(
        child: EmptyState(
          emoji: 'confused',
          title: 'No GIFs found',
          message: 'Try another word.',
        ),
      );
    }
    return GridView.builder(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s4),
        vertical: context.ui(Spacing.s2),
      ),
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 3,
        mainAxisSpacing: context.ui(Spacing.s2),
        crossAxisSpacing: context.ui(Spacing.s2),
      ),
      itemCount: gifs.length,
      itemBuilder: (context, i) {
        final gif = gifs[i];
        return Pressable(
          key: ValueKey(gif.id),
          label: 'Pick GIF: ${gif.title ?? 'GIF ${i + 1} of ${gifs.length}'}',
          onTap: () => widget.onPick(gif),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(Radii.md),
            child: ColoredBox(
              color: context.colors.secondary,
              child: Image.network(
                gif.previewUrl,
                fit: BoxFit.cover,
                errorBuilder: (_, _, _) => const SizedBox.expand(),
              ),
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      height: context.ui(320),
      decoration: BoxDecoration(
        border: Border(top: BorderSide(color: colors.primary, width: 2)),
      ),
      child: Column(
        children: [
          Padding(
            padding: EdgeInsets.fromLTRB(
              context.ui(Spacing.s4),
              context.ui(Spacing.s2),
              context.ui(Spacing.s2),
              0,
            ),
            child: Row(
              spacing: context.ui(Spacing.s2),
              children: [
                Expanded(
                  child: SearchPill(
                    label: 'Search GIFs',
                    hint: 'Search KLIPY',
                    controller: _query,
                    onChanged: _changed,
                    inputFormatters: const [RuneLimit(_maxQuery)],
                    borderWidth: 2,
                  ),
                ),
                Pressable(
                  label: 'Close GIF picker',
                  onTap: widget.onClose,
                  child: SizedBox.square(
                    dimension: minTouchTarget,
                    child: Icon(
                      MdiIcons.close,
                      size: context.ui(24),
                      color: colors.primary,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Expanded(child: _results(context)),
          Text(
            'Powered by KLIPY',
            style: context.metrics.meta.copyWith(color: colors.muted),
          ),
          SizedBox(height: context.ui(Spacing.s1)),
        ],
      ),
    );
  }
}
