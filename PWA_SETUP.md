# PWA and iOS Full-Screen Mode Setup

This project has been configured to support Progressive Web App (PWA) functionality and iOS full-screen mode when saved to the Home Screen.

## What's Been Added

### 1. iOS Full-Screen Mode Support
- `apple-mobile-web-app-capable="yes"` - Enables full-screen mode
- `apple-mobile-web-app-status-bar-style="black-translucent"` - Custom status bar styling
- `apple-mobile-web-app-title="Sheikah Budget"` - App name when saved to Home Screen

### 2. PWA Manifest (`public/manifest.json`)
- `display: "standalone"` - Removes browser UI for app-like experience
- App name, description, and theme colors
- Icon definitions for various sizes
- Background and theme colors

### 3. Icons
- `apple-touch-icon.svg` - 180x180 icon for iOS devices
- `icon-192.svg` - 192x192 icon for Android/Chrome
- `icon-512.svg` - 512x512 icon for high-DPI displays

### 4. HTML Meta Tags
- PWA manifest link
- Theme color definitions
- Apple-specific meta tags

## How to Use

### For iOS Users:
1. Open the app in Safari
2. Tap the Share button (square with arrow)
3. Select "Add to Home Screen"
4. The app will now launch in full-screen mode without Safari UI

### For Android/Chrome Users:
1. Open the app in Chrome
2. Tap the menu (three dots)
3. Select "Add to Home screen" or "Install app"
4. The app will install as a PWA

## Icon Conversion

The SVG icons need to be converted to PNG format for optimal compatibility:

### Required PNG Files:
- `apple-touch-icon.png` (180x180) - Convert from `apple-touch-icon.svg`
- `icon-192.png` (192x192) - Convert from `icon-192.svg`
- `icon-512.png` (512x512) - Convert from `icon-512.svg`

### Conversion Tools:
- Online: https://convertio.co/svg-png/
- Online: https://cloudconvert.com/svg-to-png
- Desktop: GIMP, Photoshop, Figma, or Inkscape

## Testing

### iOS Testing:
- Use Safari on iOS device or simulator
- Test "Add to Home Screen" functionality
- Verify full-screen mode works correctly
- Check status bar styling

### PWA Testing:
- Use Chrome DevTools > Application tab
- Verify manifest loads correctly
- Test service worker (if implemented)
- Check offline functionality

## Customization

### Colors:
- Update theme colors in `manifest.json`
- Modify the `theme-color` meta tag in `index.html`
- Adjust icon colors in the SVG files

### App Name:
- Change `name` and `short_name` in `manifest.json`
- Update `apple-mobile-web-app-title` in `index.html`
- Modify the page title

### Icons:
- Replace SVG files with your own designs
- Ensure proper sizing and format
- Test on various devices and orientations

## Browser Support

- **iOS Safari**: Full support for Home Screen apps
- **Chrome**: Full PWA support
- **Firefox**: PWA support
- **Edge**: PWA support
- **Safari (Desktop)**: Limited PWA support

## Next Steps

1. Convert SVG icons to PNG format
2. Test on various devices and browsers
3. Consider adding a service worker for offline functionality
4. Implement app updates and caching strategies
5. Add splash screen support for iOS