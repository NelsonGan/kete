/** An email with everything filled in, for the visitor's own mail app to send. */
export function mailto(
  to: string,
  subject: string,
  { name, email, message }: { name: string; email: string; message: string },
): string {
  // Mail apps want both characters at the end of a line.
  const body = [`Name: ${name.trim()}`, `Email: ${email.trim()}`, '', message.trim()]
    .join('\n')
    .replace(/\r?\n/g, '\r\n')
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
