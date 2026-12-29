# MITEC Quotation App
## Chalane ka tareeqa (Node 20.19+)
    npm install
    npm run dev
Keys ke baghair DEMO mode chalta hai.

## Asli use (Supabase)
1. supabase.com par project banayein, SQL Editor mein supabase/schema.sql chalayein.
2. Authentication settings mein public sign-ups BAND karein (zaroori), phir staff users khud add karein.
3. .env.example ko .env naam se copy karke URL aur anon key daalein.
4. npm run build, phir dist folder deploy karein (env variables hosting par bhi set karein).
5. Backup: quotes table ko waqt waqt par export karein.
