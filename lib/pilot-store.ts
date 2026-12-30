import { join } from 'node:path';

export function pilotStore() {
  const run = process.env.USERUAH_04B_RUN;
  if (process.env.USERUAH_04B === undefined && run === undefined) return join(process.cwd(), '.c2-store');
  if (process.env.USERUAH_04B !== '1' || !run || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(run)) {
    throw new Error('invalid_pilot_run');
  }
  return join(process.cwd(), '.c1', '04b', run, 'store');
}
