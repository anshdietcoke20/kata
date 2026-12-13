// Usage: npm run make-admin -- someone@example.com
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../src/models/user.model.js';

const email = process.argv[2]?.trim().toLowerCase();
const uri = process.env.MONGODB_URI;
if (!email || !uri) {
  console.error('Usage: npm run make-admin -- <email>   (MONGODB_URI must be set in .env)');
  process.exit(1);
}

await mongoose.connect(uri);
const user = await User.findOneAndUpdate({ email }, { role: 'admin' }, { returnDocument: 'after' });
console.log(user ? `${user.email} is now an admin` : `No user with email ${email}`);
await mongoose.disconnect();
process.exit(user ? 0 : 1);
