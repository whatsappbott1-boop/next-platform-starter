import { isIPv6 } from 'node:net';

/**
 * Key that identifies a client network for rate limiting. An IPv6 subscriber
 * controls a whole /64, so individual IPv6 addresses are not a meaningful limit.
 */
export function rateLimitIpKey(ip: string): string {
  const mappedV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mappedV4?.[1]) return mappedV4[1];
  if (!isIPv6(ip)) return ip;

  const [head = '', tail] = ip.toLowerCase().split('%')[0]!.split('::');
  const headGroups = head === '' ? [] : head.split(':');
  if (tail !== undefined) {
    const tailGroups = tail === '' ? [] : tail.split(':');
    const missing = Math.max(0, 8 - headGroups.length - tailGroups.length);
    headGroups.push(...Array<string>(missing).fill('0'), ...tailGroups);
  }
  return `${headGroups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(':')}::/64`;
}
