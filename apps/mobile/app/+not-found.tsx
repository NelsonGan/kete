import { Redirect } from 'expo-router'

/** A link this version has no screen for. The dash is a better answer than an error. */
export default function NotFound() {
  return <Redirect href="/" />
}
