/* Build info for the in-app update check.
   The Debug APK workflow overwrites this file with the real versionCode,
   versionName and commit before building. Keep the default in step with
   android/app/build.gradle for local builds. */
(function (global) {
  "use strict";
  global.VIKING_BUILD = { versionCode: 1013000, versionName: "1.13.0", commit: "dev" };
})(typeof window !== "undefined" ? window : this);
