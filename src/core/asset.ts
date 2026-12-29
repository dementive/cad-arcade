/** The address of a file in public/, wherever the arcade is served from. */
export const asset = (path: string) => import.meta.env.BASE_URL + path
