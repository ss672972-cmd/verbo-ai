/* Runtime configuration for web and Capacitor mobile builds.
 * For native iOS/Android builds, set API_BASE_URL to your deployed HTTPS backend URL
 * (for example: "https://verbo-ai.onrender.com") before running `npx cap sync`.
 */
window.VERBO_CONFIG = window.VERBO_CONFIG || window.STIMULER_CONFIG || {
  API_BASE_URL: '',
  REVENUECAT_APPLE_KEY: '',
  REVENUECAT_GOOGLE_KEY: '',
};
