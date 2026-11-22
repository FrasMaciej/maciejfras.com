import { getPayload } from 'payload';
import config from '../payload.config';

const email = process.env.CMS_ADMIN_EMAIL;
const password = process.env.CMS_ADMIN_PASSWORD;
if (!email || !password || password.length < 20) throw new Error('Set CMS_ADMIN_EMAIL and CMS_ADMIN_PASSWORD (at least 20 characters).');
const payload = await getPayload({ config });
try {
  const { totalDocs } = await payload.count({ collection: 'users' });
  if (totalDocs) throw new Error('An administrator already exists; refusing to create another.');
  await payload.create({ collection: 'users', data: { email, password }, overrideAccess: true });
  console.log('Initial administrator created.');
} finally {
  await payload.destroy();
}
