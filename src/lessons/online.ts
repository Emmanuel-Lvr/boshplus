import * as Network from 'expo-network';
import { useEffect, useState } from 'react';

/**
 * Whether the phone has a connection right now, for Learn's offline note. Optimistic until the phone answers, and on any
 * platform where the answer cannot be had, so the screen never claims "offline" without reason.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let live = true;
    const read = (state: Network.NetworkState | undefined) => {
      if (live && state) setOnline(!(state.isConnected === false || state.isInternetReachable === false));
    };
    let sub: { remove: () => void } | undefined;
    try {
      Promise.resolve(Network.getNetworkStateAsync()).then(read, () => undefined);
      sub = Network.addNetworkStateListener(read);
    } catch {
      // No network module here (tests, some web builds): stay optimistic.
    }
    return () => {
      live = false;
      if (typeof sub?.remove === 'function') sub.remove();
    };
  }, []);
  return online;
}
