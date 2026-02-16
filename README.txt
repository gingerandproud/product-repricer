Product Pricing Tool (Hostinger + PHP)

Setup
1) Upload the whole folder to your hosting (public_html or a subfolder).
2) Ensure these exist and are writable by the web server:
   - data/companies.json
   - data/products.json

CSV import headers (row 1)
- price (treated as RRP)
- code
- product name

VAT controls
- Manual input RRP: how to interpret the RRP value you type in the Add product form.
- CSV prices are: how to interpret the "price" column during import.
- Display prices: controls how RRP + derived prices are shown in the table and exports.

Pricing
- Buying price = RRP × (1 - buyingDiscountPct/100)
- Discounted sell price uses the Excel method:
  =ROUND((ROUND(((RRP*discount)*VAT),0)-0.01)/VAT,2)
  where discount = (1 - sellingDiscountPct/100)
- Display Inc VAT shows the final inc VAT total (will end .99).
- Display Ex VAT shows the back-calculated ex VAT value (2dp).

Endpoints
- GET/POST api/companies.php
- GET/POST api/products.php
