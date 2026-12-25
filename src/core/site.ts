// Where the app lives, and what its records on AT Protocol are called. The build reads this too, for the metadata that login needs.

/** The deployed app. Login only works here, and on 127.0.0.1. */
export const SITE = 'https://dotfivepen.florian-ff8.workers.dev'
/** The lexicon of published dots, see lexicons/. Not to be changed with the address: dots that are published keep their name. */
export const COLLECTION = 'dev.workers.florian-ff8.dotfivepen.dot'
/** May write dots, and nothing else in the account. */
export const SCOPE = `atproto repo:${COLLECTION}`
