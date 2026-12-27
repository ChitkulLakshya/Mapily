# Mapily

Find somewhere to eat in Hyderabad or Bengaluru, and the card offer that takes the most off the bill.

- **Offers** are read from the banks' own public offer pages, about every half hour. Nothing is invented: each offer links to its source, and a page that can't be read falls back to the last saved copy, marked as such.
- **Bill calculator** sorts offers by what they save on your bill, using the minimum spend and cap in the wording.
- **How you pay** hides offers your cards can't use, down to the network when an offer depends on it. The choice stays in the browser.
- **Dine-in offers** at named restaurants show on the map too. RBL Bank gives these no end date, so they say to call first and never count as the best saving.
- **Places** lists over 15,000 places on a map, with search, area, distance and "Pick one for me".
- **My list** keeps the places you want to go to and the ones you've been to, with dates and notes. It can bring in places saved on Google Maps from a [Google Takeout](https://takeout.google.com/) export (Google has no way for apps to read them directly). The file is read in the browser, never uploaded. The list stays in the browser too, and can be downloaded as a copy and opened on another device.
- **Coming up** shows planned visits in the next two weeks with the offers that work that day, and which places on the list have an offer, marking new ones. Visits and end dates can be added to Google, Apple or Outlook calendars.
- **Together** works out whose card should pay for a group. The plan (people, their banks and cards, places, the bill) travels in the link's `#` part, which browsers don't send to the server. Friends add themselves and send the link back, and opening it merges the copies.
- **`/api/calendar?pay=Axis Bank,HSBC&city=hyderabad`** is a calendar to subscribe to, with the last day of each food offer for those banks.

## Run it

```sh
npm install
npm run dev
```

The dev server also answers `/api/offers`, reading the bank pages live.

| Command | What it does |
| --- | --- |
| `npm test` | Checks the offer reading and savings rules |
| `npm run lint` | Lints the code |
| `npm run build` | Builds the site into `dist/` |
| `npm run offers:refresh` | Reads every source now and updates the saved copy in `public/data/offers.json` |

## Where the data comes from

| Data | Source |
| --- | --- |
| Offers | Axis Bank, SBI Card, HSBC India, ICICI Bank, RBL Bank, IndusInd Bank |
| Places | [Overture Maps](https://overturemaps.org), downloaded by `scripts/build-places.py` |
| Map | [OpenStreetMap](https://www.openstreetmap.org/copyright) |

These were checked and left out:

| Site | Why |
| --- | --- |
| Zomato | `robots.txt` shuts out automated readers |
| GrabOn | Its terms forbid copying its coupons |
| EazyDiner | Its terms allow personal use only |
| IndusInd's restaurant list | Hidden on its page, and names no discount |
| Swiggy, EatSure | Refuse automated readers |
| MobiKwik, Domino's | No offers in the page itself |
| BOBCARD, HDFC SmartBuy | Could not be reached reliably |

## Add an offer source

1. Check the site's `robots.txt` and terms allow it.
2. Add a reader in `server/offers/sources/` that turns the page into `RawOffer`s. `hsbc.ts` is a short example.
3. List it in `server/offers/sources/index.ts` and add a test in `tests/sources.test.ts`.

## How it fits together

- `src/`: the website (Vite, React, Tailwind)
- `api/offers.ts`: the Vercel function behind `/api/offers`
- `server/offers/`: reads the sources
- `shared/offer.ts`: offer types, and the rules that read discounts, dates and codes
- `backend/`: the first version's Express and MongoDB server. The website no longer uses it. It needs a `backend/.env`, copied from `backend/.env.example`.
