type Tap = {
  wanted: boolean;
  // What the server last accepted, to go back to.
  confirmed: boolean;
  turn: number;
  // The newest list read under way when the last tap was saved; null while it is not saved yet.
  savedDuring: number | null;
  queue: Promise<unknown>;
};

// Likes this device tapped, by post or comment id. A list read that started before a like was saved still has the old
// value, so until a later read arrives the tap wins. Taps on one item are sent one at a time: the last one counts.
export class LikeTaps {
  private taps = new Map<string, Tap>();
  private reads = 0;

  // Call before reading a list; `shown` needs the number.
  startRead() {
    return ++this.reads;
  }

  // Resolves to the value to go back to when the latest tap could not be saved, else null.
  async save(
    id: string,
    liked: boolean,
    send: () => Promise<unknown>,
  ): Promise<boolean | null> {
    const tap: Tap = this.taps.get(id) ?? {
      wanted: liked,
      confirmed: !liked,
      turn: 0,
      savedDuring: null,
      queue: Promise.resolve(),
    };
    this.taps.set(id, tap);
    tap.wanted = liked;
    tap.savedDuring = null;
    const turn = ++tap.turn;
    const sent = tap.queue.then(send);
    tap.queue = sent.catch(() => {});
    try {
      await sent;
      tap.confirmed = liked;
      if (turn === tap.turn) tap.savedDuring = this.reads;
      return null;
    } catch {
      if (turn !== tap.turn) return null;
      tap.wanted = tap.confirmed;
      tap.savedDuring = this.reads;
      return tap.confirmed;
    }
  }

  // An item from list read number `read`, with my tap on it where that is newer.
  shown<T extends Likeable & { id: string }>(read: number, item: T): T {
    const tap = this.taps.get(item.id);
    if (!tap) return item;
    if (tap.savedDuring !== null && read > tap.savedDuring) {
      this.taps.delete(item.id);
      return item;
    }
    return withLike(item, tap.wanted);
  }
}

type Likeable = { likedByMe: boolean; likeCount: number };

export const withLike = <T extends Likeable>(item: T, liked: boolean): T =>
  item.likedByMe === liked
    ? item
    : {
        ...item,
        likedByMe: liked,
        likeCount: item.likeCount + (liked ? 1 : -1),
      };
