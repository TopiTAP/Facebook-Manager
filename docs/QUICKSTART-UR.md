# Facebook Manager — pehli dafa kaise chalayein

[README](../README.md) · [Detailed guide in English](HOW-TO-USE.md)

## 1. App kholen

Windows par [Node.js](https://nodejs.org/) ka supported 64-bit version npm ke saath install karein. Minimum version 22.16 hai. Project extract kar ke us folder mein **`start.cmd`** double-click karein jahan `package.json` hai. Pehli dafa internet chahiye aur kuch waqt lag sakta hai. Terminal khula rakhein.

## 2. Bina login ke practice karein

1. **Local Profiles** mein `Practice` likh kar **Add profile** dabayein.
2. **Add Facebook Page** mein `Practice` select karein. Page name `Sample Garden` aur ID `90123` dalein. **Add Page** dabayein. Yeh sirf practice ki entry hai. Isay connect na karein.
3. **Bulk CSV Dispatch → Import CSV** mein [examples/campaign.csv](../examples/campaign.csv) kholen. Do rows dikhni chahiye. Doosri caption ki do lines hain.
4. **Queue (2)** dabayein. Naye workspace mein **Automation Pipeline** par do local drafts aur `0 pending` dikhna chahiye. Facebook par kuch publish nahi hoga.
5. Apni post likhne ke liye **Command Studio → Quick Composer → Text Post** mein Page chunein, caption likhein aur **Add local draft to queue** dabayein. Photo, Video aur Reel ke liye file bhi chunein.

## 3. Apna Page aur browser set karein

- **System Preferences → Browser for external links** mein Auto pehle Edge, phir Chrome dekhta hai. Browser badalne ke liye list ya **Choose file** use karein aur **Save Changes** dabayein. Browser install karne ke baad **Rescan** karein.
- Apne asli Page ke liye **Add Facebook Page** mein uski numeric ID ya Business Suite URL dalein. ID dobara check karein. Browser mein login karne se publishing ki ijazat app ko nahi milti.
- Sirf apne authorized Page ka **Page access token** usi Page ke saamne **Local Profiles → Connect Page** mein use karein. Password, OTP aur cookies kabhi na dalein. App poori tarah quit karne ke baad dobara connect karna hoga.

## 4. Publish karne se pehle

**Automation Pipeline** mein pencil se post edit karein. **Save as Draft** local rehta hai. **Publish on authorized start** aglay approved run mein publish ho sakta hai. **Schedule for Later** ke liye future time chunein aur **Save Changes** dabayein.

**Start Queue Automation** se pehle saare Pages, captions, files aur times check karein. Filter lagane se run sirf visible rows tak limited nahi hota. Sirf ek post ke liye us row ka send button use karein. **Authorize publishing** real post bhej sakta hai. Live service ki testing abhi baqi hai.

Schedule ke waqt computer awake, app khuli aur Page connected hona chahiye. Agar **Review** aaye to pehle Meta Business Suite mein check karein. Wohi post dobara bhejne se duplicate ban sakta hai.

## 5. Backup aur exit

**System Preferences → Storage & Backup → Export Backup (.ZIP)** se planning data save karein. Media files ki copy alag rakhein. ZIP, logs, tokens aur apna Data folder private rakhein. Restore purana workspace replace karta hai. Window band karne par app tray mein chal sakti hai. Poori tarah band karne ke liye tray mein **Quit Application** use karein.
