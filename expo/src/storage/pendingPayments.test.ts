import { addPending, loadPending, removePending } from "./pendingPayments";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);

it("keeps every pending payment, apart per user and kind", async () => {
  await Promise.all([
    addPending("auth0|a", "pack", "tr_1"),
    addPending("auth0|a", "pack", "tr_2"),
    addPending("auth0|a", "plan", "tr_3"),
    addPending("auth0|b", "pack", "tr_4"),
  ]);
  expect((await loadPending("auth0|a", "pack")).sort()).toEqual([
    "tr_1",
    "tr_2",
  ]);
  await removePending("auth0|a", "pack", "tr_1");
  expect(await loadPending("auth0|a", "pack")).toEqual(["tr_2"]);
  expect(await loadPending("auth0|a", "plan")).toEqual(["tr_3"]);
  expect(await loadPending("auth0|b", "pack")).toEqual(["tr_4"]);
});
