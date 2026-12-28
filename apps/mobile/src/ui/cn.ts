import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Class names with the later of two conflicting ones winning, so a caller can override. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
