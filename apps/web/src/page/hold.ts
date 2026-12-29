/** Where the browser keeps the vehicle and the plate. */
export const KEPT = 'kete.vehicle'

/**
 * Runs before anything is painted. The page is written with the first car on it, so for a
 * visitor who has another, nothing is painted until the script has put theirs there. On a
 * reload the browser leaves the old page up until then. One that cannot wait for a script
 * has the page hidden. Both are let go of after a second, whatever becomes of the script.
 */
export const hold = (script: string): string =>
  `try{if(localStorage.getItem('${KEPT}')){const c=document.documentElement.classList;setTimeout(()=>{c.remove('held');document.querySelector('[blocking]')?.remove()},1000);c.add('held');document.write('<script type="module" blocking="render" src="${script}"><\\/script>')}}catch{}`
