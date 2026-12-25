// The clientId of each wallet spend that got no clear answer. The server may have charged it, so the next try for
// the same item reuses the id and cannot charge twice.
export class SpendIds {
  private ids = new Map<string, string>();

  // `key` names the item; `isUnclear` says whether an error leaves the outcome unknown.
  async spend<T>(
    key: string,
    send: (clientId: string) => Promise<T>,
    isUnclear: (error: unknown) => boolean,
  ): Promise<T> {
    const id =
      this.ids.get(key) ??
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this.ids.set(key, id);
    try {
      const result = await send(id);
      this.ids.delete(key);
      return result;
    } catch (error) {
      if (!isUnclear(error)) this.ids.delete(key);
      throw error;
    }
  }

  clear() {
    this.ids.clear();
  }
}
