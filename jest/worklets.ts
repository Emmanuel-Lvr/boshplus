// A stand-in for react-native-worklets in tests.
export const scheduleOnRN = <A extends unknown[]>(fn: (...args: A) => unknown, ...args: A) => fn(...args);
export const runOnJS = <F extends (...args: never[]) => unknown>(fn: F) => fn;
