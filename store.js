export function createStore() {
  return {
    users: [
      { id: "u1", name: "You", wallet: 0 },
      { id: "u2", name: "Lotte", wallet: 50 },
      { id: "u3", name: "Wout", wallet: 50 },
      { id: "u4", name: "Elise", wallet: 50 },
      { id: "u5", name: "Jens", wallet: 50 }
    ],
    circles: [
      {
        id: "c1",
        name: "Weekend Explorers",
        members: ["u1", "u2", "u3", "u4", "u5"],
        minAttendance: 5,
        monthlyBudget: 40
      }
    ],
    activities: [
      {
        id: "a1",
        name: "Night kayaking on the Leie",
        venue: "Kajak Gent, Coupure Links 1, 9000 Gent",
        pricePerPerson: 38,
        clue: "Dress in comfortable shoes and bring a warm jacket.",
        meetingPoint: { name: "Gent-Sint-Pieters station, main entrance", lat: 51.0359, lng: 3.7108 }
      }
    ],
    meetups: [
      {
        id: "m1",
        circleId: "c1",
        activityId: "a1",
        status: "pending",
        dateOptions: ["2026-12-19", "2026-12-20"],
        votes: {},
        date: null,
        attendees: [],
        payments: [],
        checkins: {},
        revealed: false,
        bookingCode: "#WE-8831"
      }
    ]
  };
}
