// Usage: npm run seed
// Creates a demo admin, a demo user and sample upcoming events. Safe to run again (upserts by email / code).
import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { User } from '../src/models/user.model.js';
import { Event } from '../src/models/event.model.js';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI must be set in .env');
  process.exit(1);
}

const inDays = (days: number, hour = 19) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d;
};

const users = [
  { name: 'Demo Admin', email: 'admin@ticketly.dev', password: 'Admin1234', role: 'admin' as const },
  { name: 'Demo User', email: 'user@ticketly.dev', password: 'User1234', role: 'user' as const },
];

const events = [
  { code: 'COLDPLAY-MUM', name: 'Coldplay: Music of the Spheres', venue: 'DY Patil Stadium, Mumbai', category: 'concert', dateTime: inDays(12), ticketPrice: 4500, seatsAvailable: 120 },
  { code: 'JSCONF-BLR', name: 'JSConf India 2027', venue: 'Bangalore International Exhibition Centre', category: 'conference', dateTime: inDays(25, 9), ticketPrice: 2999, seatsAvailable: 300 },
  { code: 'IPL-FINAL', name: 'IPL Final: MI vs CSK', venue: 'Wankhede Stadium, Mumbai', category: 'sports', dateTime: inDays(40), ticketPrice: 3500, seatsAvailable: 8 },
  { code: 'HAMLET-DEL', name: 'Hamlet', venue: 'Kamani Auditorium, New Delhi', category: 'theatre', dateTime: inDays(6, 18), ticketPrice: 800, seatsAvailable: 60 },
  { code: 'ARIJIT-HYD', name: 'Arijit Singh Live', venue: 'Gachibowli Stadium, Hyderabad', category: 'concert', dateTime: inDays(18), ticketPrice: 2500, seatsAvailable: 0 },
  { code: 'REACT-SUMMIT', name: 'React Summit Pune', venue: 'JW Marriott, Pune', category: 'conference', dateTime: inDays(33, 10), ticketPrice: 1999.5, seatsAvailable: 150 },
  { code: 'ISL-KOL', name: 'ISL: Mohun Bagan vs East Bengal', venue: 'Salt Lake Stadium, Kolkata', category: 'sports', dateTime: inDays(9, 20), ticketPrice: 600, seatsAvailable: 500 },
  { code: 'MUGHAL-MUM', name: 'Mughal-e-Azam: The Musical', venue: 'NCPA, Mumbai', category: 'theatre', dateTime: inDays(21, 19), ticketPrice: 1500, seatsAvailable: 45 },
  { code: 'SUNBURN-GOA', name: 'Sunburn Festival', venue: 'Vagator, Goa', category: 'concert', dateTime: inDays(55, 16), ticketPrice: 5500, seatsAvailable: 1000 },
];

await mongoose.connect(uri);
for (const u of users) {
  const password = await bcrypt.hash(u.password, 12);
  await User.findOneAndUpdate({ email: u.email }, { ...u, password }, { upsert: true });
}
for (const e of events) {
  await Event.findOneAndUpdate({ code: e.code }, e, { upsert: true, runValidators: true });
}
console.log(`Seeded ${users.length} users and ${events.length} events.`);
console.log(users.map((u) => `  ${u.role.padEnd(5)}  ${u.email} / ${u.password}`).join('\n'));
await mongoose.disconnect();
