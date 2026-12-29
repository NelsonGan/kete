import { mailto } from '../mailto.ts'

const form = document.querySelector<HTMLFormElement>('.write form')
const button = form?.querySelector('button')
const opened = form?.querySelector<HTMLElement>('.opened')
if (form && button && opened) {
  button.disabled = false
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    // Spaces alone pass for an answer until they are taken off.
    for (const field of form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[name]'))
      field.value = field.value.trim()
    if (!form.reportValidity()) return
    const fields = new FormData(form)
    const read = (name: string) => String(fields.get(name) ?? '')
    // Our own words, written by the build.
    opened.innerHTML = opened.dataset.opened ?? ''
    location.href = mailto(form.dataset.to ?? '', form.dataset.subject ?? '', {
      name: read('name'),
      email: read('email'),
      message: read('message'),
    })
  })
}
