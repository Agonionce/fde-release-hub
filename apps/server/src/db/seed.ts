import { connect } from './connection';
import { seedDemo } from './demo';

const connection = await connect();
// defensive-ok: release the CLI database handle even if a fixture fails to insert
try {
  await connection.write(seedDemo);
  console.log('[db:seed] Demo data ready.');
} finally {
  connection.close();
}
