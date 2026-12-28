// Types for the CAD reader library, which ships none.
declare module 'occt-import-js' {
  const load: (options?: { locateFile?: (name: string) => string }) => Promise<any>
  export default load
}
