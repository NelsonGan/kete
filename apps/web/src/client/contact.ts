const form = document.querySelector<HTMLFormElement>('.write form')
const button = form?.querySelector('button')
const told = form?.querySelector<HTMLElement>('.told')
if (form && button && told) {
  // Our own words, written by the build.
  const tell = (what: 'sending' | 'sent' | 'failed') => {
    told.innerHTML = told.dataset[what] ?? ''
  }
  button.disabled = false
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (button.disabled) return
    // Spaces alone pass for an answer until they are taken off.
    for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[name]'))
      field.value = field.value.trim()
    if (!form.reportValidity()) return
    button.disabled = true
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
    } catch {
      // What was typed stays, to send again.
      tell('failed')
    }
    button.disabled = false
  })
}
