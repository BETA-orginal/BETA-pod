# راهنمای کامل ساخت و اعتمادسازی نسخه اندروید BETA POD

تمام پیش‌نیازهای فنی برای نصب امن، قابل اعتماد و سازگار با **Android / Google Play / PWABuilder** داخل این پروژه آماده شده است:

## مواردی که در پروژه تنظیم شده‌اند
- **بسته بومی اندروید (Capacitor 7):** نام `BETA POD`، شناسه `com.betapod.player`، نسخه `1.0.0`، آیکون‌های لانچر (مربعی، گرد، adaptive) و اسپلش‌اسکرین تیره (`#08090D`).
- **امنیت شبکه اندروید:** فعال‌بودن `usesCleartextTraffic="false"` و فایل `network_security_config.xml` (فقط HTTPS معتبر با گواهی‌های سیستم).
- **دسترسی‌های ضروری پخش‌کننده:** دسترسی به فایل‌های صوتی، ویدیویی، تصاویر، `WAKE_LOCK` و `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.
- **امضای Release (برای کاهش هشدار Play Protect و آپدیت راحت):** پشتیبانی از Keystore با امضای **v1 + v2** در `android/app/build.gradle` و قواعد **ProGuard/R8** برای Capacitor.
- **صفحه سیاست حریم خصوصی (`/privacy.html`):** دوزبانه (فارسی/انگلیسی) با توضیح ذخیره‌سازی کاملاً محلی و صفر ردیابی (مورد نیاز Google Play و PWABuilder).
- **تأیید مالکیت دامنه (`/.well-known/assetlinks.json`):** قالب Digital Asset Links برای حذف نوار آدرس در حالت PWABuilder/TWA.
- **مانیفست کامل PWA:** شامل `id`, `short_name`, `display_override`, `launch_handler`, `shortcuts`, `icons` (192/512/maskable) و `screenshots` (موبایل و دسکتاپ).

---

## ۱) ساخت کلید امضای اختصاصی (Keystore) برای نسخه رسمی و قابل اعتماد
روی سیستم خود یک بار این دستور را اجرا کنید (فایل `.jks` و رمز آن را جای امن نگه دارید):
```bash
keytool -genkey -v -keystore betapod-release.jks \
  -alias betapod -keyalg RSA -keysize 2048 -validity 10000
```
گرفتن اثر انگشت **SHA-256** کلید:
```bash
keytool -list -v -keystore betapod-release.jks -alias betapod
```

---

## ۲) ساخت خودکار در GitHub Actions (APK و AAB امضاشده)
1. پروژه را به **GitHub** منتقل کنید.
2. در حالت عادی بدون هیچ تنظیمی، فایل **`BETA-POD-debug-apk`** در تب **Actions** ساخته می‌شود.
3. برای ساخت نسخه **Release امضاشده** (هم `APK` و هم `AAB` برای Google Play)، این ۴ Secret را در مسیر `Settings > Secrets and variables > Actions` اضافه کنید:
   - `ANDROID_KEYSTORE_BASE64` (محتوای فایل `.jks` تبدیل‌شده به Base64)
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (`betapod`)
   - `ANDROID_KEY_PASSWORD`
4. در پایان اجرای وورک‌فلو، اثر انگشت **SHA-256** به‌صورت خودکار در خلاصه اجرا چاپ می‌شود و فایل‌های `BETA-POD-release-apk` و `BETA-POD-play-store-aab` قابل دانلود خواهند بود.

---

## ۳) استفاده با PWABuilder (اختیاری)
1. اپ را روی یک دامنه عمومی **HTTPS** منتشر کنید (مثلاً Vercel یا Netlify).
2. در فایل `public/.well-known/assetlinks.json` مقدار `REPLACE_WITH_SHA256_CERT_FINGERPRINT` را با **SHA-256** کلید امضای خود جایگزین کنید.
3. لینک عمومی سایت را در **pwabuilder.com** وارد کنید و بخش **Privacy Policy** را روی `https://your-domain/privacy.html` بگذارید.
