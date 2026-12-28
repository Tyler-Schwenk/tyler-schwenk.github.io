import { act, render, screen } from "@testing-library/react-native";
import { useIsFocused } from "expo-router";
import { Text } from "react-native";
import { createStore, useStore } from "./store";
import { useNow } from "./useNow";

jest.mock("expo-router", () => ({ useIsFocused: jest.fn() }));

const TICK_MS = 1000;
const playing = createStore({ positionS: 0 });

function Page() {
  const nowMs = useNow(TICK_MS);
  const positionS = useStore(playing, (state) => state.positionS, useIsFocused());
  return <Text>{`${nowMs} ${positionS}`}</Text>;
}

afterEach(() => jest.useRealTimers());

it("a page behind another doesn't redraw as things tick, and catches up when it's back", async () => {
  jest.useFakeTimers({ now: 0 });
  jest.mocked(useIsFocused).mockReturnValue(false);
  await render(<Page />);
  await act(async () => {
    playing.setState({ positionS: 5 });
    jest.advanceTimersByTime(5 * TICK_MS);
  });
  expect(screen.getByText("0 0")).toBeTruthy();

  jest.mocked(useIsFocused).mockReturnValue(true);
  await screen.rerender(<Page />);
  expect(screen.getByText("5000 5")).toBeTruthy();
  await act(async () => {
    playing.setState({ positionS: 6 });
    jest.advanceTimersByTime(TICK_MS);
  });
  expect(screen.getByText("6000 6")).toBeTruthy();
});
