import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { getCanonicalPair, RelationshipModel } from '../models/Relationship.js';
import { UserModel } from '../models/User.js';

async function seed() {
  if (env.isProduction) {
    console.error('Refusing to run demo seed script in production.');
    process.exit(1);
  }

  await connectDatabase();

  const demoPassword =
    process.env.SEED_DEMO_PASSWORD || `Demo_${crypto.randomBytes(6).toString('hex')}1A`;
  const passwordHash = await bcrypt.hash(demoPassword, env.bcryptRounds);

  const demoUsers = [
    { name: 'Alice Mercer', email: 'alice@example.com' },
    { name: 'Bob Sterling', email: 'bob@example.com' },
    { name: 'Charlie Vance', email: 'charlie@example.com' },
  ];

  const createdUsers = [];
  for (const spec of demoUsers) {
    let user = await UserModel.findOne({ email: spec.email });
    if (!user) {
      user = await UserModel.create({
        name: spec.name,
        email: spec.email,
        passwordHash,
        lastSeenAt: new Date(),
      });
    }
    createdUsers.push(user);
  }

  const [alice, bob, charlie] = createdUsers;
  if (alice && bob) {
    const pair = getCanonicalPair(alice._id, bob._id);
    await RelationshipModel.findOneAndUpdate(
      pair,
      {
        $setOnInsert: {
          ...pair,
          requesterId: alice._id,
          recipientId: bob._id,
          status: 'accepted',
          blockedBy: null,
        },
      },
      { upsert: true },
    );
  }

  if (alice && charlie) {
    const pair = getCanonicalPair(alice._id, charlie._id);
    await RelationshipModel.findOneAndUpdate(
      pair,
      {
        $setOnInsert: {
          ...pair,
          requesterId: charlie._id,
          recipientId: alice._id,
          status: 'accepted',
          blockedBy: null,
        },
      },
      { upsert: true },
    );
  }

  console.log('\nConnectly seed complete (local development only):');
  console.log('  Accounts:');
  for (const u of demoUsers) {
    console.log(`    - ${u.name} <${u.email}>`);
  }
  console.log(`  Password (newly created accounts): ${demoPassword}`);
  console.log('  Contacts: Alice <-> Bob (accepted), Alice <-> Charlie (accepted)\n');

  await disconnectDatabase();
}

void seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
