# Rewarded video ads and Google AdMob

> **Not part of Viking Raid v1.13.0.** The default release ships without AdMob or Google UMP, hides the ad box and collects no ad data. Keep this page for a future update that adds rewarded ads. Before that update, restore the native plugin and SDKs, update `docs/privacy.html`, and update the Play Console **Ads** and **Data safety** answers.

_Last updated: January 2, 2027_

Viking Raid is free to play. The Google Play app includes an optional reward video ad. You see an ad only when you tap the watch button in the game. You can watch a limited number of videos each day to get in-game gems. Gems can be spent on stat points for your character. If you do not tap the watch button, the app does not ask for an ad. The browser version of the game does not show ads.

Ads come from Google AdMob. We do not run our own ad network. We do not get your personal data from Google. Google and its ad partners collect and use data to show ads, measure ads, and stop ad fraud.

## Data that Google's ads SDK collects

When the app asks Google for an ad, the Google Mobile Ads SDK collects and shares this data:

- **IP address.** Google uses it to send the ad and to estimate your general location (city or region). It is not exact GPS location.
- **App and ad interactions.** For example, app launches, taps, and video views.
- **Diagnostic data.** For example, crash logs, app launch time, hang rate, and energy use.
- **Device and account IDs.** The Android advertising ID, the app set ID, and, where relevant, IDs of accounts signed in on your phone.

Google uses this data for advertising, analytics, and fraud prevention. Google says it encrypts this data in transit with TLS. Google also shares this data with its ad partners. You can read the details in the links below.

We do not receive your personal data from Google. We only see combined reports, such as how many ads were watched in total.

## Consent and your choices

- In the European Economic Area (EEA), the UK, and Switzerland, you see a consent form from Google before the first ad loads. In some US states, you see a choice form too. The form is made with Google's User Messaging Platform (UMP).
- The form shows the options your region requires. You can agree to personalized ads, ask for non-personalized ads, or refuse ads.
- If you refuse consent, the game still works. You just cannot watch ads for the bonus.
- Google's SDK stores your choice on your phone and uses it for later ad requests.
- You can change or withdraw your consent at any time. Open the game, tap ⚡, then tap **Privacy options**. Google's form opens again with the same choices. If your region does not need a consent form, the game tells you that no choice is needed.
- Personalized ads use your advertising ID and your app activity to pick ads. Non-personalized ads use less data, such as the app and your general location. Google still collects data for fraud prevention and basic ad measurement.
- To reset or delete your advertising ID, open your phone's Settings app, then go to Google → Ads. The menu name can differ by phone maker and Android version.
- To turn off ad personalization for your Google account, use [Google Ads Settings](https://adssettings.google.com).

## Links

- [Google Privacy Policy](https://policies.google.com/privacy)
- [How Google uses information from apps that use its services](https://policies.google.com/technologies/partner-sites)
- [Google's list of ad technology partners](https://support.google.com/admob/answer/9012903)
- [Google's Google Play data disclosure for the Mobile Ads SDK](https://developers.google.com/admob/android/privacy/play-data-disclosure)
- [Google Ads Settings](https://adssettings.google.com)

## What we do not do

- We do not ask for your name, email address, or an account to play.
- We do not sell your personal data.
- We do not show ads in the browser version of the game.
- Viking Raid is not designed for children under 13.

## Contact us

Questions about ads or privacy? Contact New Era Studios LLC at newerastudiosllc@gmail.com.

---

## Notes for you (do not publish)

1. The policy page in `docs/privacy.html` is filled with New Era Studios LLC, January 2, 2027 and newerastudiosllc@gmail.com. It has no ads section for v1.13.0. When you add ads, add that section from this file and keep it in step with this file.
2. **Privacy options button.** The in-game **Privacy options** button (⚡ → Privacy options) shows on Android only, and only after you set the rewarded ad unit ID. It calls Google's UMP privacy options form. Check it on an internal-testing build with a test EEA location.
3. **Age rule.** The draft says the game is not for children under 13. Check that this matches your Play Console target audience and content rating.
4. **Consent refusal wording.** The draft says the form can offer a refusal option. Make sure your AdMob consent message (Privacy & messaging) includes the "Do not consent" choice, or edit the line to match the options you publish.
5. **Keep it in step with the Data safety form.** The data list matches Google's Play data disclosure page as of January 2027 and the Data safety answers in `LAUNCH_CHECKLIST.md` 5.4 (ads data shared with Google for advertising, analytics, and fraud prevention).
6. **Add the URL to AdMob.** Put the hosted policy URL in AdMob → Privacy & messaging so the consent form shows it (see `LAUNCH_CHECKLIST.md` 10.5).
