import express from "express";
import { fileURLToPath } from "url";
import { createStore } from "./store.js";

const RADIUS_METERS = 150;
const CHECKIN_VALID_MINUTES = 15;
const TOPUP_BONUS = { 20: 2, 50: 5 };

export function createApp() {
  const db = createStore();
  const app = express();
  app.use(express.json());
  app.use(express.static(fileURLToPath(new URL("./public", import.meta.url))));

  app.use("/api", (req, res, next) => {
    const user = db.users.find((u) => u.id === req.get("x-user-id"));
    if (!user) return res.status(401).json({ error: "Unknown user" });
    req.user = user;
    next();
  });

  function getMeetup(req, res) {
    const meetup = db.meetups.find((m) => m.id === req.params.id);
    if (!meetup) {
      res.status(404).json({ error: "Meetup not found" });
      return null;
    }
    const circle = db.circles.find((c) => c.id === meetup.circleId);
    if (!circle.members.includes(req.user.id)) {
      res.status(403).json({ error: "You are not in this group" });
      return null;
    }
    return { meetup, circle };
  }

  function publicMeetup(meetup, circle) {
    const activity = db.activities.find((a) => a.id === meetup.activityId);
    return {
      id: meetup.id,
      circle: circle.name,
      status: meetup.status,
      dateOptions: meetup.dateOptions,
      votes: meetup.votes,
      date: meetup.date,
      attendees: meetup.attendees,
      pricePerPerson: activity.pricePerPerson,
      clue: meetup.status === "pending" ? null : activity.clue,
      meetingPoint: meetup.status === "pending" ? null : activity.meetingPoint,
      paid: meetup.payments,
      checkins: Object.keys(meetup.checkins),
      revealed: meetup.revealed,
      activity: meetup.revealed ? { name: activity.name, venue: activity.venue, bookingCode: meetup.bookingCode } : null
    };
  }

  app.get("/api/me", (req, res) => {
    res.json({ id: req.user.id, name: req.user.name, wallet: req.user.wallet });
  });

  app.get("/api/meetups/:id", (req, res) => {
    const found = getMeetup(req, res);
    if (!found) return;
    res.json(publicMeetup(found.meetup, found.circle));
  });

  app.post("/api/meetups/:id/votes", (req, res) => {
    const found = getMeetup(req, res);
    if (!found) return;
    const { meetup, circle } = found;
    const { date, answer } = req.body;
    if (meetup.status !== "pending") return res.status(409).json({ error: "Voting is closed" });
    if (!meetup.dateOptions.includes(date)) return res.status(400).json({ error: "Not a proposed date" });
    if (!["yes", "maybe", "no"].includes(answer)) return res.status(400).json({ error: "Answer must be yes, maybe or no" });

    meetup.votes[date] = meetup.votes[date] || {};
    meetup.votes[date][req.user.id] = answer;

    const yesCount = Object.values(meetup.votes[date]).filter((a) => a === "yes").length;
    if (yesCount >= circle.minAttendance) {
      meetup.status = "approved";
      meetup.date = date;
      meetup.attendees = Object.keys(meetup.votes[date]).filter((id) => meetup.votes[date][id] === "yes");
    }
    res.json(publicMeetup(meetup, circle));
  });

  app.post("/api/wallet/topup", (req, res) => {
    const amount = Number(req.body.amount);
    if (!TOPUP_BONUS[amount]) return res.status(400).json({ error: "Top up 20 or 50 euro" });
    req.user.wallet += amount + TOPUP_BONUS[amount];
    res.json({ wallet: req.user.wallet, bonus: TOPUP_BONUS[amount] });
  });

  app.post("/api/meetups/:id/pay", (req, res) => {
    const found = getMeetup(req, res);
    if (!found) return;
    const { meetup, circle } = found;
    const activity = db.activities.find((a) => a.id === meetup.activityId);
    if (meetup.status !== "approved") return res.status(409).json({ error: "Meetup is not approved yet" });
    if (!meetup.attendees.includes(req.user.id)) return res.status(403).json({ error: "You did not say yes to this date" });
    if (meetup.payments.includes(req.user.id)) return res.status(409).json({ error: "Already paid" });
    if (req.user.wallet < activity.pricePerPerson) return res.status(402).json({ error: "Not enough money in your wallet" });

    req.user.wallet -= activity.pricePerPerson;
    meetup.payments.push(req.user.id);
    if (meetup.payments.length === meetup.attendees.length) meetup.status = "confirmed";
    res.json({ wallet: req.user.wallet, meetup: publicMeetup(meetup, circle) });
  });

  app.post("/api/meetups/:id/checkin", (req, res) => {
    const found = getMeetup(req, res);
    if (!found) return;
    const { meetup, circle } = found;
    const activity = db.activities.find((a) => a.id === meetup.activityId);
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    if (meetup.status !== "confirmed") return res.status(409).json({ error: "Meetup is not confirmed" });
    if (!meetup.payments.includes(req.user.id)) return res.status(403).json({ error: "Only confirmed attendees can check in" });
    if (Number.isNaN(lat) || Number.isNaN(lng)) return res.status(400).json({ error: "Location is missing" });

    const distance = distanceInMeters(lat, lng, activity.meetingPoint.lat, activity.meetingPoint.lng);
    if (distance > RADIUS_METERS) {
      return res.status(422).json({ error: "You are not at the meeting point yet", distance: Math.round(distance) });
    }
    meetup.checkins[req.user.id] = Date.now();
    res.json({ distance: Math.round(distance), meetup: publicMeetup(meetup, circle) });
  });

  app.post("/api/meetups/:id/reveal", (req, res) => {
    const found = getMeetup(req, res);
    if (!found) return;
    const { meetup, circle } = found;
    const limit = Date.now() - CHECKIN_VALID_MINUTES * 60 * 1000;
    const missing = meetup.payments.filter((id) => !meetup.checkins[id] || meetup.checkins[id] < limit);
    if (missing.length > 0) {
      const names = missing.map((id) => db.users.find((u) => u.id === id).name);
      return res.status(409).json({ error: "Not everyone is here yet", waitingFor: names });
    }
    meetup.revealed = true;
    res.json(publicMeetup(meetup, circle));
  });

  return app;
}

export function distanceInMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earth = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.asin(Math.sqrt(a));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`Rounds POC running on http://localhost:${port}`));
}
