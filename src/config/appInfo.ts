import release from "../../app-release.json";

// Update this file's source JSON before each release.
export const appInfo = release;
export const appLogo = new URL('../../android/app/src/main/res/mipmap-xxxhdpi/n_reader_logo.png', import.meta.url).href;
