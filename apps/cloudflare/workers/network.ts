/**
 * Who a network limit counts: an IPv4 address, or the /64 an IPv6 one is in,
 * which is what one connection is given. An IPv4 address written as IPv6 is
 * the IPv4 address.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip
  const text = ip
    .toLowerCase()
    .replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) =>
      [Number(a) * 256 + Number(b), Number(c) * 256 + Number(d)]
        .map((n) => n.toString(16))
        .join(':'),
    )
  const [head = '', tail] = text.split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - left.length - right.length)
  const groups = [...left, ...Array<string>(zeros).fill('0'), ...right]
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip
  const parts = groups.map((g) => Number.parseInt(g, 16))
  if (parts.slice(0, 5).every((n) => n === 0) && parts[5] === 0xffff) {
    return parts
      .slice(6)
      .flatMap((n) => [n >> 8, n & 255])
      .join('.')
  }
  return `${parts
    .slice(0, 4)
    .map((n) => n.toString(16))
    .join(':')}::/64`
}
