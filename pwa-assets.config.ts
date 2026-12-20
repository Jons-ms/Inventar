import {
  createAppleSplashScreens,
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config';

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      padding: 0.18,
      resizeOptions: { background: '#155f44' },
    },
    apple: {
      ...minimal2023Preset.apple,
      padding: 0.12,
      resizeOptions: { background: '#155f44' },
    },
    appleSplashScreens: createAppleSplashScreens(
      {
        padding: 0.35,
        resizeOptions: { background: '#f7f6f3', fit: 'contain' },
        darkResizeOptions: { background: '#141312', fit: 'contain' },
        linkMediaOptions: { log: true, addMediaScreen: true, xhtml: false },
        png: { compressionLevel: 9, quality: 70 },
        name: (landscape, size, dark) =>
          `splash/apple-splash-${landscape ? 'landscape' : 'portrait'}-${dark ? 'dark-' : ''}${size.width}x${size.height}.png`,
      },
      ['iPhone 15 Pro', 'iPhone 15 Pro Max', 'iPhone 14', 'iPhone SE 4.7"', 'iPad Air 10.9"'],
    ),
  },
  images: ['public/logo.svg'],
});
