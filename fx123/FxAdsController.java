package it.napolicarte.game;

import android.app.Activity;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

/**
 * FX122: native AdMob host for the trusted appassets WebView.
 *
 * IMPORTANT: Only for package it.napolicarte.fix1 once the corresponding
 * AdMob application ID has been VERIFIED in the AndroidManifest.
 *
 * Test ads deliberately enabled in this staging implementation. Disable
 * TEST_ADS only AFTER a real-device test and consent/store review.
 * Banner occupies its own native safe area and never overlays game controls.
 * Interstitial is requested only on an explicit finished-match event.
 */
public final class FxAdsController {
    private static final String TAG = "NapoliFXAds";
    private static final boolean TEST_ADS = true;
    private static final String BANNER_PROD = "ca-app-pub-3210480040948197/6748674814";
    private static final String INTERSTITIAL_PROD = "ca-app-pub-3210480040948197/8612420823";
    private static final String BANNER_TEST = "ca-app-pub-3940256099942544/9214589741";
    private static final String INTERSTITIAL_TEST = "ca-app-pub-3940256099942544/1033173712";
    private static final long INTERSTITIAL_GAP_MS = 3 * 60 * 1000L;
    private static final int GAME_INTERVAL = 3;

    private final Activity activity;
    private final WebView web;
    private final FrameLayout nativeRoot;
    private final FrameLayout bannerSlot;
    private AdView banner;
    private InterstitialAd interstitial;
    private String screen = "game";
    private String lastCompletedMatch = "";
    private int completedMatches = 0;
    private boolean wantsBanner = false;
    private boolean consentRequested = false;
    private boolean consentInFlight = false;
    private boolean adsReady = false;
    private boolean bannerLoading = false;
    private boolean bannerLoaded = false;
    private boolean interstitialLoading = false;
    private boolean destroyed = false;
    private long lastInterstitialAt = 0L;

    public FxAdsController(Activity activity, WebView web, FrameLayout nativeRoot) {
        this.activity = activity;
        this.web = web;
        this.nativeRoot = nativeRoot;
        bannerSlot = new FrameLayout(activity);
        bannerSlot.setVisibility(View.GONE);
        FrameLayout.LayoutParams slotParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        nativeRoot.addView(bannerSlot, slotParams);
    }

    @JavascriptInterface
    public void screen(String requested) {
        if (!"home".equals(requested) && !"market".equals(requested) && !"game".equals(requested)) return;
        activity.runOnUiThread(() -> {
            if (destroyed) return;
            screen = requested;
            wantsBanner = "home".equals(requested) || "market".equals(requested);
            if (!wantsBanner) hideBanner();
            else if (adsReady) ensureBanner();
            requestConsentOnce();
        });
    }

    /** Called only after the game engine verifies a completed match. */
    @JavascriptInterface
    public void matchFinished(String matchKey) {
        if (matchKey == null || !matchKey.matches("[A-Za-z0-9_:.\\-]{6,100}")) return;
        activity.runOnUiThread(() -> {
            if (destroyed || matchKey.equals(lastCompletedMatch)) return;
            lastCompletedMatch = matchKey;
            completedMatches++;
            // No surprise full-screen ad during a match or during game launch.
            if (completedMatches % GAME_INTERVAL != 0) return;
            long now = SystemClock.elapsedRealtime();
            if (!adsReady || interstitial == null) return;
            if (lastInterstitialAt != 0 && now - lastInterstitialAt < INTERSTITIAL_GAP_MS) return;
            InterstitialAd ready = interstitial;
            interstitial = null;
            lastInterstitialAt = now;
            ready.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { preloadInterstitial(); }
                @Override public void onAdFailedToShowFullScreenContent(@NonNull AdError error) {
                    Log.w(TAG, "Interstitial show failed: " + error.getCode());
                    preloadInterstitial();
                }
            });
            ready.show(activity);
        });
    }

    private void requestConsentOnce() {
        if (destroyed || consentInFlight || consentRequested) return;
        consentRequested = true;
        consentInFlight = true;
        ConsentInformation consent = UserMessagingPlatform.getConsentInformation(activity);
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder().build();
        consent.requestConsentInfoUpdate(activity, parameters, () -> {
            UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, formError -> {
                consentInFlight = false;
                if (destroyed) return;
                if (consent.canRequestAds()) initializeAds();
                else Log.i(TAG, "User consent not available; no ads requested");
            });
        }, requestError -> {
            consentInFlight = false;
            // Consent Information may be cached from a previous session.
            if (!destroyed && consent.canRequestAds()) initializeAds();
            else Log.i(TAG, "Consent update failed: " + requestError.getMessage());
        });
    }

    private void initializeAds() {
        if (adsReady || destroyed) return;
        adsReady = true;
        MobileAds.initialize(activity, initializationStatus -> activity.runOnUiThread(() -> {
            if (destroyed) return;
            if (wantsBanner) ensureBanner();
            preloadInterstitial();
        }));
    }

    private void ensureBanner() {
        if (destroyed || !wantsBanner || !adsReady) return;
        if (banner != null) {
            if (bannerLoaded && banner.getParent() == bannerSlot) showBanner();
            return;
        }
        int deviceWidth = (int) (activity.getResources().getDisplayMetrics().widthPixels
                / activity.getResources().getDisplayMetrics().density);
        int bannerWidth = Math.max(1, deviceWidth - 16);
        banner = new AdView(activity);
        banner.setAdUnitId(TEST_ADS ? BANNER_TEST : BANNER_PROD);
        banner.setAdSize(AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(activity, bannerWidth));
        bannerSlot.removeAllViews();
        bannerSlot.addView(banner, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        bannerLoading = true;
        bannerLoaded = false;
        banner.setAdListener(new AdListener() {
            @Override public void onAdLoaded() {
                bannerLoading = false;
                bannerLoaded = true;
                if (wantsBanner) showBanner();
            }
            @Override public void onAdFailedToLoad(@NonNull LoadAdError error) {
                bannerLoading = false;
                bannerLoaded = false;
                hideBanner();
                Log.w(TAG, "Banner unavailable: " + error.getCode() + ":" + error.getMessage());
            }
        });
        banner.loadAd(new AdRequest.Builder().build());
    }

    private void showBanner() {
        if (destroyed || !wantsBanner || banner == null) return;
        bannerSlot.setVisibility(View.VISIBLE);
        int height = banner.getAdSize().getHeightInPixels(activity);
        setWebBottomMargin(Math.max(0, height));
    }

    private void hideBanner() {
        bannerSlot.setVisibility(View.GONE);
        setWebBottomMargin(0);
    }

    private void setWebBottomMargin(int px) {
        ViewGroup.LayoutParams lp = web.getLayoutParams();
        if (lp instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams fl = (FrameLayout.LayoutParams) lp;
            if (fl.bottomMargin != px) {
                fl.bottomMargin = px;
                web.setLayoutParams(fl);
            }
        }
    }

    private void preloadInterstitial() {
        if (!adsReady || destroyed || interstitialLoading || interstitial != null) return;
        interstitialLoading = true;
        InterstitialAd.load(activity,
                TEST_ADS ? INTERSTITIAL_TEST : INTERSTITIAL_PROD,
                new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(@NonNull InterstitialAd ad) {
                        interstitialLoading = false;
                        if (!destroyed) interstitial = ad;
                    }
                    @Override public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        interstitialLoading = false;
                        Log.w(TAG, "Interstitial unavailable: " + error.getCode());
                    }
                });
    }

    public void onPause() { if (banner != null) banner.pause(); }
    public void onResume() { if (!destroyed && banner != null) banner.resume(); }
    public void onDestroy() {
        destroyed = true;
        hideBanner();
        if (banner != null) {
            bannerSlot.removeAllViews();
            banner.destroy();
            banner = null;
        }
        interstitial = null;
    }
}