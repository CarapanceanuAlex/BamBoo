import { ApiError, getMe, setApiUser, updateEmail } from "./index";

async function run<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await jest.advanceTimersByTimeAsync(1000);
  const result = await settled;
  if ("error" in result) throw result.error;
  return result.value;
}

beforeEach(() => {
  jest.useFakeTimers();
  setApiUser("email-user", "old@example.com");
});
afterEach(() => {
  setApiUser(null);
  jest.useRealTimers();
});

describe("updateEmail", () => {
  it("stores a valid email on the user", async () => {
    const user = await run(updateEmail("  new@example.com "));
    expect(user.email).toBe("new@example.com");
    expect((await run(getMe())).email).toBe("new@example.com");
  });

  it("rejects a malformed email and keeps the old one", async () => {
    await expect(run(updateEmail("nope"))).rejects.toBeInstanceOf(ApiError);
    expect((await run(getMe())).email).toBe("old@example.com");
  });
});
