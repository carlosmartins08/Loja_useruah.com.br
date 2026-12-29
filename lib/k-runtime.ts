import { isC2Runtime } from './c2-runtime';

export function isKRuntime() {
  return process.env.USERUAH_K === '1' && isC2Runtime();
}
