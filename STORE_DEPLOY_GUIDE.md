# Verbo AI — Google Play Store & Apple App Store Launch Guide

## 1. Deploy the FastAPI Backend (HTTPS)
1. Push this folder to a GitHub repo (`.env` and `node_modules/` are gitignored).
2. Deploy via [render.yaml](render.yaml) on Render (or `fly launch` using [fly.toml](fly.toml)).
3. Set environment variables on the host:
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (run [supabase_schema.sql](supabase_schema.sql) in Supabase SQL Editor first)
   - `REVENUECAT_WEBHOOK_SECRET`, `REVENUECAT_APPLE_API_KEY`, `REVENUECAT_GOOGLE_API_KEY`
4. Verify `https://<your-backend-domain>/api/health`, `/privacy`, and `/terms`.

## 2. Configure RevenueCat Subscriptions (Play Billing + StoreKit)
1. Create a free RevenueCat project and link **Google Play Console** + **App Store Connect**.
2. Create two products in both stores and attach them to a `pro` entitlement in RevenueCat:
   - `verbo_pro_monthly` (₹199/mo India · $6.99/mo global, 7-day free trial)
   - `verbo_pro_annual` (₹1,499/yr India · $49.99/yr global, 7-day free trial)
3. Set RevenueCat's webhook URL to:
   `https://<your-backend-domain>/api/webhooks/revenuecat`
   with `Authorization: Bearer <REVENUECAT_WEBHOOK_SECRET>`.

## 3. Build Mobile Binaries (Capacitor)
Export your live backend URL and RevenueCat public keys, rebuild `www/`, and sync native projects:
```zsh
export VERBO_API_BASE_URL="https://<your-backend-domain>"
export REVENUECAT_GOOGLE_API_KEY="goog_..."
export REVENUECAT_APPLE_API_KEY="appl_..."
npm run sync:mobile
```

### Android (Google Play Store — $25 one-time account)
1. Install Android Studio + JDK 17.
2. Open `android/` in Android Studio (`npx cap open android`).
3. Generate a signed App Bundle (`Build -> Generate Signed Bundle / APK -> Android App Bundle (.aab)`).
4. Upload `.aab` to Google Play Console (Internal Testing → Closed Testing → Production), linking `https://<your-backend-domain>/privacy` as Privacy Policy.

### iOS (Apple App Store — $99/year account)
1. Install Xcode + CocoaPods (`sudo gem install cocoapods`) on macOS, then run `npx cap sync ios`.
2. Open `ios/App/App.xcworkspace` in Xcode (`npx cap open ios`).
3. Set Signing Team & Bundle ID (`com.verboai.app`), enable **In-App Purchase** capability, archive (`Product -> Archive`), and upload to App Store Connect.
4. Submit Privacy Policy (`.../privacy`), Terms (`.../terms`), and note in-app **Delete Account** under Settings.
