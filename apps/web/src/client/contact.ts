/** On its own, so that a blocker that takes it away leaves the rest working. */
const visit = import('./visit.ts').catch(() => null)

const form = document.querySelector<HTMLFormElement>('.write form')
const button = form?.querySelector('button')
const told = form?.querySelector<HTMLElement>('.told')
if (form && button && told) {
  // Our own words, written by the build.
  const tell = (what: 'sending' | 'sent' | 'failed') => {
    told.innerHTML = told.dataset[what] ?? ''
  }
  const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[name]')
  /** Nothing can be typed on the way, or it would be cleared without being sent. */
  const hold = (on: boolean) => {
    button.disabled = on
    for (const field of fields) field.readOnly = on
  }
  button.disabled = false
  // Another message has been started, and that one is not sent.
  form.addEventListener('input', () => {
    told.textContent = ''
  })
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (button.disabled) return
    // Spaces alone pass for an answer until they are taken off.
    for (const field of fields) field.value = field.value.trim()
    if (!form.reportValidity()) return
    hold(true)
    tell('sending')
    try {
      const reply = await fetch('/contact', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      })
      if (!reply.ok) throw new Error(String(reply.status))
      form.reset()
      tell('sent')
      void visit.then((v) => v?.count('Contact Sent'))
    } catch {
      // What was typed stays, to send again.
      tell('failed')
    }
    hold(false)
  })
}
