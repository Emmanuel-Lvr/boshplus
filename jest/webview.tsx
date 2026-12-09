/* A stand-in for react-native-webview in tests (the real one needs its native module). It renders a View with the
   web view's props, and keeps every script the app injects so a test can read them. */
import { Component } from 'react';
import { View } from 'react-native';

export class WebView extends Component<Record<string, unknown>> {
  injected: string[] = [];
  injectJavaScript = (script: string) => {
    this.injected.push(script);
  };
  reload = () => {};
  render() {
    return <View testID="webview" {...this.props} />;
  }
}

export default WebView;
