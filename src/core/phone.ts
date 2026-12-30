/** A phone or a tablet: fingers and no mouse, and less memory than the page would like. Workers cannot tell and say no. */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
