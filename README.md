<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
<<<<<<< HEAD
<<<<<<< HEAD
>>>>>>> 6480a62eba34c56bcd432876488f2e4ae467fb47
>>>>>>> 2f2f06cabea634320ea27d958c56dc11c525c749
# Apna Rishta

## A) Local test (koi account ya key nahi chahiye)

    npm install
    npm run dev

Browser mein http://localhost:5173 kholen.
`.env.local` na ho to site LOCAL TEST MODE mein chalti hai: data isi browser mein rehta hai,
aur email ka code screen par hi dikhta hai.

## B) Live keys ke saath local test

`.env.example` ko copy karke `.env.local` banayen, values bharen, phir `npm run dev` dobara chalayen.
`/api` wale server functions bhi isi command se chalte hain.

### Supabase
1. supabase.com par project banayen.
2. SQL Editor -> `supabase-schema.sql` pura paste karke Run.
3. Project Settings -> API keys: Project URL, publishable key, secret key `.env.local` mein dalen.
4. Authentication -> Providers -> Email: **Confirm email ON**.

### Email code (zaroori)
Supabase ki apni email service sirf aap ki team ko, ghante mein 2 email bhejti hai.
Is liye apni SMTP lagayen:
1. apnarishta.website@gmail.com par 2-Step Verification ON karen, phir "App password" banayen.
2. Supabase -> Authentication -> Emails -> SMTP Settings -> custom SMTP ON:
   host `smtp.gmail.com`, port `465`, username poora Gmail, password = App password,
   sender email = wahi Gmail, sender name = Apna Rishta.
3. Authentication -> Emails -> Templates mein **Confirm signup** aur **Reset password**,
   dono mein link ki jagah code likhen:

       <h2>Apna Rishta</h2>
       <p>Your code: <b>{{ .Token }}</b></p>

### Backblaze B2 (photos)
1. Bucket banayen, "Public" rakhen.
2. Application Key banayen (sirf is bucket ke liye).
3. keyID, applicationKey, bucketId, bucket name `.env.local` mein dalen.

### Admin
Page: `/#score-admin`. Username aur password wahi jo aap ko alag se diye gaye the.
Pehli dafa login karke password badal den. `ADMIN_SESSION_SECRET` mein koi lamba random text likhen.

## C) Deploy (Vercel)
1. Project upload/import karen.
2. Settings -> Environment Variables mein `.env.local` wali sab values dalen.
3. Deploy. `.env.local` ko kabhi GitHub par na dalen.

## Abhi baaqi
Interests, chat, notifications aur favourites abhi sirf browser mein save hote hain.
Do alag phones ke members ek dusre ko message nahi kar sakte jab tak inhen Supabase mein na le jaya jaye.

## AI (Google Gemini)
Admin panel -> settings: enter the key, Test, turn AI on, Save.

## Site settings and privacy
Admin panel -> settings -> Site settings: email, contact number, WhatsApp number, Instagram link.
About and Privacy texts: "Edit website pages" (each language is edited separately).
The contact form sends through FormSubmit: after changing the email, send one test message and
click the activation link FormSubmit mails to the new address.
No database change is needed for this step.


## Chat rules, alerts and Gemini
- Always blocked in chat: digits, number words in a row, links, e-mails, social media names. With AI on, Gemini also checks other chat messages and profile text.
- Admin -> Gemini AI: save the API key, turn AI on, chat with Gemini, change watch rules and model.
- Alerts: Admin -> Alerts.
- Tell members in the privacy policy that chat and profiles are checked by an AI service.

## Real e-mail verification (needed before launch)
1. Supabase: run supabase-schema.sql, then add VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY on Vercel and redeploy.
2. Authentication > Sign In / Providers > Email: "Confirm email" ON, OTP length 6.
3. Authentication > Emails > SMTP: host smtp.gmail.com, port 465, your Gmail, and a Google App Password.
4. Email templates "Confirm signup" and "Reset password": put {{ .Token }} in the body so the code is sent.
<<<<<<< HEAD
=======
<<<<<<< HEAD
=======
=======
# ApnaRishta-
>>>>>>> 268356ac7700609dd8ee64ec805e1206dc33e285
=======
# ApnaRishta-
>>>>>>> 5affd10fd8c78abc13bf6bf4e6bd7ec6f7baa663
>>>>>>> 6480a62eba34c56bcd432876488f2e4ae467fb47
>>>>>>> 2f2f06cabea634320ea27d958c56dc11c525c749
