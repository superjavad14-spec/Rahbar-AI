# راه‌اندازی منابع دستیار نهج‌البلاغه

دستیار نهج‌البلاغه از پایگاه خصوصی Supabase استفاده می‌کند و به Cloudflare R2 وابسته نیست. فایل فشردهٔ منابع در مخزن عمومی قرار نمی‌گیرد.

## پیش‌نیاز

- Python 3.10 یا جدیدتر
- دریافت بستهٔ `nahj_assistant_integration_kit.zip` از گفت‌وگوی ChatGPT و قرار دادن آن در ریشهٔ مخزن
- دسترسی مدیر پروژه به کلید محرمانهٔ Supabase با سطح `service_role` یا کلید Secret معادل آن

**کلید را در گفتگو، GitHub، فایل قابل انتشار یا کد فرانت‌اند قرار ندهید.** فقط در متغیر محیطی ترمینال محلی استفاده کنید.

## اجرای واردسازی در Windows PowerShell

ابتدا وارد پوشهٔ مخزن شوید. اگر از Miniconda استفاده می‌کنید، محیط پایه را فعال کنید. سپس این دستورات را در PowerShell اجرا کنید:

```powershell
conda activate base
$env:SUPABASE_URL = "https://wsafucfmfcxgujicggiy.supabase.co"
$secureKey = Read-Host "Supabase service_role/secret key" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)

try {
    $env:SUPABASE_SERVICE_ROLE_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    py -3 .\scripts\import_nahj_sources.py --bundle .\nahj_assistant_integration_kit.zip
}
finally {
    Remove-Item Env:SUPABASE_SERVICE_ROLE_KEY -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
```

اسکریپت ۷٬۰۳۳ رکورد را در بسته‌های کوچک وارد می‌کند، خطاهای موقت را تا دو بار دوباره امتحان می‌کند و در پایان تعداد رکوردهای پایگاه داده را بررسی می‌کند. اجرای دوبارهٔ اسکریپت امن است؛ شناسه‌های پایدار با upsert به‌روزرسانی می‌شوند و رکورد تکراری نمی‌سازند.

## بررسی فعال‌شدن

پس از پیام موفقیت اسکریپت، صفحهٔ دانش‌پژوه را دوباره بارگذاری کنید. وضعیت دستیار نهج‌البلاغه از «در انتظار بارگذاری منابع» به «فعال» تغییر می‌کند. مسیر سلامت:

`https://rahbar-ai-api.superjavad14.workers.dev/health/nahj`

در پاسخ آماده، مقدار `ok` برابر `true` و تعداد منابع ۷٬۰۳۳ است.

## سیاست ارجاع

- متن عربی و ترجمهٔ فارسی برای بازیابی متن اصلی استفاده می‌شوند.
- شرح‌ها و منابع کمکی فقط برای فهم و بازیابی شاهد پشتیبان استفاده می‌شوند.
- ارجاع قابل نمایش فقط به «نهج‌البلاغه، خطبه N»، «نهج‌البلاغه، نامه N» یا «نهج‌البلاغه، حکمت N» است.
- بخش پشتیبان فقط وقتی ارجاع می‌گیرد که شناسهٔ آن به یک بخش اصلی معتبر پیوند خورده باشد؛ شماره از روی صفحه یا حدس ساخته نمی‌شود.
