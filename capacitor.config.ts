// Capacitor wraps the production PWA build (dist/) as native iOS/Android apps.
// Install @capacitor/core, @capacitor/cli, @capacitor/ios and @capacitor/android,
// then run: npx cap add ios && npx cap add android && npx cap sync
const config = {
  appId: 'app.orbit.astrology',
  appName: 'Orbit',
  webDir: 'dist',
  backgroundColor: '#FAF8F5',
  ios: { contentInset: 'always' },
  android: { allowMixedContent: false },
};
export default config;
