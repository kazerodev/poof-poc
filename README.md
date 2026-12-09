# Poof POC

Proof of concept for Poof (working name: Rounds), our FinalDP project. Poof is an app for friend groups that want to meet more often. The group votes on a date, everyone pays their share, and the activity stays a secret until the whole group is at the meeting point.

The hardest technical part of the idea is the end of that flow: the server has to check that every paid member is really at the meeting point before it shows the activity. This POC tests that part, plus the date vote and the wallet.

The same logic also runs in our Lovable prototype (Screens > Technical POC, route /poc) on Lovable Cloud. This repo is the version you can run on your own laptop.

## What it does

- Date vote: when enough members say yes to a date, the meetup is approved and the clue and meeting point show up.
- Wallet: top up 20 or 50 euro and get 10% extra.
- Pay: only people who said yes can pay. If the wallet is too low you get an error.
- Check-in: the phone sends its location. The server calculates the distance (haversine formula) and only accepts it within 150 m. A check-in counts for 15 minutes.
- Reveal: only works when every paid member is checked in. Otherwise the server tells you who is missing.
- The activity name, venue and booking code are never sent before the reveal.

## Run it locally

You need Node.js 18 or newer.

```
npm install
npm start
```

Open http://localhost:3000. Pick a member at the top and try the buttons.

A quick way to see the whole flow:

1. Click "Everyone says yes to 19 Dec". The meetup is approved and the clue shows up.
2. As "You", click "Pay my share". It fails, because your wallet is empty. Top up 50 euro and click "Everyone pays".
3. Pick each member and click "Simulate: at meeting point". Try "Reveal activity" before the last one checks in: the server tells you who is missing.
4. When all 5 are checked in, "Reveal activity" shows the activity and the booking code.

"Check in with my location" uses the real location of your laptop. Browsers only share the location on localhost or https, so it will not work if you open the page from your phone over wifi. For that, use the "Simulate" buttons, or the version in our Lovable prototype.

Run the tests:

```
npm test
```

## What is fake in this POC

- Login: you pick the member from a list (the server reads a header). The real app needs accounts.
- Data is kept in memory, so it resets when you restart the server.
- Payments use a wallet number, not Stripe.

## Files

- server.js: the API and all the rules
- store.js: demo data (5 members, 1 meetup, 1 activity)
- public/index.html: one test page
- test.js: tests for the full flow

## Learnings

What worked well
- Putting all rules on the server. The app only shows what the server sends, so nobody can see the secret activity early by looking at the code or the network tab.
- The distance check with the haversine formula is small and easy to test.
- Splitting the meetup into states (pending, approved, confirmed, revealed) made every rule simple.

Hardest part
- Deciding when the reveal is allowed. What if someone checks in and then walks away, or one person is late? We added a 15 minute limit, but we need to talk about it as a team.

What will be harder in the real app
- GPS is not exact inside buildings or busy stations. 150 m worked in tests, but needs testing outside.
- Real payments with Stripe, refunds and the 24 hour cancel rule.
- Sending the clue and photo prompts at the right time (scheduled jobs and push).

What won't work or doesn't fit
- Bluetooth between phones (to check that phones are really together) is not supported well in mobile browsers, especially on iPhone. GPS check-in is the realistic option for a web app.
- Faking your location is still possible. For a friend group app we think that risk is fine for now.
