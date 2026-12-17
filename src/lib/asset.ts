/** URL of a file in /public that works at any route depth, on the website, in the app and in the preview build. */
export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\.?\//, '');
