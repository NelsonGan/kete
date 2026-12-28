/** Start from the first remaining key on every try, including after a partial failure. */
export async function erasePage(media: R2Bucket, garage: string): Promise<boolean> {
  const page = await media.list({ prefix: `g/${garage}/`, limit: 1000 })
  if (page.objects.length) await media.delete(page.objects.map((object) => object.key))
  return !page.truncated
}
